import test from 'node:test';
import assert from 'node:assert/strict';
import { departments, signsFor } from '../app/src/depts.js';

test('departments, and where their signs stand', () => {
  const team = [{ id: 'a', dept: 'Product' }, { id: 'b', dept: ' Product ' }, { id: 'c', dept: 'Ops' }, { id: 'd' }];
  assert.deepEqual(departments(team), [{ name: 'Product', ids: ['a', 'b'] }, { name: 'Ops', ids: ['c'] }]);
  const place = (id, x, y, room = 'studio') => ({ id, at: [x, y], room, seat: null });
  const layout = { desks: { manager: { place: 'm' }, a: { place: '1' }, b: { place: '2' }, c: { place: '3' }, d: { place: '3' } }, places: { m: place('m', 10, 10, 'private'), 1: place('1', 100, 100), 2: place('2', 160, 70), 3: place('3', 160, 75) } };
  const { plates, signs, marks } = signsFor(layout, team);
  assert.deepEqual(plates.map((p) => p.id), ['a', 'b', 'c']); // d shares a desk with c
  assert.deepEqual(marks.map((m) => [m.id, m.x]), [['manager', 10], ['a', 100], ['b', 160], ['c', 160], ['d', 184]]); // everyone has a place for a mark, also at a shared desk
  assert.deepEqual(signs.map((s) => [s.name, s.ids.length]), [['Management', 1], ['Product', 2], ['Ops', 1]]);
  assert.ok(Math.abs(signs[1].y - signs[2].y) >= 28); // two signs at one spot do not cover each other
});
