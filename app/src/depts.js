// Departments: a role may name one ("dept" in the team). People of one department share a sign in the office, and a
// click on it opens the department's card (Dept.jsx).
export const MANAGEMENT = 'Management';
export const deptOf = (r) => (r.id === 'manager' ? MANAGEMENT : String(r.dept ?? '').trim());

// -> [{ name, ids }] in the order of the team
export function departments(team) {
  const out = new Map();
  for (const r of team) { const d = deptOf(r); if (d) out.set(d, [...(out.get(d) ?? []), r.id]); }
  return [...out].map(([name, ids]) => ({ name, ids }));
}

// Where a picture office's signs stand, in the picture's pixels. A plate per desk, on the floor behind its chair; and
// a sign per department and room, past the end of its desks on the right, clear of the people who sit there. A mark per person, over their desk.
export function signsFor(layout, team) {
  const desk = (id) => layout.desks[id] && layout.places[layout.desks[id].place];
  const spot = (p) => (p.seat ? p.seat.at : p.at);
  const plates = [], marks = [], groups = new Map(), shared = new Set();
  for (const r of [{ id: 'manager' }, ...team.filter((t) => t.id !== 'manager')]) {
    const p = desk(r.id);
    if (!p) continue;
    const [x, y] = spot(p);
    marks.push({ id: r.id, x: x + 24 * marks.filter((m) => m.desk === p.id).length, y: y + 9, desk: p.id });
    // two people who share a spare desk share its plate's place: only the first is shown
    if (r.id !== 'manager' && !shared.has(p.id)) { shared.add(p.id); plates.push({ id: r.id, x, y: y + 9 }); }
    const d = deptOf(r);
    if (!d) continue;
    const key = `${d}|${p.room}`;
    const g = groups.get(key) ?? { key, name: d, room: p.room, ids: [], x: -Infinity, y: 0, manager: r.id === 'manager' };
    g.ids.push(r.id);
    if (x > g.x) { g.x = x; g.y = y; }
    groups.set(key, g);
  }
  const signs = [];
  for (const g of groups.values()) {
    const s = { ...g, x: g.x + (g.manager ? 46 : 56), y: g.y + (g.manager ? 34 : -40) };
    while (signs.some((o) => Math.abs(o.x - s.x) < 110 && Math.abs(o.y - s.y) < 28)) s.y += 28;
    signs.push(s);
  }
  return { plates, signs, marks };
}
