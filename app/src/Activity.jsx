// The running log beside the office: every action of the team as it happens, newest first; when nothing happens, the
// latest ones. Shown where the server keeps the settings, in the place the chat with the manager opens over.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { useOffice } from './store.js';
import { ask } from './ask.js';
import { joined, stamp } from './activity-rules.js';
import Icon from './Icon.jsx';
import { tr, dirOf, LOCALE } from './text.js';

const EVERY = 2500;
let timer = 0; let seq = 0; let last = 0;
const useActivity = create((set, get) => ({
  on: null, // null: not known yet · true · false: this server keeps no log
  items: [], zone: undefined, error: '',
  // A hidden page does not ask; it catches up when it is looked at again.
  async load() {
    clearTimeout(timer);
    const my = ++seq;
    try {
      const r = await ask(`/hq/activity?after=${last}`);
      if (my !== seq) return;
      last = r.last;
      if (r.all || r.items.length || get().error || !get().on) set({ on: true, zone: r.zone, items: joined(get().items, r), error: '' });
    } catch (e) {
      if (my !== seq) return;
      if (e.none && !get().on) { set({ on: false }); return; }
      set({ error: e.message });
    }
    if (!document.hidden) timer = setTimeout(get().load, get().error ? EVERY * 4 : EVERY);
  },
  stop() { seq++; clearTimeout(timer); },
}));

function Who({ id }) {
  const a = useOffice((s) => s.agents[id]);
  const openProfile = useOffice((s) => s.openProfile);
  if (!a) return <b dir="auto">{id === 'hq' ? 'HQ' : id}</b>;
  return <button type="button" className="act-who" style={{ color: a.color }} dir="auto" onClick={() => openProfile(id)}>{a.name}</button>;
}

function Row({ x, zone }) {
  const to = useOffice((s) => (x.to ? s.agents[x.to]?.name ?? x.to : ''));
  const at = stamp(x.at, zone, LOCALE);
  return (
    <li className={`act ${x.kind}`}>
      <time dateTime={new Date(x.at).toISOString()}><span>{at.date}</span> {at.time}</time>
      <i className="act-dot" aria-hidden="true" />
      <div><Who id={x.agent} /> <span>{x.text}{to && <> <bdi>{to}</bdi></>}</span>{x.about && <small dir={dirOf(x.about)}>{x.about}</small>}</div>
    </li>
  );
}

// The newest line, in the bar of the minimized log.
function Latest({ x, feed }) {
  const who = useOffice((s) => s.agents[x?.agent]?.name ?? (x?.agent === 'hq' ? 'HQ' : x?.agent));
  const to = useOffice((s) => (x?.to ? s.agents[x.to]?.name ?? x.to : ''));
  if (x) return <><bdi>{who}</bdi> {x.text}{to && <> <bdi>{to}</bdi></>}</>;
  return feed ? <><bdi>{feed.who}</bdi> {feed.text}</> : tr('Nothing yet');
}

export default function Activity() {
  const { on, items, zone, error, load, stop } = useActivity();
  const agents = useOffice((s) => s.agents);
  const feed = useOffice((s) => s.feed);
  const open = useOffice((s) => s.chatOpen);
  const news = useOffice((s) => s.chatNews);
  const busy = useOffice((s) => s.chatBusy);
  const openProfile = useOffice((s) => s.openProfile);
  const min = useOffice((s) => s.logMin);
  const toggle = useOffice((s) => s.toggleLog);
  const [shown, setShown] = useState(60);
  useEffect(() => {
    const look = () => { if (!document.hidden) load(); };
    load(); document.addEventListener('visibilitychange', look);
    return () => { document.removeEventListener('visibilitychange', look); stop(); };
  }, [load, stop]);
  const boss = agents.manager;
  const name = boss?.name ?? tr('The manager');
  const working = Object.values(agents).filter((a) => a.state === 'working').length;
  return (
    <aside className="panel activity" hidden={open} aria-label={tr('Activity')}>
      <header className="chat-head">
        {/* one button in both states, so that it stays under the finger and keeps the focus */}
        <h1 className="act-h"><button type="button" className="act-toggle" aria-expanded={!min} aria-controls="act-list" aria-label={tr('Activity log')} title={min ? tr('Open the activity log') : tr('Minimize the activity log')} onClick={toggle}>
          <span className="act-fold"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={min ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} /></svg>{min ? tr('Open') : tr('Hide')}</span>
          <span className="act-title"><b>{tr('Activity')}</b><em className={min && error ? 'bad' : ''}>{min ? error || (on === null && tr('Loading…')) || <Latest x={on ? items[0] : null} feed={on === false ? feed[0] : null} /> : working ? tr('{n} working', { n: working }) : tr('All quiet. The latest actions:')}</em></span>
        </button></h1>
        <button type="button" className={`act-chat ${news ? 'news' : ''}`} aria-haspopup="dialog" aria-label={news ? tr('Chat with {name}: something new', { name }) : tr('Chat with {name}', { name })} onClick={() => openProfile('manager')}>
          <span className="dept-face" style={{ background: boss?.color }}><Icon kind="manager" size={16} />{news && <i className="news-dot" />}</span>
          <span><b dir="auto">{name}</b><em>{news ? tr('New answer') : busy ? tr('Working…') : tr('Open the chat')}</em></span>
        </button>
      </header>
      {error && !min && <p className="task-error" role="alert">{error}</p>}
      <div className="act-list" id="act-list" hidden={min}>
        {on === null && !error && <p className="card-empty">{tr('Loading…')}</p>}
        {on === true && (items.length ? <ol>{items.slice(0, shown).map((x) => <Row key={x.n} x={x} zone={zone} />)}</ol> : <p className="card-empty">{tr('Nothing yet. What the team does shows here.')}</p>)}
        {on === true && items.length > shown && <button type="button" className="linkish more" onClick={() => setShown(shown + 120)}>{tr('Show earlier')}</button>}
        {/* a server without the log: what this page has seen since it was opened */}
        {on === false && (feed.length ? <ol>{feed.map((l, i) => <li key={l.key ?? i} className="act step"><time>{l.time}</time><i className="act-dot" aria-hidden="true" /><div><b style={{ color: l.color }}>{l.who}</b> <span dir="auto">{l.text}</span></div></li>)}</ol> : <p className="card-empty">{tr('Nothing yet. What the team does shows here.')}</p>)}
      </div>
    </aside>
  );
}
