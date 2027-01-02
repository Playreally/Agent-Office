// A picture office: the project draws its own office (one picture, furniture layers, animated people) and says
// where people sit, stand and walk. This turns that description into the plan the rest of the office works with:
// the same fields as the drawn plan of layout.js (desks, lounge, meeting, a way to find a path), measured in the
// picture's pixels instead of floor cells. Nothing here touches the page, so it is tested with Node alone.

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const same = (a, b) => Math.abs(a[0] - b[0]) < 0.75 && Math.abs(a[1] - b[1]) < 0.75;

// The walking routes: named points on the floor and the straight lines between them.
function routes(nav) {
  const nodes = nav.nodes;
  const next = Object.fromEntries(Object.keys(nodes).map((id) => [id, []]));
  for (const [a, b] of nav.edges) {
    if (!nodes[a] || !nodes[b]) throw new Error(`The office's routes name a point that is not there: ${nodes[a] ? b : a}`);
    const d = dist(nodes[a], nodes[b]);
    next[a].push([b, d]);
    next[b].push([a, d]);
  }
  const nearest = (p) => {
    let best = null, bd = Infinity;
    for (const [id, n] of Object.entries(nodes)) { const d = dist(p, n); if (d < bd) { bd = d; best = id; } }
    return best;
  };
  // the shortest way from one point to another, as the ids of the points passed (Dijkstra; the graph is small)
  function between(a, b) {
    const cost = { [a]: 0 }, came = {}, open = new Set([a]), done = new Set();
    while (open.size) {
      let cur = null;
      for (const id of open) if (cur === null || cost[id] < cost[cur]) cur = id;
      if (cur === b) break;
      open.delete(cur); done.add(cur);
      for (const [n, d] of next[cur]) {
        if (done.has(n)) continue;
        const c = cost[cur] + d;
        if (c < (cost[n] ?? Infinity)) { cost[n] = c; came[n] = cur; open.add(n); }
      }
    }
    if (a !== b && came[b] === undefined) return null; // not joined: the caller walks straight there
    const ids = [b];
    while (ids[0] !== a) ids.unshift(came[ids[0]]);
    return ids;
  }
  return { nodes, nearest, between };
}

// Where someone sits or stands. "node" is the point they walk to; a "seat" is drawn there in place of standing.
function station(scene, id, def) {
  const at = scene.nav.nodes[def.node];
  if (!at) throw new Error(`The office's place "${id}" stands on a point that is not there: ${def.node}`);
  const seat = typeof def.seat === 'string' ? scene.kit.seats?.[def.seat] : def.seat;
  if (def.seat && !seat) throw new Error(`The office's place "${id}" names a seat the kit does not have: ${def.seat}`);
  return { id, node: def.node, at, flip: !!def.flip, seat: seat || null, desk: !!def.desk, room: def.room || '', visit: def.visit || null };
}

// The first look at a picture of W×H in a stage of w×h: the whole office (1). On an upright screen (a phone) that would
// be a thin strip, so it opens as tall as the stage, on the middle of the building, and is dragged from there.
export function firstZoom(w, h, W, H, most) {
  return w > 0 && h > 0 && w < h * 1.1 ? Math.max(1, Math.min(most, h / H / Math.min(w / W, h / H))) : 1;
}

