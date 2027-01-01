import test from 'node:test';
import assert from 'node:assert/strict';
import { placeOf, percent, numbers, span, unreadOf, arrivals, titleOf, lastAnswer } from '../app/src/work-rules.js';

const pr = (o) => ({ number: 1, state: 'open', ...o });
test('where a task stands', () => {
  const at = (o) => placeOf({ state: 'done', ...o });
  assert.equal(at({ state: 'queued' }), 'running'); assert.equal(at({}), 'done'); assert.equal(at({ state: 'failed' }), 'waiting'); assert.equal(at({ state: 'stopped' }), 'done');
  assert.equal(at({ pr: pr() }), 'waiting'); assert.equal(at({ pr: pr({ approved: true }) }), 'running'); assert.equal(at({ pr: pr({ state: 'merged' }) }), 'done');
  assert.equal(at({ pr: pr({ approved: true }), more: [pr()] }), 'waiting'); // the other one still waits
  assert.equal(at({ mails: [{}] }), 'waiting'); assert.equal(at({ mails: [] }), 'done'); assert.equal(at({ mails: [{}], handled: true }), 'done'); assert.equal(at({ state: 'running', mails: [{}] }), 'running');
  assert.equal(at({ proposals: [{}] }), 'waiting'); assert.equal(at({ proposals: [] }), 'done'); assert.equal(at({ proposals: [{}], handled: true }), 'done'); assert.equal(at({ state: 'running', proposals: [{}] }), 'running');
  assert.equal(at({ pr: pr(), handled: true }), 'done'); assert.equal(at({ state: 'running', pr: pr() }), 'running');
});
test('the numbers: today, seven days, and no made-up progress', () => {
  const now = new Date(2027, 0, 10, 15).getTime(); const h = 3_600_000;
  const t = (ago, o) => ({ state: 'done', answered: now - ago, updated: now - ago, took: 600_000, cost: 1, ...o });
  const n = numbers([t(h), t(2 * h, { took: 1_200_000, pr: pr({ state: 'merged' }) }), t(24 * h), t(24 * 30 * h), t(h, { state: 'running', answered: null, took: null })], now);
  assert.deepEqual([n.today, n.merged, n.running.length, n.done.length, n.cost], [2, 1, 1, 4, 3]);
  assert.deepEqual(n.perDay, [0, 0, 0, 0, 0, 1, 2]); assert.equal(Math.round(n.took), 800_000); assert.equal(n.tookPerDay[0], null);
  assert.equal(percent({ steps: null }), null); assert.equal(percent({ steps: { total: 3, done: 1 } }), 33);
  assert.deepEqual([45_000, 14 * 60_000, 125 * 60_000, 3 * 24 * h, null].map(span), ['45s', '14m', '2h 5m', '3d', '–']);
});
test('unread answers: the count, the title, and a sound only for what is new', () => {
  const t = (id, answered, unread = true) => ({ id, answered, unread, state: 'done' });
  assert.deepEqual(unreadOf([t('a', 1), t('b', 2, false), { id: 'c', state: 'done' }]).map((x) => x.id), ['a']); // c: a server without this
  assert.deepEqual([titleOf('Office', 2), titleOf('Office', 0)], ['(2) Office', 'Office']);
  let r = arrivals(null, [t('a', 1)]); assert.deepEqual(r.fresh, []); // there when the page opened
  r = arrivals(r.known, [t('a', 1), t('b', 2)]); assert.deepEqual(r.fresh, ['b@2']);
  r = arrivals(r.known, [t('a', 1, false), t('b', 2)]); assert.deepEqual(r.fresh, []);
  r = arrivals(r.known, [t('a', 5), t('b', 2)]); assert.deepEqual(r.fresh, ['a@5']); // a follow-up was answered
  r = arrivals(arrivals(null, []).known, [t('a', 1)]); assert.deepEqual(r.fresh, ['a@1']);
});
test('what is shown of a conversation: the last question, its answer, and what came after', () => {
  const x = (who, at) => ({ who, at });
  assert.deepEqual(lastAnswer([x('you', 1), x('agent', 2), x('you', 3), x('agent', 4), x('hq', 5)]), { at: 4, from: 2 });
  assert.deepEqual(lastAnswer([x('you', 1), x('agent', 2)]), { at: 2, from: 0 }); assert.deepEqual(lastAnswer([]), { at: undefined, from: 0 });
});
