import test from 'node:test';
import assert from 'node:assert/strict';
import { daysLine, nextLine, lastLine, DAYS } from '../app/src/schedule-rules.js';

test('days in the order of the week', () => {
  assert.equal(daysLine(['fri', 'mon']), 'Mon, Fri'); assert.equal(daysLine(DAYS), 'Every day');
});
test('the next run is written on the clock of the schedule\'s place, on both sides of a clock change', () => {
  const at = (s, id) => nextLine(Date.parse(s), { id });
  assert.equal(at('2027-03-08T14:00:00Z', 'America/New_York'), 'Mon, Mar 8, 09:00'); assert.equal(at('2027-03-15T13:00:00Z', 'America/New_York'), 'Mon, Mar 15, 09:00');
  assert.equal(at('2027-03-08T23:30:00Z', 'Asia/Tokyo'), 'Tue, Mar 9, 08:30'); assert.equal(at('2027-03-08T00:05:00Z', 'UTC'), 'Mon, Mar 8, 00:05');
  assert.equal(lastLine('2027-03-08'), 'Mon, Mar 8');
});
