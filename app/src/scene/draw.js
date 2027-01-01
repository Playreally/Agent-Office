// Draws a picture office on a 2D canvas: the building, its furniture layers, what the project's own arrangement
// adds, and the animated people. A person who walks behind a piece of furniture is hidden by it.
//
// The pictures and their description belong to the project (its "scene" folder); nothing of them is in this code.

const TOL = 3; // someone this close to a piece's floor line counts as in front of it

const image = (url) => new Promise((resolve, reject) => {
  const i = new Image();
  i.onload = () => resolve(i);
  i.onerror = () => reject(new Error(`A picture of the office did not load: ${url}`));
  i.src = url;
});
const json = async (url, optional = false) => {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) { if (optional) return null; throw new Error(`The office's description did not load: ${url} (HTTP ${r.status})`); }
  return r.json();
};

// Reads the project's scene: scene.json and the files it names, all from one folder.
export async function loadScene(base) {
  const doc = await json(`${base}scene.json`);
  if (doc.format !== 'picture-office/1') throw new Error(`This office does not know the scene format "${doc.format}".`);
  const [kit, occluders, arrangement] = await Promise.all([
    json(base + doc.kit),
    doc.occluders ? json(base + doc.occluders, true) : null,
    doc.arrangement ? json(base + doc.arrangement, true) : null,
  ]);
  return { ...doc, kit, occluders, arrangement, base };
}

// The furniture layers that are drawn: not hidden by the scene, not switched off in the arrangement, and a layer
// that belongs to another (a person to their chair) only while that one is drawn.
export function visibleLayers(scene) {
  const off = new Set([...(scene.hidden || []), ...(scene.arrangement?.disabled || [])]);
  const shown = new Set();
  return scene.kit.layers.list.filter((l) => {
    if (off.has(l.id) || (l.requires && !shown.has(l.requires))) return false;
    shown.add(l.id);
    return true;
  });
}

// the row of a polyline under a column (the ends continue level)
function lineAt(line, x) {
  if (x <= line[0][0]) return line[0][1];
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i];
    if (x <= bx) return ay + ((by - ay) * (x - ax)) / Math.max(1e-6, bx - ax);
  }
  return line[line.length - 1][1];
}

export function frameOf(clips, clip, t) {
  const c = clips[clip];
  if (!c) throw new Error(`The office's people have no "${clip}" animation.`);
  let f = Math.floor((Math.max(0, t) * c.count) / c.seconds);
  f = c.loop ? f % c.count : Math.min(f, c.count - 1);
  return c.start + (c.reverse ? c.count - 1 - f : f);
}

