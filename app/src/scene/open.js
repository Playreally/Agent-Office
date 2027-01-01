// Shows the project's own picture office: reads its scene folder and hands it to the store.
import { useOffice } from '../store.js';
import { SERVER } from '../live.js';
import { loadScene } from './draw.js';

// The same scene is asked for from two sides when the page opens (the team, and the first event of the stream):
// it is read once, and both wait for it.
let opening = { key: '', done: null };
// info: { path, stamp } as the office server gives it ("/scene/"), or a folder beside the page
export function openScene(info, { quiet = false } = {}) {
  const key = `${info.path}|${info.stamp ?? ''}`;
  if (key === opening.key) return opening.done;
  const done = (async () => {
    try {
      const base = info.path.startsWith('/') ? `${SERVER}${info.path}` : new URL(info.path, location.href).href;
      const scene = await loadScene(base);
      scene.stamp = info.stamp ?? '';
      if (opening.key === key) useOffice.getState().setScene(scene); // a newer one was not asked for meanwhile
    } catch (e) {
      if (opening.key === key) opening = { key: '', done: null };
      if (!quiet) console.warn(e.message);
    }
  })();
  opening = { key, done };
  return done;
}
