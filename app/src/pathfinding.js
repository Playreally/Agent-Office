// A* path finding: 8 directions, never cutting a corner. L is the current office plan.
const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];
const h = (a, b) => {
  const dx = Math.abs(a[0] - b[0]), dz = Math.abs(a[1] - b[1]);
  return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
};

export function findPath(L, start, goal) {
  const { W, isFree } = L;
  const key = (x, z) => z * W + x;
  let s = [Math.round(start[0]), Math.round(start[1])];
  // when the starting cell is taken (a sofa, say), start from the nearest free neighbour
  if (!isFree(...s)) {
    const n = DIRS.map(([dx, dz]) => [s[0] + dx, s[1] + dz]).find((c) => isFree(...c));
    if (n) s = n;
  }
  if (s[0] === goal[0] && s[1] === goal[1]) return [goal];
  // when the goal is taken and cannot be entered from any neighbour, the nearest free neighbour becomes the goal
  const open = [{ c: s, f: h(s, goal) }];
  const g = new Map([[key(...s), 0]]);
  const came = new Map();
  const closed = new Set();
  let best = s, bestH = h(s, goal);

  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const { c } = open.splice(bi, 1)[0];
    const ck = key(...c);
    if (closed.has(ck)) continue;
    const hc = h(c, goal);
    if (hc < bestH) { best = c; bestH = hc; }
    if (c[0] === goal[0] && c[1] === goal[1]) return trace(came, c, key);
    closed.add(ck);
    for (const [dx, dz, cost] of DIRS) {
      const n = [c[0] + dx, c[1] + dz];
      const isGoal = n[0] === goal[0] && n[1] === goal[1];
      if (!isFree(...n) && !isGoal) continue;
      if (dx && dz && (!isFree(c[0] + dx, c[1]) || !isFree(c[0], c[1] + dz))) {
        // a taken goal (a sofa, a chair) may be entered diagonally when the obstacle at the corner is the goal itself
        if (!isGoal) continue;
      }
      const nk = key(...n);
      const ng = g.get(ck) + cost;
      if (ng < (g.get(nk) ?? Infinity)) {
        g.set(nk, ng);
        came.set(nk, c);
        open.push({ c: n, f: ng + h(n, goal) });
      }
    }
  }
  // could not be reached: go to the nearest point, then to the goal
  const p = best === s ? [] : trace(came, best, key);
  p.push(goal);
  return p;
}

function trace(came, c, key) {
  const path = [c];
  let k = key(...c);
  while (came.has(k)) { const p = came.get(k); path.unshift(p); k = key(...p); }
  path.shift();
  return path;
}
