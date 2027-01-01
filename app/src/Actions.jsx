import { useState } from 'react';
import { useOffice } from './store.js';
import { tr } from './text.js';
import { resolveServer } from './live.js';

// The project's own buttons (.agent-office.json "actions"). Each one runs one script of the project on this
// computer. An action that restarts the office leaves this page without a server for a moment: the page waits for
// the new one (it may come up on another port) and reloads itself.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const healthAt = (base) => fetch(`${base}/health`, { signal: AbortSignal.timeout(900) })
  .then((r) => r.json()).then((j) => (j?.name === 'agent-office' ? j : null)).catch(() => null);
async function waitForNewOffice(home, oldPid, say) {
  const bases = [home];
  // a local office may come back on another port; one served from a real address comes back there
  if (/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|$)/.test(home)) for (let p = 4777; p <= 4790; p++) { const b = `http://127.0.0.1:${p}`; if (b !== home) bases.push(b); }
  const until = Date.now() + 240_000;
  let gone = false;
  while (Date.now() < until) {
    await sleep(700);
    const found = (await Promise.all(bases.map(async (b) => ({ b, h: await healthAt(b) })))).find((x) => x.h);
    if (!found) { gone = true; say(tr('The office is restarting…')); continue; }
    if (found.h.pid !== oldPid || gone) {
      say(tr('The office is back. Reloading…'));
      await sleep(600);
      if (found.b === home) location.reload(); else location.replace(`${found.b}/${location.search}`);
      return true;
    }
  }
  return false;
}
export default function ProjectActions() {
  const actions = useOffice((s) => s.actions);
  const [busy, setBusy] = useState(null); // { label, text } while an action that restarts the office runs
  const [note, setNote] = useState(null); // { text, bad } after the others
  if (!actions.length) return null;
  const run = async (a) => {
    setNote(null);
    try {
      const home = await resolveServer();
      const before = await healthAt(home);
      if (a.restarts) setBusy({ label: a.label, text: tr('Starting…') });
      const r = await fetch(`${home}/action/${a.id}`, { method: 'POST' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      if (!a.restarts) { setNote({ text: tr('{label}: started', { label: a.label }) }); return; }
      const back = await waitForNewOffice(home, before?.pid, (text) => setBusy({ label: a.label, text }));
      if (!back) throw new Error(tr('The office did not come back. Start it again from the project.'));
    } catch (e) {
      setBusy(null);
      setNote({ text: e.message, bad: true });
    }
  };
  return (
    <div className="proj-actions">
      {actions.map((a) => <button key={a.id} type="button" className="proj-btn" disabled={!!busy} onClick={() => run(a)}>{a.restarts ? '⟳ ' : ''}{a.label}</button>)}
      {note && <span className={`proj-note ${note.bad ? 'bad' : ''}`}>{note.text}</span>}
      {busy && (
        <div className="card-veil">
          <section className="card proj-wait" role="alertdialog" aria-live="polite">
            <span className="proj-spin" />
            <h2>{busy.label}</h2>
            <p>{busy.text}</p>
            <p className="card-hint">{tr('This page reloads by itself when the office is back.')}</p>
          </section>
        </div>
      )}
    </div>
  );
}
