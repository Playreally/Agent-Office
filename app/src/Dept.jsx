// A department's card: who works there, a place to write to any of them, what waits, what runs and what was done.
import { useEffect } from 'react';
import { useOffice } from './store.js';
import { deptOf } from './depts.js';
import { useTasks, GiveTask, Task, LIVE } from './Tasks.jsx';
import { useManage } from './manage.js';
import Icon from './Icon.jsx';
import { tr, STATE_LABEL } from './text.js';

const needsNoy = (t) => !LIVE.has(t.state) && (t.state === 'failed' || t.state === 'interrupted' || [t.pr, ...(t.more ?? []), t.ask].some((p) => p?.state === 'open'));

export default function DeptCard() {
  const name = useOffice((s) => s.dept);
  const team = useOffice((s) => s.team);
  const agents = useOffice((s) => s.agents);
  const openProfile = useOffice((s) => s.openProfile);
  const openDept = useOffice((s) => s.openDept);
  const manage = useManage((s) => (s.on ? s.open : null));
  const roles = name ? [{ id: 'manager' }, ...team.filter((r) => r.id !== 'manager')].filter((r) => deptOf(r) === name && agents[r.id]) : [];
  const given = useTasks(roles.map((r) => r.id).join(','));
  const close = () => openDept(null);
  useEffect(() => {
    if (!name) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [name]);
  if (!name || !roles.length) return null;
  const people = roles.map((r) => agents[r.id]);
  const groups = [
    [tr('Waiting for you'), given.tasks.filter(needsNoy), tr('Nothing waits for you.')],
    [tr('In work and in line'), given.tasks.filter((t) => LIVE.has(t.state)), tr('Nothing is running.')],
    [tr('Done lately'), given.tasks.filter((t) => !LIVE.has(t.state) && !needsNoy(t)).slice(0, 10), tr('Nothing yet.')],
  ];
  return (
    <div className="card-veil" onClick={close}>
      <section className="card dept" role="dialog" aria-modal="true" aria-label={name} onClick={(e) => e.stopPropagation()}>
        <header className="card-head dept-head">
          <span className="dept-icon"><Icon kind="dept" size={22} /></span>
          <div className="card-who"><h2 dir="auto">{name}</h2><p>{people.length === 1 ? tr('1 person') : tr('{n} people', { n: people.length })} · {tr('{n} working', { n: people.filter((a) => a.state === 'working').length })}</p></div>
          <button type="button" className="card-x" onClick={close} aria-label={tr('Close')}>×</button>
        </header>
        <ul className="dept-people">
          {people.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => { close(); openProfile(a.id); }}>
                <span className="dept-face" style={{ background: a.color }}><Icon kind={a.id === 'manager' ? 'manager' : a.kind} size={17} /></span>
                <b dir="auto">{a.name}</b>
                <em>{a.id === 'manager' ? tr('Manager') : a.title}</em>
                <span className={`st st-${a.down ? 'down' : a.state}`}>{STATE_LABEL(a.down ? 'down' : a.state)}</span>
                {a.task && <small dir="auto">{a.task}</small>}
              </button>
            </li>
          ))}
        </ul>
        {given.on && <GiveTask people={people} about={given.about} error={given.error} reload={given.reload} tasks={[]} />}
        {given.on && groups.map(([title, list, empty], g) => (
          <section key={title}>
            <h3>{title}{list.length > 0 && <i className="dept-n">{list.length}</i>}</h3>
            {list.length === 0 ? <p className="card-empty">{empty}</p>
              : <ul className="tasks">{list.map((t) => <Task key={t.id} t={t} who={agents[t.agent]?.name} first={g === 1 && list.length === 1} reload={given.reload} />)}</ul>}
          </section>
        ))}
        {manage && name !== 'Management' && <div className="card-actions"><button type="button" className="card-btn" onClick={() => { close(); manage('team', roles[0].id); }}>{tr('Edit the team…')}</button></div>}
      </section>
    </div>
  );
}
