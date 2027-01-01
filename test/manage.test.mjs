import test from 'node:test';
import assert from 'node:assert/strict';
import { count, money, modelName, spentLine } from '../app/src/spent.js';

test('what a task used is written short', () => {
  assert.deepEqual([0, 999, 1234, 15_300, 194_000, 3_510_000, 12_100_000].map(count), ['0', '999', '1.2k', '15.3k', '194k', '3.51M', '12.1M']);
  assert.deepEqual([0, 0.004, 0.93, 12.84, 250.4].map(money), ['$0', '<$0.01', '$0.93', '$12.84', '$250']);
  assert.deepEqual(['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'opus', 'fable', '', 'claude-fable-5-2[1m]'].map(modelName), ['Opus 5.6', 'Sonnet 5.6', 'Haiku 5.5', 'Opus', 'Fable', '', 'Fable 5.2']);
  // new text and text written to the cache are what was read; text taken from the cache is apart
  assert.equal(spentLine({ model: 'claude-sonnet-5-6', in: 1800, cacheWrite: 88_000, cacheRead: 1_200_000, out: 9600, cost: 0.93 }), 'Sonnet 5.6 · 89.8k in · 1.20M from cache · 9.6k out · ≈ $0.93');
  assert.equal(spentLine({ cost: 0 }), '0 in · 0 from cache · 0 out · ≈ $0');
});
