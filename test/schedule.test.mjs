import test from 'node:test';
import assert from 'node:assert/strict';
import { daysLine, nextLine, lastLine, DAYS, onOf, groupRows, proposalOf } from '../app/src/schedule-rules.js';

test('days in the order of the week', () => {
  assert.equal(daysLine(['fri', 'mon']), 'Mon, Fri'); assert.equal(daysLine(DAYS), 'Every day');
});
test('the next run is written on the clock of the schedule\'s place, on both sides of a clock change', () => {
  const at = (s, id) => nextLine(Date.parse(s), { id });
  assert.equal(at('2027-03-08T14:00:00Z', 'America/New_York'), 'Mon, Mar 8, 09:00'); assert.equal(at('2027-03-15T13:00:00Z', 'America/New_York'), 'Mon, Mar 15, 09:00');
  assert.equal(at('2027-03-08T23:30:00Z', 'Asia/Tokyo'), 'Tue, Mar 9, 08:30'); assert.equal(at('2027-03-08T00:05:00Z', 'UTC'), 'Mon, Mar 8, 00:05');
  assert.equal(lastLine('2027-03-08'), 'Mon, Mar 8');
});
test('the number in the bar says that there are some, also when all are off', () => {
  const on = { on: true }, off = { on: false };
  assert.deepEqual([[], [on, on], [off], [on, off, off]].map((r) => onOf(r).short), ['0', '2', '0/1', '1/3']); assert.equal(onOf([on, off, off]).long, '1 on, 2 off');
});
test('rows by who does them: the team\'s order, the next run first, what is off last', () => {
  const r = (id, agent, on, next = null) => ({ id, agent, on, next });
  const g = groupRows([r('a', 'gone', true, 1), r('b', 'qa', false), r('c', 'qa', true, 9), r('d', 'qa', true, 5), r('e', 'docs', false)], ['docs', 'qa']);
  assert.deepEqual(g.map((x) => [x.agent, x.on, x.rows.map((y) => y.id).join('')]), [['docs', 0, 'e'], ['qa', 2, 'dcb'], ['gone', 1, 'a']]);
});
test('a proposal: what it is, and which parts change', () => {
  const was = { id: 'x', agent: 'qa', text: 'look', days: ['sun'], time: '09:00', on: false };
  const of = (what, a, b) => { const p = proposalOf({ what, was: a, becomes: b }, (id) => id.toUpperCase()); return [p.kind, p.parts.filter((x) => x.changed).map((x) => x.key).join()]; };
  assert.deepEqual(of('change', was, { ...was, on: true }), ['switch-on', 'on']); assert.deepEqual(of('change', { ...was, on: true }, was), ['switch-off', 'on']);
  assert.deepEqual(of('change', was, { ...was, on: true, days: ['mon'], text: 'look again' }), ['change', 'days,on,text']);
  assert.deepEqual(of('add', null, was), ['add', '']); assert.deepEqual(of('remove', was, null), ['remove', '']);
  const text = proposalOf({ what: 'remove', was, becomes: null }, () => 'Q').parts; assert.deepEqual(text.map((x) => x.was), ['Q', 'Sun', '09:00', 'Off', 'look']);
});
