// A department's card: its numbers, what waits for you, who works there and how far they are, its tools and skills.
import { useEffect, useState } from 'react';
import { useOffice } from './store.js';
import { deptOf, MANAGEMENT } from './depts.js';
import { useTasks, GiveTask } from './Tasks.jsx';
import { useManage } from './manage.js';
import { useBoard, numbers, percent, span, LIVE } from './work.js';
import { Rows, Stat, Spark } from './Row.jsx';
import Tools, { ToolTiles, useTools, toolsOf } from './Tools.jsx';
import Icon from './Icon.jsx';
import { tr, STATE_LABEL } from './text.js';

function Person({ a, task, role, onClick, onChat, news }) {
  const pc = task ? percent(task) : null;
  const state = a.down ? 'down' : task?.state === 'running' ? 'working' : a.state;
  return (
    <li className={onChat ? 'with-chat' : ''}>
      <button type="button" onClick={onClick}>
        <span className="dept-face" style={{ background: a.color }}><Icon kind={a.id === 'manager' ? 'manager' : a.kind} size={17} /></span>
        <b dir="auto">{a.name}</b>
        <em>{role}</em>
        <span className={`st st-${state}`}>{STATE_LABEL(state)}</span>
        {(task || a.task) && <small dir="auto">{task?.title ?? a.task}</small>}
        {task && <span className={`bar ${pc === null ? 'free' : ''}`}><i style={pc === null ? undefined : { width: `${Math.max(3, pc)}%` }} /></span>}
        {task && <small className="bar-l">{pc === null ? task.now || tr('Starting…') : tr('{a} of {b} steps', { a: task.steps.done, b: task.steps.total })} · {span(Date.now() - task.since)}</small>}
      </button>
      {onChat && <button type="button" className="dept-chat" aria-label={news ? tr('Chat with {name}: something new', { name: a.name }) : tr('Chat with {name}', { name: a.name })} onClick={onChat}>{tr('Chat')}{news && <i className="news-dot" />}</button>}
    </li>
  );
}

