// One task as a row: who, what, how far, and the one button it needs. A click opens its whole conversation.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useOffice } from './store.js';
import { deptOf } from './depts.js';
import { ask, api, Task } from './Tasks.jsx';
import { useBoard, LIVE, placeOf, openPrs, prsOf, percent, endOf, span } from './work.js';
import Mails from './Mail.jsx';
import { tr, dirOf } from './text.js';

export const hueOf = (name) => { let h = 0; for (const c of name ?? '') h = (h * 31 + c.charCodeAt(0)) % 997; return [265, 205, 155, 25, 325, 48, 185][h % 7]; };
export const DeptTag = ({ name }) => (name ? <i className="tag" style={{ '--h': hueOf(name) }}>{name}</i> : null);

export function Ring({ value }) {
  const c = 2 * Math.PI * 13;
  return (
    <span className="ring" title={tr('{n}% of the steps', { n: value })}>
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="13" /><circle cx="17" cy="17" r="13" className="ring-v" strokeDasharray={`${(c * value) / 100} ${c}`} /></svg>
      <b>{value}</b>
    </span>
  );
}

// "Approve" for a plain change, "Review" for one that has something to read first. Approving is the whole way: CI
// runs, and the change is merged when it passes.
function RowButton({ t, open, say }) {
  const load = useBoard((s) => s.load);
  const [busy, setBusy] = useState(false);
  const act = async (e, what, body) => {
    e.stopPropagation(); setBusy(true); say('');
    try { await api(`/${t.id}/${what}`, body ?? {}); } catch (x) { say(x.message); }
    await load(); setBusy(false);
  };
  if (t.mails?.length && !openPrs(t).length && !t.proposals?.length) return null; // its button is on the mail, under the row
  const prs = openPrs(t); const p = prs.length === 1 ? prs[0] : null;
  if (p?.approved) return <button type="button" className="card-btn" disabled={busy} onClick={(e) => act(e, 'unapprove', { number: p.number, repo: p.repo })}>{tr('Undo')}</button>;
  if (placeOf(t) !== 'waiting') return null;
  if (p && !p.careful && !p.conflict && (p.draft || p.checks !== 'failed')) return <button type="button" className="card-btn approve" disabled={busy} title={tr('CI runs, and when it passes this is merged and goes to {where}', { where: p.goesTo || 'main' })} onClick={(e) => act(e, 'approve', { sha: p.sha, number: p.number, repo: p.repo })}>{busy ? tr('Approving…') : tr('Approve')}</button>;
  return <button type="button" className="card-btn" onClick={(e) => { e.stopPropagation(); open(); }}>{tr('Review')}</button>;
}

function lineOf(t, name) {
  const p = openPrs(t)[0]; const now = Date.now();
  if (t.state === 'queued') return tr('{name} · waiting for a free place', { name });
  if (t.state === 'running') return [name, t.now || tr('starting…'), span(now - t.since)].join(' · ');
  if (p?.approved) return tr('Approved · {ci}', { ci: p.checks === 'passed' ? tr('merging') : tr('merges by itself when CI passes') });
  if (placeOf(t) === 'waiting') {
    if (t.mails?.length) return [name, t.mails.length === 1 ? tr('a mail to {who} waits for your Send', { who: t.mails[0].to.join(', ') }) : tr('{n} mails wait for your Send', { n: t.mails.length })].join(' · ');
    if (!p && t.proposals?.length) return [name, tr('proposes a change to the schedule')].join(' · ');
    if (!p) return [name, t.state === 'failed' ? tr('did not finish') : tr('interrupted')].join(' · ');
    return [name, `PR #${p.number}`, p.conflict ? tr('conflicts with main') : p.checks === 'failed' && !p.draft ? tr('CI failed') : p.touches?.some((x) => x !== 'a PUBLIC repository') ? tr('touches {what}', { what: p.touches.join(', ') }) : tr('needs your approval')].join(' · ');
  }
  const merged = prsOf(t).filter((x) => x.state === 'merged').map((x) => `#${x.number}`).join(', ');
  return [name, t.state === 'stopped' ? tr('stopped') : merged ? tr('{pr} merged', { pr: merged }) : tr('{n} ago', { n: span(now - endOf(t)) })].join(' · ');
}

