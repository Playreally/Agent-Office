// Shows the project's own picture office: reads its scene folder and hands it to the store.
import { useOffice } from '../store.js';
import { SERVER } from '../live.js';
import { loadScene } from './draw.js';

let opening = '';
// info: { path, stamp } as the office server gives it ("/scene/"), or a folder beside the page
export async function openScene(info, { quiet = false } = {}) {
  const key = `${info.path}|${info.stamp ?? ''}`;
  if (key === opening) return;
  opening = key;
  try {
    const base = info.path.startsWith('/') ? `${SERVER}${info.path}` : new URL(info.path, location.href).href;
    const scene = await loadScene(base);
    scene.stamp = info.stamp ?? '';
    useOffice.getState().setScene(scene);
  } catch (e) {
    opening = '';
    if (!quiet) console.warn(e.message);
  }
}