export async function createPainter(scene, stamp = '') {
  const { kit } = scene;
  const A = kit.actors;
  const url = (file) => `${scene.base}${file}${stamp ? `?v=${stamp}` : ''}`;
  const items = (scene.arrangement?.items || []).filter((it) => Number.isFinite(it.x) && Number.isFinite(it.y) && Number.isFinite(it.scale));
  const props = new Map(kit.sprites.list.map((s) => [s.id, s]));

  const [shell, layers, fixtures, occ, sprites] = await Promise.all([
    image(url(kit.base)), image(url(kit.layers.image)), image(url(A.fixtures)),
    scene.occluders ? image(url(scene.occluders.image)) : null,
    items.length ? image(url(kit.sprites.image)) : null,
  ]);
  const sheets = new Map();
  const loading = new Map();
  // a person's pictures load the first time that person is drawn; until then they are simply not there
  function sheet(id) {
    if (sheets.has(id)) return sheets.get(id);
    if (!loading.has(id) && A.sheets[id]) loading.set(id, image(url(A.sheets[id])).then((i) => sheets.set(id, i)).catch((e) => console.warn(e.message)));
    return null;
  }
  const preload = (ids) => Promise.all([...new Set(ids)].map((id) => { sheet(id); return loading.get(id); }));

  const shown = visibleLayers(scene);
  const shownIds = new Set(shown.map((l) => l.id));
  const pieces = (scene.occluders?.pieces || []).filter((p) => shownIds.has(p.layer));
  const step = scene.occluders?.step || 1;
  const covers = scene.covers || [];

  function softShadow(g, cx, cy, rx, ry) {
    if (rx <= 0) return;
    g.save(); g.translate(cx, cy); g.scale(rx, ry);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0, 'rgba(21,13,13,.42)'); grad.addColorStop(1, 'rgba(26,13,14,0)');
    g.fillStyle = grad; g.fillRect(-1, -1, 2, 2); g.restore();
  }
  const placed = (it) => {
    const s = props.get(it.sprite);
    if (!s) return null;
    const w = s.drawWidth * it.scale, h = s.drawHeight * it.scale;
    return { s, w, h, x0: it.x - (it.flip ? 1 - s.pivot[0] : s.pivot[0]) * w, y0: it.y - s.pivot[1] * h };
  };
  function drawItem(g, it, p) {
    g.save(); g.translate(it.x, it.y); if (it.flip) g.scale(-1, 1);
    g.drawImage(sprites, p.s.src[0], p.s.src[1], p.s.src[2], p.s.src[3], -p.s.pivot[0] * p.w, -p.s.pivot[1] * p.h, p.w, p.h);
    g.restore();
  }

  // The still part of the office, drawn once.
  const background = document.createElement('canvas');
  background.width = kit.width; background.height = kit.height;
  {
    const g = background.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(shell, 0, 0);
    for (const l of shown) g.drawImage(layers, l.src[0], l.src[1], l.src[2], l.src[3], l.x, l.y, l.src[2], l.src[3]);
    for (const it of items.slice().sort((a, b) => a.y - b.y)) {
      const p = placed(it);
      if (!p) continue;
      softShadow(g, it.x, it.y, p.w * p.s.shadow, Math.max(1.7, p.w * p.s.shadow * 0.28));
      drawItem(g, it, p);
    }
  }

  const scratch = document.createElement('canvas');
  const sg = scratch.getContext('2d');
  const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };

  // One person. x, y is the mark on the floor under them; k is how many canvas pixels one picture pixel takes
  // (the canvas is already set to draw in picture pixels).
  //   seat: drawn sitting at seat.at, cut to seat.clip, with seat.cover drawn over them again (the chair's back, a desk)
  //   desk: with the kit's own desk and chair around them (a spare desk, anywhere on the floor)
  function person(g, k, { look, clip, t, x, y, size, flip = false, seat = null, desk = false, alpha = 1, shadow = true }) {
    const art = sheet(look);
    if (!art || alpha <= 0) return false;
    if (seat) { [x, y] = seat.at; size = seat.size; flip = seat.flip ?? flip; }
    const s = size / A.cell;
    const away = /Away$/.test(clip);
    const f = frameOf(A.clips, clip, t);
    const pad = 2;
    const bx = x - A.anchor[0] * s - pad, by = y - A.anchor[1] * s - pad, bw = size + pad * 2, bh = size + pad * 2;
    const sw = Math.ceil(bw * k), sh = Math.ceil(bh * k);
    if (scratch.width < sw || scratch.height < sh) { scratch.width = Math.max(scratch.width, sw); scratch.height = Math.max(scratch.height, sh); }
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.clearRect(0, 0, sw, sh);
    sg.setTransform(k, 0, 0, k, -bx * k, -by * k);
    sg.imageSmoothingQuality = 'high';
    sg.save();
    if (seat?.clip) { poly(sg, seat.clip); sg.clip(); }
    sg.translate(x, y); sg.scale((flip ? -1 : 1) * s, s);
    const cell = (img, col, row) => sg.drawImage(img, col * A.cell, row * A.cell, A.cell, A.cell, -A.anchor[0], -A.anchor[1], A.cell, A.cell);
    // from the front: chair, person, desk. From behind: desk, person, chair.
    if (desk && away) cell(fixtures, 1, 1);
    if (desk && !away) cell(fixtures, 0, 0);
    cell(art, f % A.cols, Math.floor(f / A.cols));
    if (desk && away) cell(fixtures, 0, 1);
    if (desk && !away) cell(fixtures, 1, 0);
    sg.restore();

    // what stands between this person and us is cut out of them
    sg.globalCompositeOperation = 'destination-out';
    if (seat) {
      if (seat.cover) { poly(sg, seat.cover); sg.fill(); }
    } else {
      for (const p of pieces) {
        if (p.x > bx + bw || p.x + p.w < bx || p.y > by + bh || p.y + p.h < by) continue;
        const col = Math.min(p.base.length - 1, Math.max(0, Math.floor((x - p.x) / step)));
        if (y < p.base[col] - TOL) sg.drawImage(occ, p.src[0], p.src[1], p.w, p.h, p.x, p.y, p.w, p.h);
      }
      for (const c of covers) {
        if (y < lineAt(c.base, x) - TOL) { sg.globalAlpha = c.alpha ?? 1; poly(sg, c.poly); sg.fill(); sg.globalAlpha = 1; }
      }
      for (const it of items) {
        if (y >= it.y - TOL) continue;
        const p = placed(it);
        if (!p || p.x0 > bx + bw || p.x0 + p.w < bx || p.y0 > by + bh || p.y0 + p.h < by) continue;
        drawItem(sg, it, p);
      }
    }
    sg.globalCompositeOperation = 'source-over';

    if (shadow && !seat) softShadow(g, desk ? x - 6 * s : x, y, (desk ? 30 : 17) * s, (desk ? 8 : 5.7) * s);
    g.globalAlpha = alpha;
    g.drawImage(scratch, 0, 0, sw, sh, bx, by, sw / k, sh / k);
    g.globalAlpha = 1;
    return true;
  }

  return { scene, background, person, preload, width: kit.width, height: kit.height };
}
