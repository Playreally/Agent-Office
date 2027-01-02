// The schedule: the tasks that start by themselves, by who does them. A change is asked for in a conversation with the
// worker, who proposes it (Proposal.jsx); the form is the second way. A server that takes no proposals
// (`schedule.talk` is not there) has the form only.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useManage } from './manage.js';
import { useBoard, LIVE, placeOf } from './work.js';
import { ask, api, Task } from './Tasks.jsx';
import { useMic, MicButton, MicLine } from './Mic.jsx';
import { Sheet, Field, useSave, Note } from './Sheet.jsx';
import { DAYS, dayName, daysLine, nextLine, lastLine, groupRows } from './schedule-rules.js';
import { tr, dirOf } from './text.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const blankRow = (agent) => ({ isNew: true, agent, text: '', days: ['mon'], time: '09:00', on: false });
function ScheduleForm({ start, people, zone, hint, onDirty, onDone }) {
  const [f, setF] = useState(start);
  const [removing, setRemoving] = useState(false);
  const { busy, note, setNote, save } = useSave();
  const set = (patch) => { setF((p) => ({ ...p, ...patch })); setNote(null); };
  const dirty = !same(f, start);
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty]);
  const ready = f.text.trim() && f.days.length > 0 && f.time;
  const send = async () => { const r = await save('schedule', { isNew: f.isNew, id: f.id, agent: f.agent, text: f.text, days: f.days, time: f.time }); if (r) onDone(r.note); };
  const remove = async () => { const r = await save('schedule-remove', { id: f.id }); if (r) onDone(r.note); };
  return (
    <form className="form sch-form" onSubmit={(e) => { e.preventDefault(); if (ready && dirty && !busy) send(); }}>
      <Field label={tr('Who')}>
        <select value={f.agent} onChange={(e) => set({ agent: e.target.value })}>{people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
      </Field>
      <Field label={tr('Time')} hint={zone?.name ? tr('{name} time.', { name: zone.name }) : ''}>
        <input type="time" value={f.time} required onChange={(e) => set({ time: e.target.value.slice(0, 5) })} />
      </Field>
      <div className="fld wide" role="group" aria-label={tr('Days')}>
        <span className="fld-l">{tr('Days')}</span>
        <div className="pick">{DAYS.map((d) => { const has = f.days.includes(d); return <button key={d} type="button" className={has ? 'on' : ''} aria-pressed={has} onClick={() => set({ days: DAYS.filter((x) => (x === d ? !has : f.days.includes(x))) })}>{dayName(d)}</button>; })}</div>
      </div>
      <Field wide label={tr('What to do')} hint={[tr('They get exactly this text, as if you had just sent it.'), hint].filter(Boolean).join(' ')}>
        <textarea rows={5} value={f.text} maxLength={4000} dir="auto" onChange={(e) => set({ text: e.target.value })} />
      </Field>
      <div className="form-foot wide">
        <button className="card-btn main" disabled={!ready || !dirty || busy}>{busy ? tr('Saving…') : f.isNew ? tr('Add, switched off') : tr('Save')}</button>
        <button type="button" className="card-btn" disabled={busy} onClick={() => onDone(null)}>{dirty ? tr('Discard') : tr('Close')}</button>
        <Note note={note} />
        {!f.isNew && (removing
          ? <span className="form-remove">{tr('Remove this scheduled task?')} <button type="button" className="card-btn bad" disabled={busy} onClick={remove}>{tr('Remove')}</button><button type="button" className="card-btn" onClick={() => setRemoving(false)}>{tr('Keep')}</button></span>
          : <button type="button" className="card-btn form-remove" disabled={busy} onClick={() => setRemoving(true)}>{tr('Remove…')}</button>)}
      </div>
    </form>
  );
}

