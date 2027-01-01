// A change to the schedule that a worker proposes in a conversation: what the row was, what it becomes, and the button
// that saves it. The worker cannot save it himself. Everything that would be saved is written out, in full.
import { useState } from 'react';
import { useOffice } from './store.js';
import { useManage, hq } from './manage.js';
import { useBoard } from './work.js';
import { proposalOf } from './schedule-rules.js';
import { tr, dirOf } from './text.js';

const TITLE = { add: tr('A new scheduled task'), change: tr('A change to a scheduled task'), 'switch-on': tr('Switch a scheduled task on'), 'switch-off': tr('Switch a scheduled task off'), remove: tr('Remove a scheduled task') };
const YES = { add: tr('Confirm and add'), change: tr('Confirm the change'), 'switch-on': tr('Confirm: switch on'), 'switch-off': tr('Confirm: switch off'), remove: tr('Confirm: remove') };
const PART = { who: tr('Who'), days: tr('Days'), time: tr('Time'), on: tr('Runs'), text: tr('What to do') };

function Proposal({ t, p, reload }) {
  const agents = useOffice((s) => s.agents);
  const zone = useManage((s) => s.config?.schedule?.zone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { kind, parts } = proposalOf(p, (id) => agents[id]?.name ?? id);
  const act = async (what) => {
    setBusy(true); setError('');
    try { await hq(`tasks/${t.id}/${what}`, { proposal: p.id }); } catch (e) { setError(e.message); }
    setBusy(false); reload(); useManage.getState().load(); if (useBoard.getState().on) useBoard.getState().load();
  };
  return (
    <section className={`prop ${kind}`} aria-label={TITLE[kind]}>
      <h4>{TITLE[kind]}</h4>
      <dl>
        {parts.map((x) => (
          <div key={x.key} className={`${x.key} ${x.changed ? 'changed' : ''}`}>
            <dt>{PART[x.key]}{x.key === 'time' && zone?.name ? ` (${zone.name})` : ''}</dt>
            {x.changed && <dd className="prop-was" dir={x.key === 'text' ? dirOf(x.was) : 'auto'}><span className="prop-l" dir="ltr">{tr('Was')}</span>{x.was}</dd>}
            <dd dir={x.key === 'text' ? dirOf(x.becomes ?? x.was) : 'auto'}>{x.changed && <span className="prop-l" dir="ltr">{tr('Becomes')}</span>}{x.becomes ?? x.was}</dd>
          </div>
        ))}
      </dl>
      {p.stale ? <p className="task-error">{tr('This scheduled task was changed since. Ask for the change again.')}</p>
        : p.becomes?.on && <p className="card-hint">{tr('It will start by itself at these times, with nobody watching. Read what it says before you confirm.')}</p>}
      <div className="card-row wrap">
        {!p.stale && <button type="button" className={`card-btn ${kind === 'remove' ? 'bad' : 'approve'}`} disabled={busy} onClick={() => act('confirm')}>{busy ? tr('Saving…') : YES[kind]}</button>}
        <button type="button" className="card-btn" disabled={busy} onClick={() => act('dismiss')}>{tr('No')}</button>
      </div>
      {error && <p className="task-error" role="alert">{error}</p>}
    </section>
  );
}

export default function Proposals({ t, reload }) {
  return t.proposals?.length ? t.proposals.map((p) => <Proposal key={p.id} t={t} p={p} reload={reload} />) : null;
}
