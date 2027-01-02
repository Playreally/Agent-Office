// The rules of the running log, apart from the page so that they can be tested.
export const MOST = 300;

// Whether the log is minimized on this device. `store` is the browser's localStorage, which a private window may refuse.
const LOG_LS = 'agent-office-log-min';
export const wasMin = (store) => { try { return store().getItem(LOG_LS) === '1'; } catch { return false; } };
export const keepMin = (store, min) => { try { store().setItem(LOG_LS, min ? '1' : '0'); } catch { /* not remembered */ } };
// The office's grid: `log-min` a bar under the office, `log-open` the log beside it; the chat, while open, has its own place.
export const logPlace = (min, chatOpen) => (chatOpen ? '' : min ? 'log-min' : 'log-open');

// What the page has and what the server sent, newest first. `all`: the server sent everything it keeps.
export function joined(have, { all, items }) {
  const known = new Set(all ? [] : have.map((x) => x.n));
  return [...(all ? [] : have), ...items.filter((x) => !known.has(x.n))].sort((a, b) => b.n - a.n).slice(0, MOST);
}

// The date and the time of a line, where the office is (`zone`) and not where the reader is.
export function stamp(at, zone, locale = 'en-US') {
  const say = (o) => { try { return new Date(at).toLocaleString(locale, { ...o, timeZone: zone }); } catch { return new Date(at).toLocaleString(locale, o); } };
  return { date: say({ month: 'short', day: 'numeric' }), time: say({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) };
}
