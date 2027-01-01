import test from 'node:test';
import assert from 'node:assert/strict';
import { crewFor, personName } from '../app/src/crew.js';

test('the roles of a team have different names', () => {
  const ids = ['manager', 'backend', 'frontend', 'games', 'economy', 'analytics', 'marketing', 'support', 'payments', 'devops'];
  const names = ids.map(personName);
  assert.equal(new Set(names).size, ids.length, names.join(', '));
  assert.deepEqual(ids.map(personName), names); // asked again, the same people
});

test('more roles than people: everyone still gets a name', () => {
  for (let i = 0; i < 30; i++) assert.ok(crewFor(`role-${i}`).name);
});
