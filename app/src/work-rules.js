// The rules behind the numbers, apart from the page so that they can be tested.
export const LIVE = new Set(['queued', 'running']);
export const prsOf = (t) => [t.pr, ...(t.more ?? []), t.ask].filter(Boolean);
export const openPrs = (t) => (LIVE.has(t.state) ? [] : prsOf(t).filter((p) => p.state === 'open'));

// Where a task stands: 'running' also holds what was approved and is on its way through CI by itself.
export function placeOf(t) {
  if (LIVE.has(t.state)) return 'running';
  const open = openPrs(t);
  if (!t.handled && t.mails?.length) return 'waiting'; // a mail in your name, for you to send
  if (!t.handled && t.proposals?.length) return 'waiting'; // a change to the schedule, for you to confirm
  if (!t.handled && open.some((p) => !p.approved)) return 'waiting';
  if (open.some((p) => p.approved)) return 'running';
  if (!t.handled && (t.state === 'failed' || t.state === 'interrupted')) return 'waiting';
  return 'done';
}
// Answers nobody has dealt with yet. The server decides what is one; a server without this says nothing.
export const unreadOf = (tasks) => tasks.filter((t) => t.unread === true);
// What came since the last look, for the sound: nothing on the first look, and an answer once only.
export function arrivals(known, tasks) {
  const now = unreadOf(tasks).map((t) => `${t.id}@${t.answered}`);
  return { fresh: known ? now.filter((k) => !known.has(k)) : [], known: new Set([...(known ?? []), ...now]) };
}
export const titleOf = (base, n) => (n > 0 ? `(${n}) ${base}` : base);
// What to show of a conversation to read its last answer: the last question, the answer, and what came after it.
export function lastAnswer(turns) {
  const at = turns.findLastIndex((x) => x.who === 'agent');
  const from = turns.slice(0, Math.max(0, at)).findLastIndex((x) => x.who === 'you');
  return { at: turns[at]?.at, from: Math.max(0, from) };
}
// how far, in percent, by the worker's own list of steps; null when he keeps none
export const percent = (t) => (t.steps?.total ? Math.round((100 * t.steps.done) / t.steps.total) : null);
export const endOf = (t) => t.answered ?? t.updated;
export const dayStart = (now, back = 0) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - back); return d.getTime(); };

// The numbers of a list of tasks: now, today, and the last seven days (oldest first)
export function numbers(tasks, now = Date.now()) {
  const by = { running: [], waiting: [], done: [] };
  for (const t of tasks) by[placeOf(t)].push(t);
  const finished = tasks.filter((t) => t.state === 'done');
  const days = Array.from({ length: 7 }, (_, i) => [dayStart(now, 6 - i), dayStart(now, 5 - i)]);
  const within = ([a, b]) => finished.filter((t) => endOf(t) >= a && endOf(t) < b);
  const mean = (l) => { const x = l.map((t) => t.took).filter((n) => n > 0); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };
  const week = days.map(within);
  return {
    ...by,
    today: week[6].length, merged: tasks.filter((t) => t.updated >= days[6][0] && prsOf(t).some((p) => p.state === 'merged')).length,
    perDay: week.map((l) => l.length), took: mean(week.flat()), tookPerDay: week.map(mean),
    cost: tasks.filter((t) => t.updated >= days[6][0]).reduce((n, t) => n + (t.cost ?? 0), 0),
  };
}
// 45s, 14m, 2h 5m, 3d
export function span(ms) {
  if (ms === null || ms === undefined) return '–';
  const m = Math.round(ms / 60_000);
  return ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))}s` : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${Math.round(m / 1440)}d`;
}
