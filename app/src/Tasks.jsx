// Tasks in a person's card, when the office is served by a server that can run them (/hq/tasks).
// The plain local office has no such server: the card then only copies the request, as before.
import { useCallback, useEffect, useRef, useState } from 'react';
import { tr, LOCALE } from './text.js';
import { spentLine } from './spent.js';

const LIVE = new Set(['queued', 'running']);
const STATE = { queued: 'waiting', running: 'working', done: 'done', failed: 'did not finish', stopped: 'stopped', interrupted: 'interrupted' };

async function api(path, body) {
  const r = await fetch(`/hq/tasks${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  if (r.status === 401) { location.assign('/hq/login'); throw new Error(tr('Sign in again.')); }
  if (!String(r.headers.get('content-type')).includes('application/json')) throw Object.assign(new Error(tr('No answer from the server.')), { none: r.ok || r.status === 404 });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}

// The tasks of one agent -> { on: null (not known yet) | true | false, tasks, reload }
export function useTasks(agent) {
  const [s, set] = useState({ on: null, tasks: [] });
  const again = useRef(() => {});
  useEffect(() => {
    set((p) => ({ on: p.on, tasks: [] }));
    if (!agent) return undefined;
    let timer; let gone = false; let seq = 0;
    const load = async () => {
      clearTimeout(timer);
      const my = ++seq;
      let wait = 12_000;
      try {
        const { tasks } = await api(`?agent=${encodeURIComponent(agent)}`);
        if (gone || my !== seq) return;
        set({ on: true, tasks, error: '' });
        if (tasks.some((t) => LIVE.has(t.state))) wait = 2500;
      } catch (e) {
        if (gone || my !== seq) return;
        if (e.none) { set({ on: false, tasks: [] }); return; }
        set((p) => ({ ...p, error: e.message }));
      }
      timer = setTimeout(load, wait);
    };
    again.current = load;
    load();
    return () => { gone = true; clearTimeout(timer); };
  }, [agent]);
  return { ...s, reload: useCallback(() => again.current(), []) };
}

// **bold**, `code` and https links; everything else stays plain text
const inline = (text) => text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\(https:\/\/[^\s)]+\)|https:\/\/[^\s<>()"'`]+)/g).map((p, i) => {
  if (/^\*\*.+\*\*$/.test(p)) return <b key={i}>{p.slice(2, -2)}</b>;
  if (/^`.+`$/.test(p)) return <code key={i} dir="ltr">{p.slice(1, -1)}</code>;
  const m = /^\[(.+)\]\((https:.+)\)$/.exec(p);
  const url = m ? m[2] : p.startsWith('https://') ? p.replace(/[.,;:!?]+$/, '') : '';
  if (!url) return p;
  return <span key={i}><a href={url} target="_blank" rel="noopener noreferrer">{m ? m[1] : url}</a>{m ? '' : p.slice(url.length)}</span>;
});
function Answer({ text }) {
  return text.split(/(```[\s\S]*?```)/g).map((part, i) => {
    if (part.startsWith('```')) return <pre key={i} dir="ltr">{part.replace(/^```[^\n]*\n?|```$/g, '')}</pre>;
    return part.split('\n').map((l, j) => {
      if (!l.trim()) return null;
      const h = /^#{1,6}\s+(.*)/.exec(l);
      const li = /^\s*[-*]\s+(.*)/.exec(l);
      return <p key={`${i}.${j}`} dir="auto" className={li ? 'li' : ''}>{h ? <b>{inline(h[1])}</b> : li ? <>• {inline(li[1])}</> : inline(l)}</p>;
    });
  });
}

