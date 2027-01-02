import test from 'node:test';
import assert from 'node:assert/strict';
import { joined, stamp, MOST, wasMin, keepMin, logPlace } from '../app/src/activity-rules.js';

const x = (n) => ({ n, at: n, agent: 'backend', kind: 'step', text: `${n}` });
test('the running log: newest first, each line once, and not without end', () => {
  const ns = (l) => l.map((i) => i.n);
  let l = joined([], { all: true, items: [x(1), x(2)] }); assert.deepEqual(ns(l), [2, 1]);
  l = joined(l, { all: false, items: [x(2), x(3)] }); assert.deepEqual(ns(l), [3, 2, 1]);
  assert.deepEqual(ns(joined(l, { all: false, items: [] })), [3, 2, 1]);
  assert.deepEqual(ns(joined(l, { all: true, items: [x(1)] })), [1]); // the server began anew
  assert.equal(joined([], { all: true, items: Array.from({ length: MOST + 50 }, (_, i) => x(i + 1)) })[0].n, MOST + 50);
  assert.equal(joined([], { all: true, items: Array.from({ length: MOST + 50 }, (_, i) => x(i + 1)) }).length, MOST);
});
test('the date and the time are those of the office, not of the reader', () => {
  const at = Date.UTC(2027, 0, 1, 22, 5);
  assert.deepEqual(stamp(at, 'Asia/Tokyo'), { date: 'Jan 2', time: '07:05' });
  assert.deepEqual(stamp(at, 'UTC'), { date: 'Jan 1', time: '22:05' });
  assert.match(stamp(at, 'No/Such').time, /^\d\d:\d\d$/); // a zone the browser does not know
  assert.equal(stamp(Date.UTC(2027, 0, 1, 0, 5), 'UTC').time, '00:05'); // not 24:05
});
test('the log stays minimized, or open, on this device', () => {
  const kept = new Map();
  const store = () => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) });
  assert.equal(wasMin(store), false); // open until he minimizes it
  keepMin(store, true); assert.equal(wasMin(store), true);
  keepMin(store, false); assert.equal(wasMin(store), false);
  const none = () => { throw new Error('a private window'); };
  keepMin(none, true); assert.equal(wasMin(none), false);
});
test('the chat has its own place, also while the log is minimized', () => {
  assert.equal(logPlace(false, false), 'log-open');
  assert.equal(logPlace(true, false), 'log-min');
  assert.equal(logPlace(true, true), ''); assert.equal(logPlace(false, true), '');
});
