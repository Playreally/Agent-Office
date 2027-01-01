// On a person's card: what they do by themselves, and a way to add to it. A click opens the schedule at that row.
import { useEffect } from 'react';
import { useManage } from './manage.js';
import { groupRows, daysLine, nextLine } from './schedule-rules.js';
import { tr, dirOf } from './text.js';

const FEW = 4;
export default function ScheduleOf({ agent, schedule, open }) {
  useEffect(() => { useManage.getState().load(); }, [agent]); // the next run may have passed since the page was opened
  const { rows = [], on = 0 } = groupRows(schedule.rows.filter((r) => r.agent === agent), [agent])[0] ?? {};
  return (
    <>
      <h3>{tr('Scheduled tasks')}{rows.length > 0 && ` · ${tr('{on} on, {off} off', { on, off: rows.length - on })}`}</h3>
      {rows.length > 0 && (
        <ul className="sch sch-mini">
          {rows.slice(0, FEW).map((r) => (
            <li key={r.id} className={r.on ? 'on' : 'off'}>
              <button type="button" className="sch-text" onClick={() => open(r.id)}>
                <b dir={dirOf(r.text)}>{r.text}</b>
                <span className="sch-when"><i className={`sch-st ${r.on ? 'on' : ''}`}>{r.on ? tr('On') : tr('Off')}</i>{daysLine(r.days)} · {r.time}{r.on && r.next ? ` · ${tr('Next: {when}', { when: nextLine(r.next, schedule.zone) })}` : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="card-row wrap">
        <button type="button" className="card-btn" onClick={() => open('new')}>{tr('Add a scheduled task')}</button>
        {rows.length > FEW && <button type="button" className="linkish" onClick={() => open(null)}>{tr('Show all {n}', { n: rows.length })}</button>}
      </div>
    </>
  );
}