export default function DeptCard() {
  const name = useOffice((s) => s.dept);
  const team = useOffice((s) => s.team);
  const agents = useOffice((s) => s.agents);
  const openProfile = useOffice((s) => s.openProfile);
  const openDept = useOffice((s) => s.openDept);
  const openChat = useOffice((s) => s.openChat);
  const hasChat = useOffice((s) => s.hasChat); const hasTopics = useOffice((s) => s.hasTopics); const chatNews = useOffice((s) => s.chatNews);
  const asked = useOffice((s) => s.deptTool); // a connection to open on: back from a sign-in
  const manage = useManage((s) => (s.on ? s.open : null));
  const config = useManage((s) => s.config);
  const board = useBoard();
  const tools = useTools();
  const [tab, setTab] = useState('overview');
  const [tool, setTool] = useState(null);
  const roles = name ? [{ id: 'manager' }, ...team.filter((r) => r.id !== 'manager')].filter((r) => deptOf(r) === name && agents[r.id]) : [];
  const ids = roles.map((r) => r.id);
  const given = useTasks(ids.join(','));
  const close = () => openDept(null);
  useEffect(() => { setTab(asked ? 'tools' : 'overview'); setTool(asked ?? null); if (name) { useTools.getState().load(); useBoard.getState().load(); } }, [name, asked]);
  useEffect(() => {
    if (!name) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [name]);
  if (!name || !roles.length) return null;
  const people = roles.map((r) => agents[r.id]);
  const mine = board.tasks.filter((t) => ids.includes(t.agent));
  const n = numbers(mine);
  const busy = (id) => mine.find((t) => t.agent === id && t.state === 'running') ?? mine.find((t) => t.agent === id && LIVE.has(t.state));
  const all = [...new Set([...(tools.connections.some((c) => c.depts.includes(MANAGEMENT)) || name === MANAGEMENT ? [MANAGEMENT] : []), ...team.map(deptOf).filter(Boolean)])];
  const skills = (config?.skills ?? []).map((s) => ({ ...s, by: s.usedBy.filter((id) => ids.includes(id)) })).filter((s) => s.by.length);
  const TABS = [['overview', tr('Overview')], ['tasks', tr('Tasks')], ...(tools.on ? [['tools', tr('Tools')]] : [])];
  const go = (t, what = null) => { setTab(t); setTool(what); };
  return (
    <div className="card-veil" onClick={close}>
      <section className="card dept" role="dialog" aria-modal="true" aria-label={name} onClick={(e) => e.stopPropagation()}>
        <header className="card-head dept-head">
          <span className="dept-icon"><Icon kind="dept" size={22} /></span>
          <div className="card-who"><h2 dir="auto">{name}</h2><p>{people.length === 1 ? tr('1 person') : tr('{n} people', { n: people.length })} · {n.running.length ? tr('{n} running', { n: n.running.length }) : tr('all quiet')}</p></div>
          <button type="button" className="card-x" onClick={close} aria-label={tr('Close')}>×</button>
        </header>
        {board.on && <nav className="tabs" aria-label={name}>
          {TABS.map(([k, l]) => <button key={k} type="button" className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>{l}{k === 'tasks' && n.waiting.length > 0 && <i>{n.waiting.length}</i>}</button>)}
          {manage && name !== MANAGEMENT && <button type="button" onClick={() => { close(); manage('team', roles[0].id); }}>{tr('Edit team')}</button>}
        </nav>}

        {(tab === 'overview' || !board.on) && <>
          {board.on && <div className="stats">
            <Stat label={tr('Done today')} value={n.today} hint={tr('The line: the last seven days')}><Spark values={n.perDay} color="#6fe0a8" /></Stat>
            <Stat label={tr('Running')} value={n.running.length} onClick={() => go('tasks')} />
            <Stat label={tr('Waiting for you')} value={n.waiting.length} warn={n.waiting.length > 0} onClick={() => go('tasks')} />
            <Stat label={tr('Avg. time')} value={span(n.took)} hint={tr('From the request to the first answer, in the last seven days')}><Spark values={n.tookPerDay} color="#8fb4ff" /></Stat>
          </div>}
          {n.waiting.length > 0 && <><h3 className="h-waiting"><i className="h-dot" />{tr('Waiting for you')} · {n.waiting.length}</h3><Rows list={n.waiting.slice(0, 3)} showDept={false} />{n.waiting.length > 3 && <button type="button" className="linkish more" onClick={() => go('tasks')}>{tr('All {n}', { n: n.waiting.length })}</button>}</>}
          <h3>{tr('People')}{given.on && board.on && <button type="button" className="linkish h-act" onClick={() => go('tasks')}>{tr('Give a task')}</button>}</h3>
          <ul className="dept-people">{people.map((a) => <Person key={a.id} a={a} task={busy(a.id)} role={a.id === 'manager' ? tr('Manager') : a.title} onClick={() => { close(); openProfile(a.id); }} news={a.id === 'manager' && chatNews} onChat={hasTopics || (hasChat && a.id === 'manager') ? () => openChat(a.id) : null} />)}</ul>
          {tools.on && <><h3>{tr('Connected tools')}<span className="h-note">{tr('{n} live', { n: toolsOf(tools, name, ids).has.length + toolsOf(tools, name, ids).mine.filter((c) => c.state === 'on').length })}</span></h3><ToolTiles dept={name} ids={ids} onOpen={(id) => go('tools', id)} /></>}
          {config && <><h3>{tr('Skills')}{manage && <button type="button" className="linkish h-act" onClick={() => { close(); manage('skills'); }}>{tr('Manage')}</button>}</h3>
            {skills.length ? <ul className="skills">{skills.map((s) => { const on = s.by.some((id) => busy(id)?.state === 'running'); return <li key={s.name} title={s.description}><i className={on ? 'on' : ''} /><code>{s.name}</code><span>{s.by.map((id) => agents[id]?.name).join(', ')}</span></li>; })}</ul> : <p className="card-empty">{tr('Nobody here has a skill of their own yet.')}</p>}</>}
        </>}

        {board.on && tab === 'tasks' && <>
          {given.on && <GiveTask people={people} about={given.about} error={given.error} reload={() => { given.reload(); board.load(); }} tasks={[]} />}
          <h3 className="h-waiting"><i className="h-dot" />{tr('Waiting for you')} · {n.waiting.length}</h3><Rows list={n.waiting} showDept={false} empty={tr('Nothing waits for you.')} />
          <h3 className="h-running"><i className="h-dot" />{tr('Running')} · {n.running.length}</h3><Rows list={n.running} showDept={false} empty={tr('Nothing is running.')} />
          <h3 className="h-done"><i className="h-dot" />{tr('Done')} · {n.done.length}</h3><Rows list={n.done.slice(0, 15)} showDept={false} empty={tr('Nothing yet.')} />
          {n.done.length > 15 && manage && <button type="button" className="linkish more" onClick={() => { close(); useBoard.setState({ tab: 'done' }); manage('board'); }}>{tr('All of it is on the task board')}</button>}
        </>}
        {board.on && tab === 'tools' && <Tools dept={name} ids={ids} all={all} start={tool} />}
        {!board.on && given.on && <GiveTask people={people} about={given.about} error={given.error} reload={given.reload} tasks={given.tasks.slice(0, 12)} />}
      </section>
    </div>
  );
}
