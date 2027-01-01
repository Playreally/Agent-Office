// The project's own picture office. A project may draw its office itself: a folder of its own (named by "scene" in
// .agent-office.json) with scene.json and the pictures it names. The office page reads that folder from /scene/ and
// shows it in place of the drawn 3D building. Nothing of it is part of this plugin.
import fs from 'node:fs';
import path from 'node:path';

// what the page may read from the folder: descriptions and pictures, nothing else that happens to lie there
export const SCENE_TYPES = { '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };

// The folder, when the project names one that is inside it and holds a scene.json.
export function sceneDir(project, config) {
  const name = config?.scene;
  if (typeof name !== 'string' || !name.trim() || path.isAbsolute(name)) return null;
  const root = path.resolve(project);
  const dir = path.resolve(root, name);
  if (dir === root || !dir.startsWith(root + path.sep)) return null;
  try { return fs.statSync(path.join(dir, 'scene.json')).isFile() ? dir : null; } catch { return null; }
}

function files(dir, rel = '', depth = 0) {
  const out = [];
  let names = [];
  try { names = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of names) {
    if (e.name.startsWith('.')) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) { if (depth < 2) out.push(...files(dir, r, depth + 1)); } else if (SCENE_TYPES[path.extname(e.name).toLowerCase()]) out.push(r);
  }
  return out;
}

// Where the page finds the scene, and a stamp that changes when any of its files does (the page reloads the office
// then, and a hosted office may let the browser keep the pictures until it does).
export function sceneInfo(project, config) {
  const dir = sceneDir(project, config);
  if (!dir) return null;
  let h = 2166136261;
  for (const f of files(dir).sort()) {
    let st;
    try { st = fs.statSync(path.join(dir, f)); } catch { continue; }
    for (const c of `${f}:${st.size}:${Math.round(st.mtimeMs)};`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  }
  return { path: '/scene/', stamp: h.toString(16).padStart(8, '0') };
}

// The file behind /scene/<rest>, or null: only inside the folder, only a description or a picture.
export function sceneFile(dir, rest) {
  if (!dir || rest.includes('\0')) return null;
  const type = SCENE_TYPES[path.extname(rest).toLowerCase()];
  if (!type || rest.split(/[\\/]/).some((part) => part.startsWith('.'))) return null;
  const file = path.resolve(dir, rest);
  if (!file.startsWith(dir + path.sep)) return null;
  try {
    // a link out of the folder is not followed
    if (!fs.realpathSync(file).startsWith(fs.realpathSync(dir) + path.sep) || !fs.statSync(file).isFile()) return null;
  } catch { return null; }
  return { file, type };
}
