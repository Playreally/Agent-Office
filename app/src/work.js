// What the board and the departments count, from the short list of tasks the server gives (GET /hq/board).
import { create } from 'zustand';
import { ask } from './ask.js';
import { LIVE, prsOf, arrivals } from './work-rules.js';
import { useOffice } from './store.js';
import { answerSound } from './sound.js';

export * from './work-rules.js';

let timer = 0; let seq = 0; let known = null;
export const useBoard = create((set, get) => ({
  on: null, // null: not known yet · true · false: this server has no board
  reads: false, // whether this server keeps which answers were read
  tasks: [],
  error: '',
  tab: 'all', // what the board opens on
  // One clock for everyone who shows tasks. Asked often only while something moves. A hidden page asks
  // seldom, for the number in its title and the sound of a new answer, and not at all when the server keeps neither.
  async load() {
    clearTimeout(timer);
    const my = ++seq;
    let wait = 20_000;
    try {
      const { tasks, reads } = await ask(document.hidden && get().reads ? '/hq/board?cached=1' : '/hq/board');
      if (my !== seq) return;
      set({ on: true, reads: !!reads, tasks, error: '' });
      const look = arrivals(known, tasks); known = look.known;
      if (look.fresh.length && useOffice.getState().answerSound) answerSound();
      if (tasks.some((t) => LIVE.has(t.state) || prsOf(t).some((p) => p.approved))) wait = 3000;
    } catch (e) {
      if (my !== seq) return;
      if (e.none && !get().on) { set({ on: false }); return; }
      set({ error: e.message });
    }
    if (!document.hidden || get().reads) timer = setTimeout(get().load, document.hidden ? 30_000 : wait);
  },
  stop() { seq++; clearTimeout(timer); },
}));
// "Read": each answer by its task and its time, so that one which came meanwhile stays unread
export async function markRead(answers) {
  await ask('/hq/read', { answers });
  await useBoard.getState().load();
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && useBoard.getState().on) useBoard.getState().load(); });
