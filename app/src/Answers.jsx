// Answers waiting to be read: what the team answered and you have not dealt with yet. Opening one does not read it;
// "Read", a follow-up or a task made from it does.
import { useCallback, useEffect, useState } from 'react';
import { useOffice } from './store.js';
import { useManage } from './manage.js';
import { deptOf } from './depts.js';
import { ask, api, Turn, GiveTask, useTasks } from './Tasks.jsx';
import { useAttach, AttachButton, Added } from './Files.jsx';
import { useMic, MicButton, MicLine } from './Mic.jsx';
import { useBoard, markRead, unreadOf, lastAnswer, endOf, span } from './work.js';
import { answerSound } from './sound.js';
import { Sheet } from './Sheet.jsx';
import { DeptTag } from './Row.jsx';
import { tr, dirOf } from './text.js';

// On this device. Switching it on plays it once, so you know what to listen for.
export function AnswerSound() {
  const on = useOffice((s) => s.answerSound);
  const set = useOffice((s) => s.setAnswerSound);
  return <button type="button" className="card-btn sound" aria-pressed={on} onClick={() => { set(!on); if (!on) answerSound(); }}>{on ? tr('🔔 Sound for a new answer is on') : tr('🔕 Sound for a new answer is off')}</button>;
}

function FollowUp({ t, name, onSent, onDraft }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const files = useAttach();
  const mic = useMic(text, setText, busy);
  const draft = !!text.trim() || files.some;
  useEffect(() => { onDraft(draft); }, [draft]);
  const send = async (e) => {
    e.preventDefault();
    if (!draft || files.busy || busy) return;
    setBusy(true); setError('');
    try { await api(`/${t.id}/reply`, { text, ...files.body }); onSent(); } catch (x) { setError(x.message); setBusy(false); }
  };
  return (
    <form className="give-box" {...files.drop} onSubmit={send}>
      <textarea className="card-task" rows={3} dir="auto" autoFocus value={text} placeholder={tr('Write to {name}…', { name })} aria-label={tr('Write to {name}…', { name })} onPaste={files.onPaste} onChange={(e) => setText(e.target.value)} />
      <Added files={files} />
      <MicLine mic={mic} />
      <div className="card-row"><AttachButton files={files} disabled={busy} /><MicButton mic={mic} disabled={busy} /><button className="card-btn main" disabled={!draft || files.busy || busy}>{tr('Send')}</button></div>
      {error && <p className="task-error" role="alert">{error}</p>}
    </form>
  );
}

function MakeTask({ t, at, people, onSent, onDraft }) {
  const { about, error } = useTasks(t.agent); // only for what a task can be about
  return <GiveTask people={people} choose title={tr('A new task, with this answer attached')} about={about} error={error} tasks={[]} extra={{ answer: { task: t.id, at } }} reload={() => {}} onGiven={onSent} onDraft={onDraft} />;
}

