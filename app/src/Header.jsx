// The bar over the office: everything that is managed from here. Shown only when the server keeps the office's
// settings (manage.js); each entry opens a sheet (Manage.jsx).
import { useEffect } from 'react';
import { useBoard, numbers, unreadOf, titleOf } from './work.js';
import { allowSound } from './sound.js';
import { useManage } from './manage.js';
import { useOffice } from './store.js';
import { useCounts } from './Screen.jsx';
import { onOf } from './schedule-rules.js';
import { tr } from './text.js';

const MENU = [
  ['team', tr('Team')], ['skills', tr('Skills')], ['rules', tr('Rules')], ['schedule', tr('Schedule')],
  ['usage', tr('Usage')], ['office', tr('Office')], ['system', tr('System')],
];

const TITLE = typeof document === 'undefined' ? '' : document.title;

export const signOut = () => fetch('/hq/logout', { method: 'POST' }).catch(() => {}).finally(() => location.assign('/hq/login'));

export default function Header() {
  const on = useManage((s) => s.on);
  const config = useManage((s) => s.config);
  const sheet = useManage((s) => s.sheet);
  const open = useManage((s) => s.open);
  const title = useOffice((s) => s.scene?.title) || tr('Agent Office');
  const working = useOffice((s) => Object.values(s.agents).filter((a) => a.state === 'working').length);
  const conn = useOffice((s) => s.conn);
  const c = useCounts();
  const board = useBoard();
  useEffect(() => { if (on) useBoard.getState().load(); return () => useBoard.getState().stop(); }, [on]);
  const unread = on ? unreadOf(board.tasks).length : 0;
  useEffect(() => { document.title = titleOf(TITLE, unread); return () => { document.title = TITLE; }; }, [unread]);
  useEffect(() => {
    if (!on) return undefined;
    const touch = () => { if (useOffice.getState().answerSound) allowSound(); };
    for (const k of ['pointerup', 'click', 'keydown']) window.addEventListener(k, touch);
    return () => { for (const k of ['pointerup', 'click', 'keydown']) window.removeEventListener(k, touch); };
  }, [on]);
  const bad = c.critical + c.major;
  if (!on || !config) return null;
  const n = { team: config.team.length + 1, skills: config.skills.length, schedule: config.schedule && onOf(config.schedule.rows).short };
  const now = board.on ? numbers(board.tasks) : null;
  const go = (tab) => { useBoard.setState({ tab }); open('board'); };
  return (
    <header className="hdr">
      <b className="hdr-title"><i className="hdr-mark" aria-hidden="true" />{title}</b>
      {now && (
        <button type="button" className={`hdr-board ${sheet === 'board' ? 'on' : ''}`} aria-haspopup="dialog" onClick={() => go('all')}>
          {tr('Task board')}
          <span className="hb run" title={tr('Running')}><i />{now.running.length}</span>
          <span className={`hb wait ${now.waiting.length ? 'some' : ''}`} title={tr('Waiting for you')}><i />{now.waiting.length}</span>
          <span className="hb done" title={tr('Done today')}><i />{now.today}</span>
        </button>
      )}
      {board.reads && (
        <button type="button" className={`hdr-unread ${unread ? 'some' : ''} ${sheet === 'answers' ? 'on' : ''}`} aria-haspopup="dialog" title={tr('Unread answers')} aria-label={tr('Unread answers: {n}', { n: unread })} onClick={() => open('answers')}>
          <span aria-hidden="true">💬</span><b>{unread}</b>
        </button>
      )}
      <nav className="hdr-menu" aria-label={tr('Manage the office')}>
        {MENU.filter(([k]) => k !== 'schedule' || config.schedule).map(([k, label]) => (
          <button key={k} type="button" className={sheet === k ? 'on' : ''} aria-haspopup="dialog" title={k === 'schedule' ? onOf(config.schedule.rows).long : undefined} onClick={() => open(k)}>
            {label}{n[k] !== undefined && <i>{n[k]}</i>}
          </button>
        ))}
      </nav>
      <span className="hdr-side">
        {conn === 'error' && <span className="hdr-bad">{tr('No connection')}</span>}
        {bad > 0 && <button type="button" className="hdr-bad" onClick={() => open('system')}>{bad === 1 ? tr('1 problem') : tr('{n} problems', { n: bad })}</button>}
        <span className={`hdr-live ${working ? 'on' : ''}`}><i aria-hidden="true" />{working ? tr('{n} working', { n: working }) : tr('All quiet')}</span>
        <button type="button" className="hdr-out" onClick={signOut}>{tr('Sign out')}</button>
      </span>
    </header>
  );
}
