// How this browser shows problems and sounds, and the services that are watched: in the side panel, or under System
// where the side is the chat.
import { useState } from 'react';
import { useOffice } from './store.js';
import { SEV, LEVELS, rank, visibleSev } from './severity.js';
import { tr, SERVICE_LABEL } from './text.js';

const KIND_ICON = { docker: '🐳', terminal: '⌨', file: '📄' };

// Active problems by level: the agents' grouped issues plus the failing services
export function useCounts() {
  const issues = useOffice((s) => s.issues);
  const services = useOffice((s) => s.services);
  const c = { minor: 0, moderate: 0, major: 0, critical: 0 };
  for (const is of Object.values(issues)) if (c[is.severity] !== undefined) c[is.severity]++;
  for (const sv of Object.values(services)) if (c[sv.severity] !== undefined) c[sv.severity]++;
  return c;
}

const PANIC_OPTS = [['minor', tr('Minor')], ['moderate', tr('Moderate')], ['major', tr('Major')], ['critical', tr('Critical')]];
const SOUND_OPTS = [['off', tr('Off')], ['major', tr('Major')], ['critical', tr('Critical')]];
const COLOR_OPTS = [['status', tr('By status')], ['red', tr('Red only')]];
const FEED_OPTS = [['info', tr('All')], ['minor', tr('Minor+')], ['moderate', tr('Moderate+')], ['major', tr('Major+')]];

function Choice({ id, label, hint, value, options, onChange }) {
  return (
    <div className="choice" role="group" aria-labelledby={`${id}-l`}>
      <span id={`${id}-l`} className="choice-label">{label}{hint && <em>{hint}</em>}</span>
      <div className="seg seg-sm" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
        {options.map(([v, l]) => (
          <button key={v} type="button" className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>
        ))}
      </div>
    </div>
  );
}

export function ErrorSettings() {
  const { settings, setSetting, resetSettings, serverSeverity } = useOffice();
  const [open, setOpen] = useState(() => { try { return localStorage.getItem('agent-office-errors-open') === '1'; } catch { return false; } });
  const toggle = () => { setOpen(!open); try { localStorage.setItem('agent-office-errors-open', open ? '0' : '1'); } catch {} };
  const fromProject = Object.keys(serverSeverity || {}).length > 0;
  return (
    <div className={`errs ${open ? 'open' : ''}`}>
      <button type="button" className="errs-head" onClick={toggle} aria-expanded={open}>
        <b>{tr('Errors')}</b>
        <span className="legend" aria-label={tr('Color key')}>
          {['minor', 'moderate', 'major', 'critical'].map((k) => <i key={k} className={`sev-${k}`} title={SEV[k].label} />)}
        </span>
        <span className="errs-sum">{tr('panic at: {x}', { x: SEV[settings.panicAt].label.toLowerCase() })}</span>
        <span className="chev">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="errs-body">
          <Choice id="panicAt" label={tr('Panic threshold')} hint={tr('red light, siren, lounge')} value={settings.panicAt} options={PANIC_OPTS} onChange={(v) => setSetting('panicAt', v)} />
          <Choice id="colorMode" label={tr('Color mode')} value={settings.colorMode} options={COLOR_OPTS} onChange={(v) => setSetting('colorMode', v)} />
          <Choice id="sound" label={tr('Sound')} hint={tr('alarm from this level')} value={settings.sound} options={SOUND_OPTS} onChange={(v) => setSetting('sound', v)} />
          <Choice id="feedMin" label={tr('Event feed')} hint={tr('hide below')} value={settings.feedMin} options={FEED_OPTS} onChange={(v) => setSetting('feedMin', v)} />
          <ul className="legend-list">
            {LEVELS.map((k) => (
              <li key={k}><i className={`sev-${k}`} /><b>{SEV[k].label}</b><span>{LEGEND[k]}</span></li>
            ))}
          </ul>
          <div className="errs-foot">
            <span>{fromProject ? tr('Defaults: .agent-office.json') : tr('Saved in this browser')}</span>
            <button type="button" className="link" onClick={resetSettings}>{tr('Reset to defaults')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

const LEGEND = {
  info: tr('plain log, 2xx/3xx/404'),
  minor: tr('warning, retry, timeout, 4xx'),
  moderate: tr('ERROR line, failed tool, 5xx'),
  major: 'Traceback, …Error:, unhealthy, exit ≠ 0',
  critical: tr('FATAL, PANIC, OOM, DB auth, container crashed'),
};

export function Services() {
  const services = useOffice((s) => s.services);
  const agents = useOffice((s) => s.agents);
  const settings = useOffice((s) => s.settings);
  const list = Object.values(services).filter((s) => s.state !== 'removed').sort((a, b) => (rank(b.severity) - rank(a.severity)) || a.name.localeCompare(b.name));
  if (!list.length) return null;
  return (
    <div className="services">
      <h2>{tr('Services')}</h2>
      <ul>
        {list.map((sv) => (
          <li key={sv.id} className={`sv sv-${sv.state} ${visibleSev(sv.severity, settings) ? `sev-${visibleSev(sv.severity, settings)}` : ''}`} title={sv.detail}>
            <span className="sv-dot" />
            <span className="sv-icon">{KIND_ICON[sv.kind] ?? '•'}</span>
            <span className="sv-name">{sv.name}</span>
            <span className="sv-agent" style={{ color: agents[sv.agent]?.color }}>{agents[sv.agent]?.name ?? sv.agent}</span>
            <span className="sv-state">{SERVICE_LABEL(sv.state)}{sv.restarts > 1 ? ` ×${sv.restarts}` : ''}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

