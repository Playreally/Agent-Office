// Tasks in a person's card, when the office is served by a server that can run them (/hq/tasks).
// The plain local office has no such server: the card then only copies the request, as before.
import { useCallback, useEffect, useRef, useState } from 'react';
import { tr, LOCALE, dirOf } from './text.js';
import { spentLine } from './spent.js';
import { LIVE } from './work-rules.js';
import Proposals from './Proposal.jsx';
import Mails from './Mail.jsx';
import { useAttach, AttachButton, Added, SentFiles } from './Files.jsx';
import { useMic, MicButton, MicLine } from './Mic.jsx';
import { ask, api } from './ask.js';
import { useBoard, markRead } from './work.js';

export { LIVE };
const STATE = { queued: 'waiting', running: 'working', done: 'done', failed: 'did not finish', stopped: 'stopped', interrupted: 'interrupted' };

export { ask, api };

// The tasks of one agent, or of several ("a,b,c") -> { on: null (not known yet) | true | false, tasks, reload }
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
        const { tasks, about = [] } = await api(agent.includes(',') ? `?agents=${agent}` : `?agent=${encodeURIComponent(agent)}`);
        if (gone || my !== seq) return;
        set({ on: true, tasks, about, error: '' });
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
export function Answer({ text }) {
  return text.split(/(```[\s\S]*?```)/g).map((part, i) => {
    if (part.startsWith('```')) return <pre key={i} dir="ltr">{part.replace(/^```[^\n]*\n?|```$/g, '')}</pre>;
    return part.split('\n').map((l, j) => {
      if (!l.trim()) return null;
      const h = /^#{1,6}\s+(.*)/.exec(l);
      const li = /^\s*[-*]\s+(.*)/.exec(l);
      return <p key={`${i}.${j}`} dir={dirOf(l)} className={li ? 'li' : ''}>{h ? <b>{inline(h[1])}</b> : li ? <>• {inline(li[1])}</> : inline(l)}</p>;
    });
  });
}

