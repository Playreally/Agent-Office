// What the board and the departments count, from the short list of tasks the server gives (GET /hq/board).
import { create } from 'zustand';
import { ask } from './Tasks.jsx';
import { LIVE, prsOf } from './work-rules.js';

export * from './work-rules.js';

let timer = 0; let seq = 0;
export const useBoard = create((set, get) => ({
  on: null, // null: not known yet · true · false: this server has no board
  tasks: [],
  error: '',
  tab: 'all', // what the board opens on
  // One clock for everyone who shows tasks. Asked often only while something moves, and not while the page is hidden.
  async load() {
    clearTimeout(timer);
    const my = ++seq;
    let wait = 20_000;
    try {
      const { tasks } = await ask('/hq/board');
      if (my !== seq) return;
      set({ on: true, tasks, error: '' });
      if (tasks.some((t) => LIVE.has(t.state) || prsOf(t).some((p) => p.approved))) wait = 3000;
    } catch (e) {
      if (my !== seq) return;
      if (e.none && !get().on) { set({ on: false }); return; }
      set({ error: e.message });
    }
    if (!document.hidden) timer = setTimeout(get().load, wait);
  },
  stop() { seq++; clearTimeout(timer); },
}));
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && useBoard.getState().on) useBoard.getState().load(); });