// A conversation with the worker about one row, or about a new one (`plan`: its id, or 'new'). `going`: one that is
// open already. It is a task of that worker like any other, so it is on their card and on the board too.
function Talk({ agent, plan, name, going, onDirty }) {
  const [id, setId] = useState(going ?? null);
  const [task, setTask] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const again = useRef(() => {});
  const mic = useMic(text, setText, busy);
  const unsent = !id && !!text.trim();
  useEffect(() => { onDirty(unsent); return () => onDirty(false); }, [unsent]);
  useEffect(() => {
    if (!id) return undefined;
    let timer; let gone = false; let seq = 0;
    const load = async () => {
      clearTimeout(timer);
      const my = ++seq; let wait = 10_000;
      try { const r = await ask(`/hq/tasks/${id}`); if (gone || my !== seq) return; setTask(r.task); setError(''); if (LIVE.has(r.task.state)) wait = 2500; } catch (e) { if (gone || my !== seq) return; setError(e.message); }
      timer = setTimeout(load, wait);
    };
    again.current = load; load();
    return () => { gone = true; clearTimeout(timer); };
  }, [id]);
  const reload = useCallback(() => { again.current(); useBoard.getState().load(); }, []);
  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true); setError('');
    try { const t = await api('', { agent, text, plan }); setTask(t); setId(t.id); setText(''); useBoard.getState().load(); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  return (
    <div className="sch-talk">
      {id ? (task ? <Task t={task} first bare reload={reload} /> : !error && <p className="card-empty">{tr('Loading…')}</p>) : (
        <form onSubmit={(e) => { e.preventDefault(); send(); }}>
          <textarea className="card-task" rows={3} dir="auto" value={text} maxLength={8000} aria-label={tr('Write to {name}', { name })}
            placeholder={plan === 'new' ? tr('Tell {name} what to do, on which days and at what time', { name }) : tr('Tell {name} what to change', { name })}
            onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } }} />
          <MicLine mic={mic} />
          <div className="card-row wrap">
            <MicButton mic={mic} disabled={busy} />
            <button className="card-btn main" disabled={!text.trim() || busy}>{busy ? tr('Sending…') : tr('Send')}</button>
            <span className="card-hint">{tr('{name} answers with a proposal. It is saved only when you confirm it.', { name })}</span>
          </div>
        </form>
      )}
      {error && <p className="task-error" role="alert">{error}</p>}
    </div>
  );
}

