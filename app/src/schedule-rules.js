// How the schedule's days and times are written, apart from the page so that they can be tested.
import { LOCALE } from './text.js';

export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const dayName = (d) => d.charAt(0).toUpperCase() + d.slice(1);
export const daysLine = (days) => (days.length === 7 ? 'Every day' : DAYS.filter((d) => days.includes(d)).map(dayName).join(', '));
// The moment of the next run, on the clock of the schedule's own place and not of this browser.
export const nextLine = (at, zone) => new Date(at).toLocaleString(LOCALE, { timeZone: zone?.id, weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const lastLine = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString(LOCALE, { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