export const when = (t) => new Date(t).toLocaleString(LOCALE, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

export const Quote = ({ q }) => (q ? <details className="quote"><summary><span>{tr('With an answer:')}</span> <bdi dir={dirOf(q.title)}>{q.title}</bdi></summary><Answer text={q.text} /></details> : null);
// one message of a task; `quote` is the answer a task was made from
export function Turn({ x }) {
  return (
    <div className={`turn ${x.who}`}>
      <time>{when(x.at)}</time><Answer text={x.text} />
      <Quote q={x.quote} />
      <SentFiles files={x.files} />
    </div>
  );
}

export function Pr({ t, p, act, busy }) {
  const [sure, setSure] = useState('');
  useEffect(() => setSure(''), [t.updated]); // new work: the question is asked again
  const open = p.state === 'open' && !LIVE.has(t.state);
  const status = p.state !== 'open' ? p.state : p.conflict ? 'conflicts with main' : p.draft ? 'draft' : { none: 'waiting for CI', running: 'CI is running', passed: 'CI passed', failed: 'CI failed' }[p.checks];
  return (
    <div className="task-pr">
      <p><a href={p.url} target="_blank" rel="noopener noreferrer">{p.repoName ? `${p.repoName} ` : 'PR '}#{p.number} ↗</a> <span dir="auto">{p.title}</span></p>
      <p className="card-hint">{p.files === 1 ? tr('1 file') : tr('{n} files', { n: p.files })} · {status}{p.touches?.length > 0 && <b className="task-touch"> · {tr('touches {what}', { what: p.touches.join(', ') })}</b>}</p>
      {open && p.notes && <div className="task-notes"><Answer text={p.notes} /></div>}
      {open && p.approved && <div className="card-row"><span className="task-now"><span className="sv-dot" />{tr('Approved. It merges by itself when CI passes.')}</span><button type="button" className="card-btn" disabled={busy} onClick={() => act('unapprove', { number: p.number, repo: p.repo })}>{tr('Undo')}</button></div>}
      {open && p.approved === false && !p.conflict && (p.draft || p.checks !== 'failed') && (p.careful && sure !== p.sha
        ? <button type="button" className="card-btn approve" disabled={busy} onClick={() => setSure(p.sha)}>{tr('Approve')}</button>
        : <div className="card-row"><button type="button" className="card-btn approve" disabled={busy} onClick={() => { setSure(''); act('approve', { sha: p.sha, number: p.number, repo: p.repo }); }}>{p.careful ? tr('Yes, approve') : tr('Approve')}</button>{p.careful && <button type="button" className="card-btn" onClick={() => setSure('')}>{tr('Not now')}</button>}<span className="card-hint">{p.checks === 'passed' && !p.draft ? tr('Merges now and goes to {where}.', { where: p.goesTo || 'main' }) : tr('CI runs, then it merges and goes to {where}.', { where: p.goesTo || 'main' })}</span></div>)}
      {open && p.approved === undefined && p.draft && <button type="button" className="card-btn" disabled={busy} onClick={() => act('ready', { number: p.number, repo: p.repo })}>{tr('Ready: run CI')}</button>}
      {open && p.approved === undefined && !p.draft && p.checks === 'passed' && !p.conflict && (sure === p.sha
        ? <div className="card-row"><button type="button" className="card-btn main" disabled={busy} onClick={() => { setSure(''); act('merge', { sha: p.sha, number: p.number, repo: p.repo }); }}>{tr('Yes, merge: it goes to {where}', { where: p.goesTo || 'dev' })}</button><button type="button" className="card-btn" onClick={() => setSure('')}>{tr('Not now')}</button></div>
        : <button type="button" className="card-btn main" disabled={busy} onClick={() => setSure(p.sha)}>{tr('Merge')}</button>)}
    </div>
  );
}

// `bare`: inside a row that already names it (Row.jsx)
export function Task({ t, who, first, bare, reload }) {
  const [open, setOpen] = useState(first);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const files = useAttach();
  const mic = useMic(text, setText, busy);
  const ready = (text.trim() || files.some) && !files.busy && !busy;
  const live = LIVE.has(t.state);
  const Box = bare ? 'div' : 'li';
  const act = async (what, body = {}) => {
    setBusy(true); setError('');
    try { await api(`/${t.id}/${what}`, body); if (what === 'reply') { setText(''); files.clear(); } } catch (e) { setError(e.message); }
    setBusy(false); reload();
    if (t.unread) useBoard.getState().load(); // a reply reads it: the counter follows at once
  };
  const read = async () => {
    setBusy(true); setError('');
    try { await markRead([{ id: t.id, at: t.turns.findLast((x) => x.who === 'agent')?.at }]); } catch (e) { setError(e.message); }
    setBusy(false); reload();
  };
  return (
    <Box className={bare ? 'task bare' : 'task'}>
      {!bare && <button type="button" className="task-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span dir={who ? 'auto' : dirOf(t.title)}>{who && <b className="task-who">{who}</b>}<bdi dir={dirOf(t.title)}>{t.title}</bdi></span>{t.aboutName && <i className="task-about">{t.aboutName}</i>}{t.scheduled && <i className="task-about">{tr('Scheduled')}</i>}<i className={`task-st ${t.state}`}>{STATE[t.state] ?? t.state}</i>
      </button>}
      {open && (
        <div className="task-body">
          {t.turns.map((x, i) => <Turn key={i} x={x} />)}
          {t.unread && <button type="button" className="card-btn read" disabled={busy} onClick={read}>✓ {tr('Mark as read')}</button>}
          {live && <p className="task-now"><span className="sv-dot" />{t.state === 'queued' ? tr('Waiting for a free place') : t.now || tr('Starting…')}</p>}
          {[t.pr, ...(t.more ?? []), t.ask].filter(Boolean).map((p) => <Pr key={`${p.repo}#${p.number}`} t={t} p={p} act={act} busy={busy} />)}
          <Proposals t={t} reload={reload} />
          <Mails t={t} reload={reload} />
          {t.usage && <p className="card-hint task-usage" title={tr('What this task used so far: an estimate at list prices')}>{spentLine(t.usage)}</p>}
          {error && <p className="task-error" role="alert">{error}</p>}
          {live ? <button type="button" className="card-btn" disabled={busy} onClick={() => act('stop')}>{tr('Stop')}</button>
            : t.pr?.state !== 'merged' && (
              <form className="task-reply" {...files.drop} onSubmit={(e) => { e.preventDefault(); if (ready) act('reply', { text, ...files.body }); }}>
                <Added files={files} />
                <MicLine mic={mic} />
                <AttachButton files={files} disabled={busy} />
                <textarea className="card-task" rows={1} dir="auto" value={text} placeholder={tr('Reply…')} aria-label={tr('Reply')} onPaste={files.onPaste} onChange={(e) => setText(e.target.value)} />
                <MicButton mic={mic} disabled={busy} />
                <button className="card-btn" disabled={!ready}>{tr('Send')}</button>
              </form>
            )}
        </div>
      )}
    </Box>
  );
}

// `people`: the card of a department, where you choose whom you write to. `about`: what a task can be about, when the
// server works on more than one thing; the first is the usual one. `choose`: nobody is chosen for you. `extra`: goes
// along with the task. `onGiven(name)`, `onDraft(whether something is written)`: for whoever shows this form.
export function GiveTask({ agent: only, name: onlyName, people, about = [], tasks, error: offline, reload, title, choose, extra, onGiven, onDraft }) {
  const [to, setTo] = useState(choose ? null : people?.[0]?.id);
  const [on, setOn] = useState('');
  const agent = people ? (people.some((a) => a.id === to) ? to : choose ? null : people[0]?.id) : only;
  const name = people ? people.find((a) => a.id === agent)?.name : onlyName;
  const topic = on || about[0]?.id;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const files = useAttach();
  const mic = useMic(text, setText, busy);
  const ready = agent && (text.trim() || files.some) && !files.busy && !busy;
  const draft = !!text.trim() || files.some;
  useEffect(() => { onDraft?.(draft); }, [draft]);
  const give = async () => {
    setBusy(true); setError('');
    try { await api('', { agent, text, ...files.body, ...(about.length > 1 ? { about: topic } : {}), ...extra }); setText(''); files.clear(); onGiven?.(name); } catch (e) { setError(e.message); }
    setBusy(false); reload();
  };
  return (
    <>
      <h3>{title ?? (people ? tr('Talk to them') : tr('Give a task'))}</h3>
      {(people?.length > 1 || about.length > 1) && (
        <div className="give-row">
          {people?.length > 1 && <div className="pick" role="group" aria-label={tr('To')}>{people.map((a) => <button key={a.id} type="button" className={agent === a.id ? 'on' : ''} aria-pressed={agent === a.id} onClick={() => setTo(a.id)}>{a.name}{choose && a.title && a.title !== a.name && <small>{a.title}</small>}</button>)}</div>}
          {about.length > 1 && <div className="pick about" role="group" aria-label={tr('About')}><span>{tr('About')}</span>{about.map((x) => <button key={x.id} type="button" className={topic === x.id ? 'on' : ''} aria-pressed={topic === x.id} title={x.hint} onClick={() => setOn(x.id)}>{x.name}</button>)}</div>}
        </div>
      )}
      <div className="give-box" {...files.drop}>
      <textarea className="card-task" rows={3} dir="auto" value={text} placeholder={name ? tr('What should {name} do?', { name }) : tr('Choose who, and write what to do')} aria-label={tr('Give a task')}
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && ready) give(); }} onPaste={files.onPaste} />
      <Added files={files} />
      <MicLine mic={mic} />
      <div className="card-row">
        <AttachButton files={files} disabled={busy} />
        <MicButton mic={mic} disabled={busy} />
        <button type="button" className="card-btn main" disabled={!ready} onClick={give}>{tr('Send')}</button>
        <span className="card-hint">{tr('Code changes come back as a draft PR. Nothing is merged without your click.')}</span>
      </div>
      </div>
      {(error || offline) && <p className="task-error" role="alert">{error || offline}</p>}
      {tasks.length > 0 && <><h3>{tr('Tasks')}</h3><ul className="tasks">{tasks.map((t, i) => <Task key={t.id} t={t} first={i === 0} reload={reload} />)}</ul></>}
    </>
  );
}