export default function ScheduleSheet() {
  const config = useManage((s) => s.config);
  const load = useManage((s) => s.load);
  const open = useManage((s) => s.open);
  const focus = useManage((s) => s.focus); // { agent, row } when it was opened from someone's card
  const board = useBoard((s) => s.tasks);
  const { rows, zone, hint, talk, limits } = config.schedule;
  const [who, setWho] = useState(focus?.agent ?? ''); // whose rows are shown; '' is everyone's
  const [sel, setSel] = useState(focus?.row ?? null); // the row that is open: its id, or 'new'
  const [form, setForm] = useState(!talk); // the open one is changed in the form
  const [to, setTo] = useState(focus?.agent ?? config.team[0]?.id ?? 'manager'); // who gets a new one
  const [begun, setBegun] = useState(0); // a new conversation for each new row
  const [dirty, setDirty] = useState(false);
  const [going, setGoing] = useState(''); // the row whose switch is being saved
  const { note, setNote, save } = useSave();
  useEffect(() => { load(); }, []); // when each ran last may have changed since the page was opened
  const people = [{ id: 'manager', name: config.manager.person.name, role: tr('Manager') }, ...config.team.map((w) => ({ id: w.id, name: w.person.name, role: w.room }))].map((p) => ({ ...p, label: p.name ? `${p.name} · ${p.role}` : p.role }));
  const person = (id) => people.find((p) => p.id === id) ?? { id, name: id, role: '' };
  const short = (id) => person(id).name || person(id).role;
  const groups = groupRows(rows, people.map((p) => p.id));
  const shown = groups.filter((g) => !who || g.agent === who);
  const waits = board.flatMap((t) => t.proposals ?? []);
  const free = () => { setNote(dirty ? { text: tr('Send, save or discard what you wrote first.'), bad: true } : null); return !dirty; };
  const go = (id) => { if (!free()) return; setForm(!talk); setSel(sel === id ? null : id); };
  const add = () => { if (!free()) return; setForm(!talk); if (who) setTo(who); setBegun((n) => n + 1); setSel('new'); };
  const only = (id) => { if (!free()) return; setSel(null); setWho(id); };
  const done = (said) => { setDirty(false); setSel(null); setNote(said); };
  const flip = async (r) => { setGoing(r.id); await save('schedule', { id: r.id, on: !r.on }); setGoing(''); };
  const formOf = (start) => <ScheduleForm key={start.id ?? 'new'} start={start} people={people} zone={zone} hint={hint} onDirty={setDirty} onDone={done} />;
  const edit = (r) => ({ id: r.id, agent: r.agent, text: r.text, days: r.days, time: r.time });
  const other = talk && <button type="button" className="linkish sch-other" onClick={() => { if (free()) setForm(!form); }}>{form ? tr('Ask in words instead') : tr('Use the form instead')}</button>;
  const full = limits && (rows.length >= limits.all ? tr('There are {n} scheduled tasks, which is the most there can be.', { n: limits.all })
    : rows.filter((r) => r.agent === to).length >= limits.each ? tr('{name} has {n} scheduled tasks, which is the most one can have.', { name: short(to), n: limits.each }) : '');
  // a conversation about this row that is still going on, or waits for an answer
  const about = (r) => board.find((t) => !t.chat && placeOf(t) !== 'done' && (t.plan === r.id || t.proposals?.some((p) => p.was?.id === r.id)))?.id;
  return (
    <Sheet title={tr('Schedule')} sub={tr('Tasks that start by themselves. Each run is a normal task, on the card of whoever does it.')} dirty={dirty}>
      {waits.length > 0 && <button type="button" className="sch-waits" onClick={() => { if (!free()) return; useBoard.setState({ tab: 'waiting' }); open('board'); }}>{waits.length === 1 ? tr('1 proposed change waits for you') : tr('{n} proposed changes wait for you', { n: waits.length })} <span aria-hidden="true">›</span></button>}
      <div className="sch-bar">
        {(groups.length > 1 || who) && (
          <div className="pick" role="group" aria-label={tr('Whose')}>
            <button type="button" className={who ? '' : 'on'} aria-pressed={!who} onClick={() => only('')}>{tr('Everyone')} <i>{rows.length}</i></button>
            {[...people, ...groups.filter((g) => !people.some((p) => p.id === g.agent)).map((g) => ({ id: g.agent }))].filter((p) => p.id === who || groups.some((g) => g.agent === p.id)).map((p) => (
              <button key={p.id} type="button" className={who === p.id ? 'on' : ''} aria-pressed={who === p.id} onClick={() => only(p.id)}><bdi>{short(p.id)}</bdi> <i>{groups.find((g) => g.agent === p.id)?.rows.length ?? 0}</i></button>
            ))}
          </div>
        )}
        {sel !== 'new' && <button type="button" className="card-btn main" onClick={add}>{tr('Add a scheduled task')}</button>}
      </div>
      {(going || note) && <div className="sch-note">{going ? <span className="card-hint" role="status">{tr('Saving…')}</span> : <Note note={note} />}</div>}

      {sel === 'new' && (
        <section className="sch-new">
          <header><h3>{tr('A new scheduled task')}</h3><button type="button" className="card-x" aria-label={tr('Close')} onClick={() => { if (free()) setSel(null); }}>×</button></header>
          {form ? formOf(blankRow(to)) : (
            <>
              <Field label={tr('Who')}><select value={to} onChange={(e) => { if (free()) { setTo(e.target.value); setBegun((n) => n + 1); } }}>{people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></Field>
              {full ? <p className="sheet-note bad">{full}</p> : <Talk key={`${to}:${begun}`} agent={to} plan="new" name={short(to)} onDirty={setDirty} />}
            </>
          )}
          {other}
        </section>
      )}

      {shown.length === 0 && sel !== 'new' && <p className="card-empty">{who ? tr('Nothing is scheduled for {name} yet.', { name: short(who) }) : tr('Nothing is scheduled yet.')}</p>}
      {shown.map((g) => (
        <section key={g.agent} className="sch-group">
          <h3><bdi>{short(g.agent)}</bdi>{person(g.agent).name && person(g.agent).role && <em>{person(g.agent).role}</em>}<span>{tr('{on} on · {off} off', { on: g.on, off: g.rows.length - g.on })}</span></h3>
          <ul className="sch">
            {g.rows.map((r) => (
              <li key={r.id} className={r.on ? 'on' : 'off'}>
                <div className="sch-top">
                  <button type="button" className="sch-text" aria-expanded={sel === r.id} onClick={() => go(r.id)}>
                    <b dir={dirOf(r.text)}>{r.text}</b>
                    <span className="sch-when"><i className={`sch-st ${r.on ? 'on' : ''}`}>{r.on ? tr('On') : tr('Off')}</i>{daysLine(r.days)} · {r.time}{zone?.name ? ` (${zone.name})` : ''}</span>
                    <span>{[r.on ? (r.next ? tr('Next: {when}', { when: nextLine(r.next, zone) }) : tr('No next run')) : tr('Does not run'), r.last ? tr('last ran {day}', { day: lastLine(r.last) }) : tr('has not run yet')].join(' · ')}</span>
                    {waits.some((p) => p.was?.id === r.id) && <span className="sch-wait">{tr('A proposed change waits for you')}</span>}
                  </button>
                  <button type="button" role="switch" className="switch" aria-checked={r.on} aria-label={tr('Runs by itself: {what}', { what: r.text.slice(0, 60) })} aria-busy={going === r.id} disabled={!!going || (sel === r.id && dirty)} onClick={() => flip(r)}><i /></button>
                </div>
                {sel === r.id && (form ? <>{formOf(edit(r))}{other}</> : (
                  <div className="sch-open">
                    <p className="sch-full" dir={dirOf(r.text)}>{r.text}</p>
                    <h4>{tr('Change it')}</h4>
                    <Talk agent={r.agent} plan={r.id} name={short(r.agent)} going={about(r)} onDirty={setDirty} />
                    {other}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="card-hint sheet-foot">{tr('Every run uses tokens, like a task you give. Send the text once by hand first, and read under Usage what it cost.')}</p>
    </Sheet>
  );
}
