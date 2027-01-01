// The task board: everything the team was given, by where it stands, with the numbers of today on top.
import { useEffect, useState } from 'react';
import { useOffice } from './store.js';
import { useManage, money } from './manage.js';
import { deptOf, MANAGEMENT } from './depts.js';
import { useBoard, numbers, span } from './work.js';
import { Rows, Stat, Spark } from './Row.jsx';
import { tr } from './text.js';

const TABS = [['all', tr('All')], ['running', tr('Running')], ['waiting', tr('Waiting for you')], ['done', tr('Done')]];
const FEW = 12;

export default function Board() {
  const close = useManage((s) => s.close);
  const { on, tasks, error, load, tab } = useBoard();
  const team = useOffice((s) => s.team);
  const setTab = (t) => useBoard.setState({ tab: t });
  const [dept, setDept] = useState('');
  const [find, setFind] = useState('');
  const [all, setAll] = useState(false);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') close(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [close]);
  const where = new Map([['manager', MANAGEMENT], ...team.filter((r) => r.id !== 'manager').map((r) => [r.id, deptOf(r)])]);
  const depts = [...new Set([...where.values()].filter(Boolean))].filter((d) => d !== MANAGEMENT || tasks.some((t) => t.agent === 'manager'));
  const inDept = tasks.filter((t) => !dept || where.get(t.agent) === dept);
  const n = numbers(inDept);
  const words = find.trim().toLowerCase();
  const pick = (l) => (words ? l.filter((t) => `${t.title} ${t.last} ${[t.pr, t.ask].map((p) => (p ? `#${p.number} ${p.title}` : '')).join(' ')}`.toLowerCase().includes(words)) : l);
  const groups = [
    ['waiting', tr('Waiting for you'), pick(n.waiting), tr('Nothing waits for you.')],
    ['running', tr('Running'), pick(n.running), tr('Nothing is running.')],
    ['done', tr('Done'), pick(n.done), words ? tr('Nothing was found.') : tr('Nothing yet.')],
  ].filter(([k]) => tab === 'all' || tab === k);
  return (
    <div className="card-veil" onClick={close}>
      <section className="card sheet board" role="dialog" aria-modal="true" aria-label={tr('Task board')} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <div><h2>{tr('Task board')}</h2><p>{tr('Everything the team was given: what runs, what waits for you and what is done.')}</p></div>
          <button type="button" className="card-x" onClick={close} aria-label={tr('Close')}>×</button>
        </header>
        <div className="sheet-body">
          <div className="stats">
            <Stat label={tr('Waiting for you')} value={n.waiting.length} warn={n.waiting.length > 0} onClick={() => setTab('waiting')} />
            <Stat label={tr('Running')} value={n.running.length} onClick={() => setTab('running')} />
            <Stat label={tr('Done today')} value={n.today} hint={tr('The line: the last seven days')}><Spark values={n.perDay} color="#6fe0a8" /></Stat>
            <Stat label={tr('Merged today')} value={n.merged} />
            <Stat label={tr('Avg. time')} value={span(n.took)} hint={tr('From the request to the first answer, in the last seven days')}><Spark values={n.tookPerDay} color="#8fb4ff" /></Stat>
            <Stat label={tr('Used today')} value={`≈${money(n.cost)}`} hint={tr('An estimate at list prices, of the tasks that moved today')} />
          </div>
          <div className="board-bar">
            <div className="pick" role="group" aria-label={tr('Show')}>{TABS.map(([k, l]) => <button key={k} type="button" className={tab === k ? 'on' : ''} aria-pressed={tab === k} onClick={() => setTab(k)}>{l} <i>{k === 'all' ? inDept.length : n[k].length}</i></button>)}</div>
            <select value={dept} aria-label={tr('Department')} onChange={(e) => setDept(e.target.value)}><option value="">{tr('All departments')}</option>{depts.map((d) => <option key={d}>{d}</option>)}</select>
            <input type="search" value={find} placeholder={tr('Search…')} aria-label={tr('Search the tasks')} dir="auto" onChange={(e) => setFind(e.target.value)} />
          </div>
          {error && <p className="task-error" role="alert">{error}</p>}
          {on === null ? <p className="card-empty">{tr('Loading…')}</p> : groups.map(([k, title, list, empty]) => {
            const shown = k === 'done' && !all ? list.slice(0, FEW) : list;
            return (
              <section key={k}>
                <h3 className={`h-${k}`}><i className="h-dot" />{title} · {list.length}</h3>
                <Rows list={shown} empty={empty} />
                {shown.length < list.length && <button type="button" className="card-btn more" onClick={() => setAll(true)}>{tr('Show all {n}', { n: list.length })}</button>}
              </section>
            );
          })}
        </div>
      </section>
    </div>
  );
}
