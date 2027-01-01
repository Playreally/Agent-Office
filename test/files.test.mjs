import test from 'node:test';
import assert from 'node:assert/strict';
import { pick, sizeOf, isPicture } from '../app/src/files-rules.js';

test('what can be added to a message', () => {
  const f = (name, size) => ({ name, size }); const limits = { most: 2 * 1024 * 1024, atOnce: 3 };
  assert.deepEqual(pick([f('a', 1), f('b', limits.most)], 0, limits), { take: [f('a', 1), f('b', limits.most)], refused: '' });
  const r = pick([f('big', limits.most + 1), f('none', 0), f('a', 1), f('b', 1)], 2, limits);
  assert.deepEqual(r.take, [f('a', 1)]);
  assert.equal(r.refused, 'big: a file can be up to 2 MB. none: the file is empty. Up to 3 files in one message.');
  assert.deepEqual(pick([f('a', 1)], 5, limits).take, []);
  assert.deepEqual([10, 2048, 1.5 * 1024 * 1024].map(sizeOf), ['10 B', '2 KB', '1.5 MB']);
  assert.ok(isPicture('image/png') && !isPicture('image/svg+xml') && !isPicture(undefined));
});