export function buildSceneLayout(scene, team) {
  const R = routes(scene.nav);
  // A seat at furniture that the project's arrangement took away is not a place any more.
  const off = new Set(scene.arrangement?.disabled || []);
  const layer = (id) => scene.kit.layers?.list.find((l) => l.id === id);
  const gone = (seat) => !!seat?.layer && (off.has(seat.layer) || off.has(layer(seat.layer)?.requires));
  const places = {}; // every place by id
  for (const [group, list] of Object.entries(scene.places)) {
    for (const [id, def] of Object.entries(list)) {
      const p = station(scene, id, def);
      if (!gone(p.seat)) places[id] = { ...p, group };
    }
  }
  const inGroup = (g) => Object.values(places).filter((p) => p.group === g);

  // Desks: the manager's own, then each role its desk. A role the project placed keeps that desk; the others take
  // the free desks in order; when the desks run out, the spare ones are shared.
  const desks = {};
  const own = inGroup('desks');
  const spare = inGroup('spare');
  const taken = new Set();
  const give = (id, p) => { desks[id] = { seat: p.at, room: p.room, place: p.id, visit: p.visit || p.at }; taken.add(p.id); };
  const boss = inGroup('manager')[0];
  if (boss) give('manager', boss);
  const roles = team.filter((r) => r.id !== 'manager');
  for (const r of roles) { const p = places[scene.assign?.[r.id]]; if (p && !taken.has(p.id)) give(r.id, p); }
  let extra = 0;
  for (const r of roles) {
    if (desks[r.id]) continue;
    const free = own.find((p) => !taken.has(p.id)) ?? spare.find((p) => !taken.has(p.id)) ?? (spare.length ? spare[extra++ % spare.length] : own[extra++ % Math.max(1, own.length)]);
    if (free) give(r.id, free);
  }

  const points = (g) => inGroup(g).map((p) => p.at);
  const lounge = { spots: points('lounge'), couchSeats: points('couch'), coffeeSpot: points('coffee')[0] ?? points('lounge')[0] };
  if (!lounge.couchSeats.length) lounge.couchSeats = lounge.spots;
  const meeting = { seats: points('meeting').length ? points('meeting') : lounge.spots };
  const entrance = R.nodes[scene.entrance] ?? lounge.spots[0];

  // The way from where someone is to a point, as the points to walk through. Each carries how big a person is drawn
  // there (rooms of the picture are not all at one scale).
  function findPath(from, to) {
    const goal = R.nearest(to);
    const start = R.nearest(from);
    const ids = R.between(start, goal);
    const path = (ids ?? [goal]).map((id) => R.nodes[id]);
    if (same(from, path[0])) path.shift(); // standing on the first point already
    else if (path.length > 1 && dist(from, path[1]) < dist(path[0], path[1])) path.shift(); // already past the first point
    if (!same(to, R.nodes[goal])) path.push([to[0], to[1], to[2] ?? R.nodes[goal][2]]);
    if (!path.length) path.push(R.nodes[goal]); // there already
    return path;
  }
  // how big someone standing at a point is drawn: the size of the nearest point of the routes
  const sizeAt = (p) => p[2] ?? R.nodes[R.nearest(p)][2] ?? scene.kit.actors.size;
  // The place at a point, for one person: a desk is a place only for the one it was given to (a visitor stands by it).
  const OWNED = new Set(['manager', 'desks', 'spare']);
  const placeAt = (p, who) => Object.values(places).find((s) => same(s.at, p) && (!OWNED.has(s.group) || desks[who]?.place === s.id)) ?? null;

  // Who is drawn as whom. A role named in "cast" keeps its look; the others take the looks left over, in turn.
  const sheets = Object.keys(scene.kit.actors.sheets);
  const cast = scene.cast || {};
  const used = new Set(Object.values(cast).map((c) => c.actor));
  const left = sheets.filter((s) => !used.has(s));
  const looks = {};
  let turn = 0;
  for (const id of ['manager', ...roles.map((r) => r.id)]) looks[id] = cast[id]?.actor ?? (left.length ? left : sheets)[turn++ % (left.length || sheets.length)];

  return {
    scene, picture: true, W: scene.kit.width, H: scene.kit.height,
    desks, lounge, meeting, places, looks,
    entrance, spawn: (n) => [entrance[0] + (n % 2) * 14, entrance[1] - (n % 2) * 8, entrance[2]],
    findPath, sizeAt, placeAt,
    rooms: scene.kit.zones ?? [], key: `picture|${roles.map((r) => `${r.id}:${desks[r.id]?.place}`).join('|')}`,
  };
}