const when = (t) => new Date(t).toLocaleString(LOCALE, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

function Pr({ t, p, act, busy }) {
  const [sure, setSure] = useState('');
  useEffect(() => setSure(''), [t.updated]); // new work: the question is asked again
  const open = p.state === 'open' && !LIVE.has(t.state);
  const status = p.state !== 'open' ? p.state : p.conflict ? 'conflicts with main' : p.draft ? 'draft' : { none: 'waiting for CI', running: 'CI is running', passed: 'CI passed', failed: 'CI failed' }[p.checks];
  return (
    <div className="task-pr">
      <p><a href={p.url} target="_blank" rel="noopener noreferrer">PR #{p.number} ↗</a> <span dir="auto">{p.title}</span></p>
      <p className="card-hint">{p.files === 1 ? tr('1 file') : tr('{n} files', { n: p.files })} · {status}{p.touches?.length > 0 && <b className="task-touch"> · {tr('touches {what}', { what: p.touches.join(', ') })}</b>}</p>
      {open && p.notes && <div className="task-notes"><Answer text={p.notes} /></div>}
      {open && p.draft && <button type="button" className="card-btn" disabled={busy} onClick={() => act('ready', { number: p.number })}>{tr('Ready: run CI')}</button>}
      {open && !p.draft && p.checks === 'passed' && !p.conflict && (sure === p.sha
        ? <div className="card-row"><button type="button" className="card-btn main" disabled={busy} onClick={() => { setSure(''); act('merge', { sha: p.sha, number: p.number }); }}>{tr('Yes, merge: it goes to {where}', { where: p.goesTo || 'dev' })}</button><button type="button" className="card-btn" onClick={() => setSure('')}>{tr('Not now')}</button></div>
        : <button type="button" className="card-btn main" disabled={busy} onClick={() => setSure(p.sha)}>{tr('Merge')}</button>)}
    </div>
  );
}

function Task({ t, first, reload }) {
  const [open, setOpen] = useState(first);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const live = LIVE.has(t.state);
  const act = async (what, body = {}) => {
    setBusy(true); setError('');
    try { await api(`/${t.id}/${what}`, body); if (what === 'reply') setText(''); } catch (e) { setError(e.message); }
    setBusy(false); reload();
  };
  return (
    <li className="task">
      <button type="button" className="task-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span dir="auto">{t.title}</span><i className={`task-st ${t.state}`}>{STATE[t.state] ?? t.state}</i>
      </button>
      {open && (
        <div className="task-body">
          {t.turns.map((x, i) => <div key={i} className={`turn ${x.who}`}><time>{when(x.at)}</time><Answer text={x.text} /></div>)}
          {live && <p className="task-now"><span className="sv-dot" />{t.state === 'queued' ? tr('Waiting for a free place') : t.now || tr('Starting…')}</p>}
          {[t.pr, t.ask].filter(Boolean).map((p) => <Pr key={p.number} t={t} p={p} act={act} busy={busy} />)}
          {t.usage && <p className="card-hint task-usage" title={tr('What this task used so far: an estimate at list prices')}>{spentLine(t.usage)}</p>}
          {error && <p className="task-error" role="alert">{error}</p>}
          {live ? <button type="button" className="card-btn" disabled={busy} onClick={() => act('stop')}>{tr('Stop')}</button>
            : t.pr?.state !== 'merged' && (
              <form className="task-reply" onSubmit={(e) => { e.preventDefault(); if (text.trim()) act('reply', { text }); }}>
                <textarea className="card-task" rows={1} dir="auto" value={text} placeholder={tr('Reply…')} aria-label={tr('Reply')} onChange={(e) => setText(e.target.value)} />
                <button className="card-btn" disabled={busy || !text.trim()}>{tr('Send')}</button>
              </form>
            )}
        </div>
      )}
    </li>
  );
}

export function GiveTask({ agent, name, tasks, error: offline, reload }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const give = async () => {
    setBusy(true); setError('');
    try { await api('', { agent, text }); setText(''); } catch (e) { setError(e.message); }
    setBusy(false); reload();
  };
  return (
    <>
      <h3>{tr('Give a task')}</h3>
      <textarea className="card-task" rows={3} dir="auto" value={text} placeholder={tr('What should {name} do?', { name })} aria-label={tr('Give a task')}
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && text.trim() && !busy) give(); }} />
      <div className="card-row">
        <button type="button" className="card-btn main" disabled={busy || !text.trim()} onClick={give}>{tr('Send')}</button>
        <span className="card-hint">{tr('Code changes come back as a draft PR. Nothing is merged without your click.')}</span>
      </div>
      {(error || offline) && <p className="task-error" role="alert">{error || offline}</p>}
      {tasks.length > 0 && <><h3>{tr('Tasks')}</h3><ul className="tasks">{tasks.map((t, i) => <Task key={t.id} t={t} first={i === 0} reload={reload} />)}</ul></>}
    </>
  );
}
