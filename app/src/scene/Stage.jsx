// The picture office on screen: one canvas with the building and the people, name tags over it, zoom and drag.
// What each person does comes from the same store as the 3D office: where they are walking to, and whether they
// work, think, talk, wait or have a problem. This file only turns that into pictures.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useOffice, positions } from '../store.js';
import { createPainter } from './draw.js';
import { SEV, visibleSev, rank, maxSev } from '../severity.js';
import { STATE_LABEL, tr } from '../text.js';
import { firstZoom } from './plan.js';
import { signsFor } from '../depts.js';
import { useBoard, unreadOf } from '../work.js';
import { useManage } from '../manage.js';
import Icon from '../Icon.jsx';

const WALK = 0.62; // walking speed: this many times the person's own height, each second
const FPS = 30;
const MAX_ZOOM = 3;
// ?plan=1 in the address draws the office's plan over the picture: the walking routes, the places, and the floor
// lines of what hides people. For whoever edits the project's scene.json.
const SHOW_PLAN = (() => { try { return new URLSearchParams(location.search).get('plan') === '1'; } catch { return false; } })();
const STATE_DOT = { working: '#4cc38a', walking: '#8fb4ff', thinking: '#f0a548', talking: '#d9a3ee', panic: '#ff2d3a', down: '#ff2d3a', idle: '#8b93a4' };

// What someone who waits does: mostly stands, now and then looks at the phone or stretches. Each person starts
// the round at another moment, so they never move together.
const ROUND = [['Idle', 10.5], ['CheckPhone', 3.2], ['Idle', 7], ['Stretch', 3.2], ['Idle', 7]];
const ROUND_S = ROUND.reduce((n, [, s]) => n + s, 0);
function waiting(t) {
  let at = ((t % ROUND_S) + ROUND_S) % ROUND_S;
  for (const [clip, s] of ROUND) { if (at < s) return [clip, at]; at -= s; }
  return ['Idle', 0];
}

// Which animation, and drawn how, for one person right now.
function poseOf(a, pos, rec, place, t) {
  const bad = a.state === 'panic';
  if (rec.moving) return { clip: rec.back ? 'WalkAway' : 'Walk', t: t * 1.5, flip: rec.flip };
  const seat = !bad && a.state !== 'walking' ? place?.seat : null;
  if (seat) {
    const busy = a.state === 'working' || (a.state === 'thinking' && a.id === 'manager');
    if (seat.front) return { seat, clip: busy ? 'Type' : 'Seated', t };
    return { seat, clip: busy ? 'TypeAway' : 'SitAway', t: busy ? t : 99 };
  }
  if (place?.desk && !bad && a.state !== 'walking') return { desk: true, clip: a.state === 'working' ? 'Type' : 'Seated', t, flip: place.flip };
  const flip = place ? place.flip : rec.flip;
  if (bad) return { clip: 'Wave', t: (t * 1.6) % 2, flip, shake: true };
  if (pos.waveUntil && pos.waveUntil > Date.now()) return { clip: 'Wave', t: 2 - (pos.waveUntil - Date.now()) / 1000, flip };
  if (a.state === 'talking' || a.state === 'working') return { clip: 'Talk', t, flip };
  if (a.state === 'thinking' || a.state === 'down') return { clip: 'CheckPhone', t: t % 3.2, flip };
  const [clip, at] = waiting(t + a.index * 5.3);
  return { clip, t: at, flip };
}

