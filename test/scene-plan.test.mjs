import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSceneLayout, firstZoom } from '../app/src/scene/plan.js';

// A small office: a lounge, a door, and one aisle with three desks.
const scene = () => ({
  kit: {
    width: 800, height: 600,
    layers: { list: [{ id: 'row', x: 0, y: 0 }, { id: 'seat_1', requires: 'row' }, { id: 'seat_2', requires: 'row' }] },
    actors: { size: 100, sheets: { ann: 'a.webp', bob: 'b.webp', cat: 'c.webp' } },
    seats: { seat_1: { at: [500, 200], size: 70, layer: 'seat_1' }, seat_2: { at: [560, 170], size: 70, layer: 'seat_2' } },
    zones: [],
  },
  cast: { manager: { actor: 'cat', name: 'Kim' } },
  assign: { games: 'd2' },
  entrance: 'door',
  places: {
    manager: { boss: { node: 'boss', seat: { at: [100, 90], size: 90, front: true } } },
    desks: { d1: { node: 'd1', seat: 'seat_1', visit: [505, 235] }, d2: { node: 'd2', seat: 'seat_2' } },
    spare: { hot: { node: 'hot', desk: true } },
    lounge: { l1: { node: 'sofa' }, l2: { node: 'lamp', flip: true } },
  },
  nav: {
    nodes: { door: [50, 500, 110], sofa: [200, 450, 108], lamp: [260, 430, 106], gate: [400, 300, 90], d1: [510, 230, 80], d2: [570, 200, 78], boss: [120, 120, 90], hot: [300, 500, 108] },
    edges: [['door', 'sofa'], ['sofa', 'lamp'], ['lamp', 'gate'], ['gate', 'd1'], ['d1', 'd2'], ['sofa', 'hot']],
  },
});
const team = (...ids) => ids.map((id) => ({ id }));

test('every role gets a desk: the ones the project placed, then the free ones, then the spare ones', () => {
  const L = buildSceneLayout(scene(), team('server', 'games', 'support', 'fraud'));
  assert.equal(L.desks.manager.place, 'boss');
  assert.equal(L.desks.games.place, 'd2'); // placed by the project
  assert.equal(L.desks.server.place, 'd1'); // the first free desk
  assert.equal(L.desks.support.place, 'hot'); // the desks ran out
  assert.equal(L.desks.fraud.place, 'hot'); // and the spare one is shared
  assert.deepEqual(L.desks.server.seat, [510, 230, 80]);
  assert.deepEqual(L.desks.server.visit, [505, 235]);
  assert.equal(L.picture, true);
});

test('a path follows the routes and ends at the place, with the size a person has at each point', () => {
  const L = buildSceneLayout(scene(), team('server', 'games'));
  assert.deepEqual(L.findPath([200, 450], L.desks.games.seat), [[260, 430, 106], [400, 300, 90], [510, 230, 80], [570, 200, 78]]);
  // from somewhere between two points: on to the next one, not back
  assert.deepEqual(L.findPath([340, 360], L.desks.server.seat), [[400, 300, 90], [510, 230, 80]]);
  // to a point that is not on the routes: to the nearest one, then straight there
  assert.deepEqual(L.findPath([510, 230], [505, 235]), [[505, 235, 80]]);
  // two places the routes do not join: straight there
  assert.deepEqual(L.findPath([200, 450], [120, 120]), [[120, 120, 90]]);
});

test('a desk is a place only for the one it was given to', () => {
  const L = buildSceneLayout(scene(), team('server', 'games'));
  assert.equal(L.placeAt([510, 230], 'server').seat.size, 70);
  assert.equal(L.placeAt([510, 230], 'games'), null);
  assert.equal(L.placeAt([260, 430], 'games').flip, true); // the lounge is anyone's
  assert.equal(L.placeAt([261.5, 430], 'games'), null);
  assert.equal(L.sizeAt([205, 455]), 108);
});

test('who is drawn as whom: the cast first, then the looks left over, in turn', () => {
  const L = buildSceneLayout(scene(), team('server', 'games', 'support'));
  assert.deepEqual(L.looks, { manager: 'cat', server: 'ann', games: 'bob', support: 'ann' });
});

test('a seat at furniture the arrangement took away is not used', () => {
  const s = scene();
  s.arrangement = { disabled: ['row'], items: [] };
  const L = buildSceneLayout(s, team('server', 'games'));
  assert.equal(L.desks.server.place, 'hot');
  assert.equal(L.places.d1, undefined);
});

test('a mistake in the description is named', () => {
  const s = scene();
  s.places.lounge.l3 = { node: 'nowhere' };
  assert.throws(() => buildSceneLayout(s, team('server')), /"l3".*nowhere/);
  const t = scene();
  t.nav.edges.push(['sofa', 'moon']);
  assert.throws(() => buildSceneLayout(t, team('server')), /moon/);
});

test('new people come in through the entrance, and wait in the lounge', () => {
  const L = buildSceneLayout(scene(), team('server'));
  assert.deepEqual(L.spawn(0), [50, 500, 110]);
  assert.deepEqual(L.lounge.spots, [[200, 450, 108], [260, 430, 106]]);
  assert.deepEqual(L.lounge.couchSeats, L.lounge.spots); // no couch of its own: the lounge
  assert.deepEqual(L.meeting.seats, L.lounge.spots);
});

test('the first look: whole on a wide stage, as tall as the stage on a phone, also when the stage grows', () => {
  const tall = (w, h) => firstZoom(w, h, 1600, 900, 9) * Math.min(w / 1600, h / 900) * 900; // the picture's height on the screen
  assert.equal(firstZoom(1200, 700, 1600, 900, 9), 1);
  assert.ok(Math.abs(tall(375, 400) - 400) < 1e-6);
  assert.ok(Math.abs(tall(375, 600) - 600) < 1e-6); // the log was minimized
  assert.equal(firstZoom(375, 600, 1600, 900, 2), 2); // not closer than the closest zoom
  assert.equal(firstZoom(0, 0, 1600, 900, 9), 1);
});