export function Row({ t, showDept = true }) {
  const agents = useOffice((s) => s.agents); const team = useOffice((s) => s.team);
  const [open, setOpen] = useState(false); const [full, setFull] = useState(null); const [error, setError] = useState('');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const read = useCallback(async () => { try { const { task } = await ask(`/hq/tasks/${t.id}`); if (alive.current) setFull(task); } catch (e) { if (alive.current) setError(e.message); } }, [t.id]);
  // while it is open it follows the task: read again whenever the board says that something changed
  const mark = `${t.updated}|${t.state}|${t.unread}|${t.now}|${prsOf(t).map((p) => `${p.sha}${p.state}${p.checks}${p.draft}${p.approved}`).join()}|${(t.proposals ?? []).map((p) => `${p.id}${p.stale}`).join()}|${(t.mails ?? []).map((m) => `${m.id}${m.state}${m.error}`).join()}`;
  useEffect(() => { if (open) read(); }, [open, mark, read]);
  const place = placeOf(t); const pc = percent(t);
  const name = agents[t.agent]?.name ?? t.agent;
  const who = t.agent === 'manager' ? { id: 'manager' } : team.find((r) => r.id === t.agent);
  const bad = place === 'waiting' && !openPrs(t).length && !t.proposals?.length && !t.mails?.length;
  return (
    <li className={`row ${place} ${open ? 'open' : ''}`}>
      <div className="row-top" onClick={() => setOpen(!open)}>
        <span className={`row-mark ${place} ${bad ? 'bad' : ''} ${t.unread ? 'unread' : ''}`} aria-hidden="true">{place === 'running' ? <i className="spin" /> : place === 'waiting' ? '!' : t.unread ? '💬' : t.state === 'stopped' ? '–' : '✓'}</span>
        <button type="button" className="row-text" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>
          <b dir={dirOf(t.title)}>{t.title}</b>
          <span>{showDept && <DeptTag name={who && deptOf(who)} />}{t.aboutName && <i className="task-about">{t.aboutName}</i>}{t.scheduled && <i className="task-about">{tr('Scheduled')}</i>}<em>{lineOf(t, name)}</em></span>
        </button>
        {LIVE.has(t.state) && pc !== null && <Ring value={pc} />}
        <RowButton t={t} open={() => setOpen(true)} say={setError} />
      </div>
      {error && <p className="task-error" role="alert">{error}</p>}
      {!open && place === 'waiting' && t.mails?.length > 0 && <div className="row-mails"><Mails t={t} /></div>}
      {open && (full ? (
        <div className="row-full">
          <Task t={full} first bare reload={() => { read(); useBoard.getState().load(); }} />
          {place === 'waiting' && <button type="button" className="linkish" onClick={async () => { try { await api(`/${t.id}/handled`, {}); } catch (e) { setError(e.message); } useBoard.getState().load(); }}>{openPrs(t).length ? tr('Not now: take it off my list (the PR stays open)') : tr('Take it off my list')}</button>}
        </div>
      ) : !error && <p className="card-empty">{tr('Loading…')}</p>)}
    </li>
  );
}
export const Rows = ({ list, empty, showDept }) => (list.length ? <ul className="rows">{list.map((t) => <Row key={t.id} t={t} showDept={showDept} />)}</ul> : <p className="card-empty">{empty}</p>);

// a small line of seven days; a day with nothing to measure is skipped
export function Spark({ values, color }) {
  const pts = values.map((v, i) => [i, v]).filter(([, v]) => v !== null && v !== undefined);
  if (pts.length < 2) return <svg className="spark" viewBox="0 0 100 22" aria-hidden="true" />;
  const hi = Math.max(...pts.map(([, v]) => v), 1e-9); const lo = Math.min(...pts.map(([, v]) => v), 0);
  const at = ([i, v]) => `${((100 * i) / (values.length - 1)).toFixed(1)},${(20 - (18 * (v - lo)) / (hi - lo || 1)).toFixed(1)}`;
  return <svg className="spark" viewBox="0 0 100 22" preserveAspectRatio="none" aria-hidden="true"><polyline points={pts.map(at).join(' ')} stroke={color} /></svg>;
}
export const Stat = ({ label, value, hint, on, warn, children, onClick }) => {
  const Tag = onClick ? 'button' : 'div';
  return <Tag {...(onClick ? { type: 'button', onClick } : {})} className={`stat ${on ? 'on' : ''} ${warn ? 'warn' : ''}`} title={hint}><span>{label}</span><b>{value}</b>{children}</Tag>;
};