export default function SceneStage() {
  const layout = useOffice((s) => s.layout);
  const ids = useOffice((s) => Object.keys(s.agents).join(','));
  const agents = useOffice((s) => s.agents);
  const selected = useOffice((s) => s.selected);
  const codexSeen = useOffice((s) => s.codexSeen);
  const settings = useOffice((s) => s.settings);
  const wrap = useRef(null);
  const canvas = useRef(null);
  const tags = useRef({});
  const team = useOffice((s) => s.team);
  const answers = unreadOf(useBoard((s) => s.tasks));
  const news = useOffice((s) => s.chatNews);
  const signs = useMemo(() => signsFor(layout, team), [layout, team]);
  const posts = useRef({}); // the signs' elements, each with its point of the picture
  const view = useRef({ zoom: 0, cx: layout.W / 2, cy: layout.H / 2 }); // zoom 0: not chosen yet (see fit)
  const hover = useRef(null);
  const [hovered, setHovered] = useState(null);
  const [zoomed, setZoomed] = useState(false);
  const [tiny, setTiny] = useState(false);
  const [error, setError] = useState('');
  const [, tick] = useState(0);

  // a speech bubble goes away by itself
  useEffect(() => {
    const ends = Object.values(agents).map((a) => a.bubbleUntil - Date.now()).filter((ms) => ms > 0);
    if (!ends.length) return undefined;
    const timer = setTimeout(() => tick((n) => n + 1), Math.min(...ends) + 30);
    return () => clearTimeout(timer);
  }, [agents]);

  useEffect(() => {
    let alive = true, raf = 0, painter = null, backdrop = null, last = 0, drawn = 0, small = false;
    const recs = {}; // what the drawing remembers about each person between frames
    const el = canvas.current;
    const g = el.getContext('2d');
    const scene = layout.scene;

    createPainter(scene, scene.stamp).then((p) => {
      if (!alive) return;
      painter = p;
      // the picture, tiny: stretched behind the office it fills the stage's edges with its own colours
      backdrop = document.createElement('canvas');
      backdrop.width = 48; backdrop.height = 27;
      backdrop.getContext('2d').drawImage(p.background, 0, 0, 48, 27);
      p.preload(Object.values(layout.looks));
    }).catch((e) => alive && setError(e.message));

    // how the picture sits in the stage: whole by default, closer with the wheel
    const fit = () => {
      const w = wrap.current.clientWidth, h = wrap.current.clientHeight;
      const v = view.current;
      const whole = Math.min(w / layout.W, h / layout.H);
      // Until he zooms himself the picture follows the stage's size, which changes when the log is minimized.
      if (!v.zoom || (!v.own && whole > 0 && (v.w !== w || v.h !== h))) { v.zoom = firstZoom(w, h, layout.W, layout.H, MAX_ZOOM); v.w = w; v.h = h; setZoomed(v.zoom > 1); }
      const k = whole * v.zoom;
      // never drag the picture out of the stage
      const halfW = w / 2 / k, halfH = h / 2 / k;
      v.cx = halfW >= layout.W / 2 ? layout.W / 2 : Math.min(layout.W - halfW, Math.max(halfW, v.cx));
      v.cy = halfH >= layout.H / 2 ? layout.H / 2 : Math.min(layout.H - halfH, Math.max(halfH, v.cy));
      return { w, h, k, ox: w / 2 - v.cx * k, oy: h / 2 - v.cy * k };
    };

    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
      last = now;
      const S = useOffice.getState();
      const t = now / 1000;

      // everyone walks on, whether or not this frame is drawn
      for (const a of Object.values(S.agents)) {
        const pos = positions[a.id];
        if (!pos) continue;
        const rec = (recs[a.id] ??= { pathId: -1, i: 0, flip: false, back: false, moving: false, sit: 0 });
        if (rec.pathId !== a.pathId) { rec.pathId = a.pathId; rec.i = 0; }
        pos.size ??= layout.sizeAt([pos.x, pos.z]);
        rec.moving = false;
        if (a.state === 'walking' && a.path.length && rec.i < a.path.length) {
          let budget = WALK * pos.size * dt;
          while (budget > 0 && rec.i < a.path.length) {
            const [tx, ty, ts] = a.path[rec.i];
            const dx = tx - pos.x, dy = ty - pos.z, d = Math.hypot(dx, dy);
            if (d <= budget) { pos.x = tx; pos.z = ty; if (ts) pos.size = ts; rec.i++; budget -= d; }
            else {
              const part = budget / d;
              pos.x += dx * part; pos.z += dy * part;
              if (ts) pos.size += (ts - pos.size) * part;
              rec.flip = dx < 0; rec.back = dy < 0 && -dy > Math.abs(dx) * 0.12;
              rec.moving = true; budget = 0;
            }
          }
          if (rec.i >= a.path.length) S.arrived(a.id);
        }
      }

      if (!painter || document.hidden || now - drawn < 1000 / FPS - 2) return;
      const since = Math.min(0.1, (now - drawn) / 1000);
      drawn = now;
      const { w, h, k, ox, oy } = fit();
      if ((k < 0.5) !== small) { small = k < 0.5; setTiny(small); }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.imageSmoothingQuality = 'high';
      const cover = Math.max(w / 48, h / 27);
      g.drawImage(backdrop, (w - 48 * cover) / 2, (h - 27 * cover) / 2, 48 * cover, 27 * cover);
      g.fillStyle = 'rgba(8, 12, 16, 0.5)'; g.fillRect(0, 0, w, h);
      g.setTransform(k * dpr, 0, 0, k * dpr, ox * dpr, oy * dpr);
      g.drawImage(painter.background, 0, 0);

      for (const { n, x, y } of Object.values(posts.current)) n.style.transform = `translate(${(x * k + ox).toFixed(1)}px, ${(y * k + oy).toFixed(1)}px) translate(-50%, 0)`;

      const people = [];
      for (const a of Object.values(S.agents)) {
        const pos = positions[a.id], rec = recs[a.id];
        if (!pos || !rec) continue;
        const place = rec.moving ? null : layout.placeAt([pos.x, pos.z], a.id);
        const pose = poseOf(a, pos, rec, place, t + a.index * 0.37);
        // sitting down and getting up: the standing and the sitting picture fade into each other
        rec.sit += ((pose.seat || pose.desk ? 1 : 0) - rec.sit) * (1 - Math.exp(-since * 9));
        if (rec.sit < 0.02) rec.sit = 0; else if (rec.sit > 0.98) rec.sit = 1;
        const x = pos.x + (pose.shake ? Math.sin(t * 31) * 1.4 : 0), y = pos.z;
        people.push({ a, pos, rec, pose, x, y, depth: pose.seat ? pose.seat.at[1] : y });
      }
      people.sort((p, q) => p.depth - q.depth);

      for (const { a, pos, rec, pose, x, y } of people) {
        const look = layout.looks[a.id];
        const rawSev = maxSev(a.sev ?? 'info', a.state === 'panic' ? (a.alarm?.severity ?? 'info') : a.down ? (a.down.severity ?? 'info') : 'info');
        const vis = visibleSev(rawSev, S.settings) ?? (a.state === 'panic' || a.down ? 'major' : null);
        const fx = pose.seat ? pose.seat.at[0] : x, fy = pose.seat ? pose.seat.at[1] : y;
        const r = pos.size * 0.2;
        // a ring on the floor: the person's colour when chosen, the problem's colour and pulse when there is one
        if (vis) {
          const sp = [0, 2, 4, 8, 14][rank(vis)] || 8;
          const pulse = a.state === 'panic' ? 0.5 + 0.5 * Math.sin(t * sp * 1.5) : 0.55 + 0.3 * Math.sin(t * sp);
          const grow = a.state === 'panic' ? 1 + 0.35 * (0.5 + 0.5 * Math.sin(t * 6)) : 1;
          g.globalAlpha = pulse; g.strokeStyle = SEV[vis].glow ?? SEV[vis].fill; g.lineWidth = r * 0.34;
          g.beginPath(); g.ellipse(fx, fy, r * 1.25 * grow, r * 0.6 * grow, 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
        }
        if (S.selected === a.id || hover.current === a.id) {
          g.globalAlpha = S.selected === a.id ? 0.95 : 0.6; g.strokeStyle = a.color; g.lineWidth = r * 0.2;
          g.beginPath(); g.ellipse(fx, fy, r * 0.95, r * 0.46, 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
        }
        const base = { look, x, y, size: pos.size };
        if (rec.sit < 1) {
          const up = pose.seat || pose.desk ? { clip: 'Idle', t: 0, flip: rec.flip } : pose;
          painter.person(g, k * dpr, { ...base, clip: up.clip, t: up.t, flip: up.flip, alpha: 1 - rec.sit });
        }
        if (rec.sit > 0 && (pose.seat || pose.desk)) painter.person(g, k * dpr, { ...base, clip: pose.clip, t: pose.t, flip: pose.flip, seat: pose.seat, desk: pose.desk, alpha: rec.sit });

        // the name tag follows the head
        const tag = tags.current[a.id];
        if (tag) {
          const top = (pose.seat ? pose.seat.at[1] - pose.seat.size * (pose.seat.front ? 0.6 : 0.5) : y - pos.size * (pose.desk ? 0.62 : 0.74));
          tag.style.transform = `translate(${(fx * k + ox).toFixed(1)}px, ${(top * k + oy).toFixed(1)}px) translate(-50%, -100%)`;
          rec.box = [fx, top, pos.size];
        }
      }
      if (SHOW_PLAN) drawPlan();
    }
    raf = requestAnimationFrame(frame);

    function drawPlan() {
      const { nodes, edges } = scene.nav;
      g.lineWidth = 1; g.strokeStyle = 'rgba(120, 220, 255, 0.85)';
      g.beginPath();
      for (const [a, b] of edges) { g.moveTo(nodes[a][0], nodes[a][1]); g.lineTo(nodes[b][0], nodes[b][1]); }
      g.stroke();
      const seatOf = new Map(Object.values(layout.places).map((p) => [p.node, p]));
      g.font = '600 7px Inter, system-ui, sans-serif'; g.textAlign = 'center';
      for (const [id, [x, y]] of Object.entries(nodes)) {
        const place = seatOf.get(id);
        g.fillStyle = place ? '#ffd24a' : '#78dcff';
        g.beginPath(); g.arc(x, y, place ? 3 : 2, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(0, 0, 0, 0.75)'; g.fillText(id, x + 0.6, y - 4.4);
        g.fillStyle = '#fff'; g.fillText(id, x, y - 5);
      }
      g.strokeStyle = 'rgba(255, 90, 200, 0.9)';
      for (const p of scene.occluders?.pieces || []) {
        g.beginPath();
        p.base.forEach((b, i) => (i ? g.lineTo(p.x + i * scene.occluders.step, b) : g.moveTo(p.x, b)));
        g.stroke();
      }
      for (const c of scene.covers || []) {
        g.strokeStyle = 'rgba(255, 170, 60, 0.9)'; g.beginPath(); c.poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
        g.strokeStyle = 'rgba(255, 90, 200, 0.9)'; g.beginPath(); c.base.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      }
    }

    // who is under the pointer: the nearest one to us first
    const under = (e) => {
      const rect = el.getBoundingClientRect();
      const { k, ox, oy } = fit();
      const px = (e.clientX - rect.left - ox) / k, py = (e.clientY - rect.top - oy) / k;
      let best = null, by = -Infinity;
      for (const [id, rec] of Object.entries(recs)) {
        if (!rec.box) continue;
        const [x, top, size] = rec.box;
        if (Math.abs(px - x) < size * 0.2 && py > top - 2 && py < top + size * 0.82 && top > by) { best = id; by = top; }
      }
      return best;
    };
    let drag = null, pinch = null;
    const fingers = new Map();
    const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const onDown = (e) => {
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      el.setPointerCapture?.(e.pointerId);
      if (fingers.size === 2) { drag = null; pinch = { d: spread() }; return; }
      drag = { x: e.clientX, y: e.clientY, cx: view.current.cx, cy: view.current.cy, moved: false };
    };
    const onMove = (e) => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && fingers.size === 2) {
        // two fingers: closer or further, around the point between them
        const rect = el.getBoundingClientRect();
        const [a, b] = [...fingers.values()];
        const d = spread();
        if (pinch.d > 0) zoomBy(d / pinch.d, [(a[0] + b[0]) / 2 - rect.left, (a[1] + b[1]) / 2 - rect.top]);
        pinch.d = d;
        return;
      }
      if (drag) {
        const { k } = fit();
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
        if (view.current.zoom > 1) { view.current.cx = drag.cx - dx / k; view.current.cy = drag.cy - dy / k; }
        return;
      }
      const id = under(e);
      if (id !== hover.current) { hover.current = id; setHovered(id); el.style.cursor = id ? 'pointer' : view.current.zoom > 1 ? 'grab' : 'default'; }
    };
    const onUp = (e) => {
      fingers.delete(e.pointerId);
      if (pinch) { if (!fingers.size) pinch = null; drag = null; return; }
      const was = drag; drag = null;
      if (!was || was.moved) return;
      const id = under(e);
      const S = useOffice.getState();
      if (id) { if (S.selected !== id) S.select(id); S.openProfile(id); }
      else if (S.selected) S.select(S.selected);
    };
    const zoomBy = (factor, at) => {
      const before = fit();
      const v = view.current;
      const z = Math.min(MAX_ZOOM, Math.max(1, v.zoom * factor));
      if (z === v.zoom) return;
      // the point under the pointer stays under it
      const px = at ? (at[0] - before.ox) / before.k : v.cx, py = at ? (at[1] - before.oy) / before.k : v.cy;
      v.cx = px + (v.cx - px) * (v.zoom / z); v.cy = py + (v.cy - py) * (v.zoom / z); v.zoom = z; v.own = true;
      setZoomed(z > 1);
    };
    const onWheel = (e) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomBy(Math.exp(-e.deltaY * 0.0016), [e.clientX - rect.left, e.clientY - rect.top]);
    };
    const onDouble = () => { Object.assign(view.current, { zoom: 1, own: true, cx: layout.W / 2, cy: layout.H / 2 }); setZoomed(false); };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    const box = wrap.current; // over a sign the wheel works too
    box.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('dblclick', onDouble);
    view.current.by = zoomBy; view.current.reset = onDouble;

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      box.removeEventListener('wheel', onWheel);
      el.removeEventListener('dblclick', onDouble);
    };
  }, [layout]);

  return (
    <div className="pic" ref={wrap}>
      <canvas ref={canvas} />
      <div className={`pic-signs ${tiny ? 'tiny' : ''}`}>
        {signs.plates.map((p) => {
          const a = agents[p.id];
          return a && (
            <button key={p.id} type="button" className={`plate ${hovered === p.id || selected === p.id ? 'on' : ''}`} ref={(n) => { if (n) posts.current[`p:${p.id}`] = { n, x: p.x, y: p.y }; else delete posts.current[`p:${p.id}`]; }}
              title={tr('{name} · {role}', { name: a.name, role: a.title })} aria-label={tr('{name} · {role}', { name: a.name, role: a.title })} onClick={() => useOffice.getState().openProfile(p.id)}>
              <i style={{ background: a.color }}><Icon kind={a.kind} size={10} /></i><span dir="auto">{a.title}</span>
            </button>
          );
        })}
        {signs.marks.map((p) => {
          const n = answers.filter((t) => t.agent === p.id).length;
          const label = tr('{name} answered: {n} unread', { name: agents[p.id]?.name ?? p.id, n });
          return n > 0 && (
            <button key={p.id} type="button" className="desk-mark" title={label} aria-label={label} onClick={() => useManage.getState().open('answers', p.id)}
              ref={(el) => { if (el) posts.current[`a:${p.id}`] = { n: el, x: p.x, y: p.y }; else delete posts.current[`a:${p.id}`]; }}>
              <span aria-hidden="true">💬</span>{n > 1 && <b>{n}</b>}
            </button>
          );
        })}
        {signs.signs.map((s) => (
          <button key={s.key} type="button" className={`sign ${s.manager && news ? 'news' : ''}`} ref={(n) => { if (n) posts.current[`s:${s.key}`] = { n, x: s.x, y: s.y }; else delete posts.current[`s:${s.key}`]; }}
            title={s.ids.map((id) => agents[id]?.name).filter(Boolean).join(', ')} onClick={() => useOffice.getState().openDept(s.name)}>
            <Icon kind={s.manager ? 'manager' : 'dept'} size={14} /><span dir="auto">{s.name}</span><b>{s.ids.length}</b>{s.manager && news && <i className="news-dot" role="status" aria-label={tr('Something new in the chat')} />}
          </button>
        ))}
      </div>
      <div className={`pic-tags ${tiny ? 'tiny' : ''}`}>
        {ids.split(',').filter(Boolean).map((id) => {
          const a = agents[id];
          if (!a) return null;
          const bad = a.state === 'panic' || a.state === 'down' || !!a.down;
          const rawSev = maxSev(a.sev ?? 'info', a.state === 'panic' ? (a.alarm?.severity ?? 'info') : a.down ? (a.down.severity ?? 'info') : 'info');
          const vis = visibleSev(rawSev, settings) ?? (bad ? 'major' : null);
          const open = selected === id || hovered === id || bad;
          const bubble = a.bubble && a.bubbleUntil > Date.now();
          return (
            <div key={id} className="pic-tag" ref={(n) => { if (n) tags.current[id] = n; else delete tags.current[id]; }} style={{ zIndex: open || bubble ? 3 : 1, transform: 'translate(-999px, -999px)' }}>
              {bubble && <div className={`bubble ${a.bubbleKind}`}>{a.bubble}</div>}
              <div className={`tag ${bad ? `bad ${vis ? `sev-${vis}` : ''}` : vis ? `flag sev-${vis}` : ''} ${open ? '' : 'small'}`}>
                {vis && !bad && <span className="tag-flag">{vis === 'minor' ? '⚠' : '❗'}</span>}
                <span className="dot" style={{ background: bad ? '#fff' : STATE_DOT[a.state] ?? STATE_DOT.idle }} />
                {a.name}
                {open && a.title && <span className="tag-role">{a.id === 'manager' ? tr('Manager') : a.title}</span>}
                {codexSeen && a.source && <span className={`tag-src ${a.source}`}>{a.source === 'codex' ? 'CODEX' : 'CLAUDE'}</span>}
                {open && <span className="tag-state">· {STATE_LABEL(a.down ? 'down' : a.state)}</span>}
                {a.errors > 0 && <span className="tag-err">{a.errors}</span>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="pic-zoom">
        <button type="button" onClick={() => view.current.by?.(1.35)} aria-label={tr('Closer')}>+</button>
        <button type="button" onClick={() => view.current.by?.(1 / 1.35)} aria-label={tr('Further')} disabled={!zoomed}>−</button>
        {zoomed && <button type="button" className="wide" onClick={() => view.current.reset?.()}>{tr('Whole office')}</button>}
      </div>
      {error && <div className="pic-error">{error}</div>}
    </div>
  );
}
