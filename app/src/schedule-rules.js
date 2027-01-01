// How the schedule's days and times are written, apart from the page so that they can be tested.
import { LOCALE } from './text.js';

export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const dayName = (d) => d.charAt(0).toUpperCase() + d.slice(1);
export const daysLine = (days) => (days.length === 7 ? 'Every day' : DAYS.filter((d) => days.includes(d)).map(dayName).join(', '));
// The moment of the next run, on the clock of the schedule's own place and not of this browser.
export const nextLine = (at, zone) => new Date(at).toLocaleString(LOCALE, { timeZone: zone?.id, weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const lastLine = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString(LOCALE, { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });

// The number in the bar: how many are on, and of how many when some are off. So "0/3" is not "nothing is there".
export function onOf(rows) {
  const on = rows.filter((r) => r.on).length;
  return { short: on === rows.length ? String(on) : `${on}/${rows.length}`, long: `${on} on, ${rows.length - on} off` };
}
// The rows by who does them, in the order of the team; whoever is not on it any more comes last. Within one: what runs
// next comes first, what is off comes last.
export function groupRows(rows, order) {
  const place = (id) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  const at = (r) => (r.on ? r.next ?? Number.MAX_SAFE_INTEGER - 1 : Number.MAX_SAFE_INTEGER);
  return [...new Set(rows.map((r) => r.agent))].sort((a, b) => place(a) - place(b))
    .map((agent) => { const mine = rows.filter((r) => r.agent === agent).sort((a, b) => at(a) - at(b)); return { agent, rows: mine, on: mine.filter((r) => r.on).length }; });
}

// What a proposal is, in a word, and each part of the row as it was (null for a new one) and as it becomes (null for a
// removal). `changed` is what the eye should find; what stays the same is shown too, because all of it is confirmed.
export function proposalOf(p, nameOf = (id) => id) {
  const say = (r) => r && { who: nameOf(r.agent), days: daysLine(r.days), time: r.time, on: r.on ? 'On' : 'Off', text: r.text };
  const was = say(p.was); const becomes = say(p.becomes);
  const parts = ['who', 'days', 'time', 'on', 'text'].map((key) => ({ key, was: was?.[key] ?? null, becomes: becomes?.[key] ?? null, changed: !!was && !!becomes && was[key] !== becomes[key] }));
  const only = parts.filter((x) => x.changed).map((x) => x.key).join();
  const kind = p.what !== 'change' ? p.what : only === 'on' ? (p.becomes.on ? 'switch-on' : 'switch-off') : 'change';
  return { kind, parts };
}
