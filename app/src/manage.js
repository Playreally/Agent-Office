// The office's own settings, changed from the office: the team, the skills, the rules, the schedule, the
// furniture.
// Only when the server that serves this page keeps them (it answers GET /hq/config; see README, "Settings from the
// office"). The plain local office has no such server, and then none of this is shown.
import { create } from 'zustand';
import { tr } from './text.js';

export { count, money, modelName, spentLine } from './spent.js';

export async function hq(path, body) {
  const r = await fetch(`/hq/${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  if (r.status === 401) { location.assign('/hq/login'); throw new Error(tr('Sign in again.')); }
  // a server that does not keep settings answers with its page, or with "not found"
  if (r.status === 404 || !String(r.headers.get('content-type')).includes('application/json')) throw Object.assign(new Error(tr('No answer from the server.')), { none: r.ok || r.status === 404, status: r.status });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status });
  return j;
}

export const useManage = create((set, get) => ({
  on: null, // null: not known yet · true: this server keeps settings · false: it does not
  config: null,
  usage: null,
  sheet: null, // which sheet is open: 'board' | 'answers' | 'team' | 'skills' | 'rules' | 'schedule' | 'usage' | 'office' | 'system'
  focus: null, // whom the team sheet and the answers open on; for the schedule { agent, row }
  open: (sheet, focus = null) => set({ sheet, focus }),
  close: () => set({ sheet: null, focus: null }),
  async load() {
    try { set({ on: true, config: await hq('config') }); } catch (e) {
      if (get().on !== null) return; // a later read that failed: what is shown stays
      set({ on: false });
      if (!e.none) setTimeout(() => get().load(), 5000); // the server was busy: once more
    }
  },
  async loadUsage() {
    try { set({ usage: await hq('usage') }); } catch { /* the sheet says that there is nothing to show */ }
  },
  // One change -> { commit, applied } ; the settings shown are the ones the server answers with.
  async change(kind, body) {
    try {
      const r = await hq(`config/${kind}`, body);
      set({ config: r.config });
      return r;
    } catch (e) {
      // someone changed the same thing elsewhere: the server is reading it, and so do we
      if (e.status === 409) setTimeout(() => get().load(), 2500);
      throw e;
    }
  },
}));