function Item({ t, start, people, say, onDraft }) {
  const agents = useOffice((s) => s.agents); const team = useOffice((s) => s.team);
  const [open, setOpen] = useState(start);
  const [full, setFull] = useState(null);
  const [all, setAll] = useState(false); // the whole conversation
  const [form, setForm] = useState(''); // '' | 'reply' | 'task'
  const [made, setMade] = useState([]); // the forms that were opened: one that is put away keeps what was written in it
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = agents[t.agent]?.name ?? t.agent;
  const who = t.agent === 'manager' ? { id: 'manager' } : team.find((r) => r.id === t.agent);
  useEffect(() => {
    if (!open) return undefined;
    let gone = false; setError('');
    ask(`/hq/tasks/${t.id}`).then(({ task }) => { if (!gone) setFull(task); }, (e) => { if (!gone) setError(e.message); });
    return () => { gone = true; };
  }, [open, t.id, t.answered]);
  useEffect(() => () => { onDraft(`${t.id} reply`, false); onDraft(`${t.id} task`, false); }, [t.id, onDraft]);
  const turns = full?.turns ?? [];
  const last = lastAnswer(turns);
  const at = (open && last.at) || t.answered; // the answer that is on the screen
  const sent = (text) => { say(text); useBoard.getState().load(); };
  const read = async () => { setBusy(true); setError(''); try { await markRead([{ id: t.id, at }]); } catch (e) { setError(e.message); } setBusy(false); };
  const pick = (k) => { setForm(form === k ? '' : k); setMade((l) => (l.includes(k) ? l : [...l, k])); };
  return (
    <li className={`row unread ${open ? 'open' : ''}`}>
      <div className="row-top" onClick={() => setOpen(!open)}>
        <span className="row-mark unread" aria-hidden="true">💬</span>
        <button type="button" className="row-text" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>
          <b dir={dirOf(t.title)}>{t.title}</b>
          <span><DeptTag name={who && deptOf(who)} />{t.aboutName && <i className="task-about">{t.aboutName}</i>}{t.scheduled && <i className="task-about">{tr('Scheduled')}</i>}<em>{name} · {tr('{n} ago', { n: span(Date.now() - endOf(t)) })}</em></span>
          {!open && t.last && <small dir={dirOf(t.last)}>{t.last}</small>}
        </button>
      </div>
      {/* kept while closed, so that what was written is still there */}
      <div className="answer" hidden={!open}>
        {full ? (
          <div className="answer-text">
            {last.from > 0 && <button type="button" className="linkish" onClick={() => setAll(!all)}>{all ? tr('Only the last answer') : tr('The whole conversation')}</button>}
            {turns.slice(all ? 0 : last.from).map((x, i) => <Turn key={i} x={x} />)}
          </div>
        ) : !error && open && <p className="card-empty">{tr('Loading…')}</p>}
        <div className="answer-do">
          <button type="button" className="card-btn main" disabled={busy} onClick={read}>✓ {tr('Read')}</button>
          <button type="button" className={`card-btn ${form === 'reply' ? 'on' : ''}`} aria-expanded={form === 'reply'} disabled={busy} onClick={() => pick('reply')}>{tr('Follow-up')}</button>
          <button type="button" className={`card-btn ${form === 'task' ? 'on' : ''}`} aria-expanded={form === 'task'} disabled={busy} onClick={() => pick('task')}>{tr('Make a task')}</button>
        </div>
        {error && <p className="task-error" role="alert">{error}</p>}
        {made.includes('reply') && <div hidden={form !== 'reply'}><FollowUp t={t} name={name} onDraft={(on) => onDraft(`${t.id} reply`, on)} onSent={() => sent(tr('Sent to {name}.', { name }))} /></div>}
        {made.includes('task') && <div hidden={form !== 'task'}><MakeTask t={t} at={at} people={people} onDraft={(on) => onDraft(`${t.id} task`, on)} onSent={(to) => sent(tr('{name} has a new task, with the answer.', { name: to }))} /></div>}
      </div>
    </li>
  );
}

export default function Answers() {
  const { on, tasks, error, load } = useBoard();
  const focus = useManage((s) => s.focus); // whose answer to open: the mark over a desk was clicked
  const agents = useOffice((s) => s.agents); const team = useOffice((s) => s.team);
  const list = unreadOf(tasks).sort((a, b) => b.answered - a.answered);
  const [first] = useState(() => (focus ? list.find((t) => t.agent === focus) : list.length === 1 ? list[0] : null)?.id);
  const [drafts, setDrafts] = useState(() => new Set());
  const onDraft = useCallback((id, yes) => setDrafts((d) => { if (d.has(id) === yes) return d; const n = new Set(d); if (yes) n.add(id); else n.delete(id); return n; }), []);
  const [said, setSaid] = useState('');
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { load(); }, [load]);
  const people = team.filter((r) => r.id !== 'manager' && agents[r.id]).map((r) => agents[r.id]);
  const all = async () => {
    setBusy(true); setBad(''); setSaid('');
    try { await markRead(list.map((t) => ({ id: t.id, at: t.answered }))); } catch (e) { setBad(e.message); }
    setBusy(false);
  };
  return (
    <Sheet title={tr('Unread answers')} sub={tr('What the team answered. An answer stays here until you mark it, follow up, or make a task from it.')} dirty={drafts.size > 0}>
      <div className="answers">
        <div className="answers-bar">
          {list.length > 1 && <button type="button" className="card-btn" disabled={busy || drafts.size > 0} title={drafts.size > 0 ? tr('Send or clear what you wrote first.') : undefined} onClick={all}>✓ {tr('Mark all read')}</button>}
          <AnswerSound />
        </div>
        {said && <p className="sheet-note" role="status">{said}</p>}
        {(bad || error) && <p className="task-error" role="alert">{bad || error}</p>}
        {on === null ? <p className="card-empty">{tr('Loading…')}</p>
          : list.length ? <ul className="rows">{list.map((t) => <Item key={t.id} t={t} start={t.id === first} people={people} say={setSaid} onDraft={onDraft} />)}</ul>
            : <p className="card-empty">{tr('You have read everything.')}</p>}
      </div>
    </Sheet>
  );
}
