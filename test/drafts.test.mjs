import test from 'node:test';
import assert from 'node:assert/strict';
import { draftOf, keepDraft } from '../app/src/drafts.js';

test('what was being written is kept for each topic, until it is sent', () => {
  let kept = null; const store = { getItem: () => kept, setItem: (_, v) => { kept = v; } };
  assert.equal(draftOf('a', store), '');
  keepDraft('a', 'one', store); keepDraft('new games', 'two', store); keepDraft('a', 'one more', store);
  assert.deepEqual([draftOf('a', store), draftOf('new games', store)], ['one more', 'two']);
  keepDraft('a', '', store); assert.equal(draftOf('a', store), ''); assert.equal(draftOf('new games', store), 'two');
  for (let i = 0; i < 40; i++) keepDraft(`t${i}`, 'x', store);
  assert.equal(JSON.parse(kept).length, 30); assert.equal(draftOf('t39', store), 'x');
  kept = 'not json'; assert.equal(draftOf('a', store), ''); assert.equal(draftOf('a', null), ''); keepDraft('a', 'x', null);
});
