import { wasMin, keepMin } from './activity-rules.js';
import { create } from 'zustand';
import { personName, setCast } from './crew.js';
import { tr, LOCALE } from './text.js';
import { buildLayout, kindOf, KIND_COLOR, prettyName } from './layout.js';
import { findPath } from './pathfinding.js';
import { buildSceneLayout } from './scene/plan.js';
import { computeSky } from './sun.js';
import { alarmSound } from './sound.js';
import { rank, maxSev, bump, normalize, serviceSeverity, mergeSettings, loadLocalSettings, saveLocalSettings, atLeast, LEVELS } from './severity.js';

// Positions change every frame, so they live here and not in the store (in grid coordinates).
export const positions = {};

export const DEFAULT_TEAM = [
  { id: 'backend', name: 'Backend', kind: 'backend' },
  { id: 'frontend', name: 'Frontend', kind: 'frontend' },
  { id: 'devops', name: 'DevOps', kind: 'devops' },
];
const EXTRA = ['#14b8a6', '#f59e0b', '#8b5cf6', '#ef4444', '#22c55e', '#06b6d4'];
export const BAD = new Set(['down', 'unhealthy', 'restarting']);
const QUIET_MS = 120_000; // an error not repeated for 2 minutes starts to lose its level
const DECAY_STEP_MS = 20_000; // then one step every 20 seconds
const PANIC_MS = 7000;

export const normTeam = (team) => team.map((r, i) => {
  const kind = r.kind || kindOf(r.id);
  return { ...r, kind, name: r.name || prettyName(r.id), color: r.color || KIND_COLOR[kind] || EXTRA[i % EXTRA.length] };
});

function makeAgent(def, L, index, inLounge) {
  const deskId = def.id === 'manager' ? 'manager' : (L.desks[def.id] ? def.id : null);
  const spots = L.lounge.spots;
  const start = def.spawn ?? (inLounge && def.id !== 'manager' ? spots[index % spots.length] : L.desks[deskId]?.seat ?? spots[0]);
  positions[def.id] = { x: start[0], z: start[1], rot: Math.PI, size: start[2] };
  return {
    id: def.id, name: personName(def.id), title: def.name, role: def.role ?? def.kind, color: def.color, kind: def.kind,
    deskId, index,
    state: inLounge && def.id !== 'manager' ? 'idle' : 'working',
    task: inLounge ? '' : tr('Starting work'),
    bubble: '', bubbleUntil: 0, bubbleKind: '',
    path: [], pathId: 0, after: null,
    log: [], alarm: null, down: null, errors: 0, resume: null, calmState: 'idle', sev: 'info',
  };
}

function agentsFor(team, L, inLounge) {
  const defs = [{ id: 'manager', name: 'Manager', kind: 'manager', color: '#e0a03a', role: tr('Main Claude') }, ...team];
  return Object.fromEntries(defs.map((d, i) => [d.id, makeAgent(d, L, i, inLounge)]));
}

// The office's plan: the project's own picture when it has one, else the drawn building.
const planFor = (team, scene) => (scene ? buildSceneLayout(scene, team) : buildLayout(team));

const stamp = () => new Date().toLocaleTimeString(LOCALE, { hour12: false });
const calmTimers = {};
const initialTeam = normTeam(DEFAULT_TEAM);
const initialLayout = buildLayout(initialTeam);

const ANSWER_LS = 'agent-office-answer-sound';
// Which view the page opens in: ?mode=live or ?mode=sim in the address, else the one chosen here last time,
// else Simulation. So an office that is watched every day opens straight into Live.
const MODE_LS = 'agent-office-mode';
const MODES = ['sim', 'live'];
const initialMode = (() => {
  try {
    const q = new URLSearchParams(location.search).get('mode');
    if (MODES.includes(q)) return q;
    const saved = localStorage.getItem(MODE_LS);
    if (MODES.includes(saved)) return saved;
  } catch { /* private window */ }
  return 'sim';
})();

export const useOffice = create((set, get) => ({
  mode: initialMode,
  conn: 'off',
  selected: null,
  dept: null, // which department's card is open
  deptTool: null, // and on which of its tools
  profile: null, // whose card is open (a click on someone in the list)
  actions: [], // the project's own buttons (.agent-office.json "actions"): [{ id, label, restarts }]
  team: initialTeam,
  scene: null, // the project's picture office (scene/draw.js loadScene), when it has one
  known: false, // whether it is known yet which office to show: the drawn one, or the project's picture
  layout: initialLayout,
  agents: agentsFor(initialTeam, initialLayout, initialMode === 'live'),
  feed: [],
  services: {},
  project: '',
  muted: false,
  answerSound: (() => { try { return localStorage.getItem(ANSWER_LS) !== '0'; } catch { return true; } })(), // a soft sound for a new answer, on this device
  themeMode: 'auto',
  timeOffsetH: 0,
  sky: computeSky(30, 20),
  sunInfo: null,
  replayInfo: null,
  // error levels
  serverSeverity: {},
  settings: mergeSettings({}, loadLocalSettings()),
  issues: {}, // key -> { key, agent, severity, text, source, count, lastAt, kind }
  setServerSeverity: (serverSeverity) => set({ serverSeverity, settings: mergeSettings(serverSeverity, loadLocalSettings()) }),
  setSetting: (k, v) => {
    const local = { ...loadLocalSettings(), [k]: v };
    saveLocalSettings(local);
    set({ settings: mergeSettings(get().serverSeverity, local) });
    for (const id of Object.keys(get().agents)) { get().recomputeSev(id); get().recomputeDown(id); }
  },
  resetSettings: () => { saveLocalSettings({}); set({ settings: mergeSettings(get().serverSeverity, {}) }); },
  // boss mode
  boss: false,
  bossName: (() => { try { return localStorage.getItem('agent-office-boss') || tr('Boss'); } catch { return tr('Boss'); } })(),
  cinema: (() => { try { return new URLSearchParams(location.search).get('cinema') === '1'; } catch { return false; } })(),
  cinemaShot: null, // { kind: 'overview' } | { kind: 'follow', id, dist?, height? } — pins one shot
  setCinema: (cinema) => set({ cinema, cinemaShot: null }),
  setCinemaShot: (cinemaShot) => set({ cinemaShot }),
  nearScreen: null, // { kind: 'desk'|'services'|'feed', id, label }
  screenOpen: false,

  setMode: (mode) => {
    try { localStorage.setItem(MODE_LS, mode); } catch { /* private window */ }
    const L = get().layout;
    set({ mode, agents: agentsFor(get().team, L, mode === 'live'), feed: [], services: {}, issues: {}, selected: null, profile: null, codexSeen: false });
  },
  setConn: (conn) => set({ conn }),
  // The project has a picture office (or changed it): the plan, and everyone's place in it, are made again.
  setScene: (scene) => {
    setCast(scene?.cast);
    const L = planFor(get().team, scene);
    set({ scene, layout: L, agents: agentsFor(get().team, L, get().mode === 'live'), selected: null, profile: null, boss: false });
  },
  setThemeMode: (themeMode) => set({ themeMode, timeOffsetH: 0 }),
  setTimeOffset: (timeOffsetH) => set({ timeOffsetH }),
  toggleMute: () => set({ muted: !get().muted }),
  setAnswerSound: (answerSound) => { try { localStorage.setItem(ANSWER_LS, answerSound ? '1' : '0'); } catch { /* private window */ } set({ answerSound }); },
  select: (id) => set({ selected: get().selected === id ? null : id }),
  // where there is a chat with the manager (hasChat), a click on him opens it. Where the server also keeps the topics
  // (hasTopics), there is one with everyone: it opens on the list of topics, or stays where it is when it is open already.
  hasChat: false, hasTopics: false, chatOpen: false, chatCall: 0,
  chatWith: 'manager', chatTopic: null, // null: the list · 'new' · the topic's id
  chatNews: false, // an answer or a report came into that chat and was not on the screen yet
  logMin: wasMin(() => localStorage), // the running log is only a bar under the office, on this device
  toggleLog: () => { const logMin = !get().logMin; keepMin(() => localStorage, logMin); set({ logMin }); },
  chatBusy: false, // he is working on an answer
  openChat: (id = 'manager') => set((s) => ({ chatOpen: true, chatCall: s.chatCall + 1, chatWith: id, chatTopic: s.chatOpen && s.chatWith === id ? s.chatTopic : null, profile: null, dept: null })),
  closeChat: () => set({ chatOpen: false }),
  openProfile: (id) => (id === 'manager' && get().hasChat ? get().openChat() : set({ profile: get().agents[id] ? id : null, dept: null })),
  openDept: (dept) => set({ dept, deptTool: null, profile: null }),
  closeProfile: () => set({ profile: null }),
  setActions: (list) => set({ actions: (Array.isArray(list) ? list : []).filter((a) => a && typeof a.id === 'string' && typeof a.label === 'string') }),
  setBoss: (boss) => set({ boss, screenOpen: false, nearScreen: null, selected: null, profile: null }),
  setBossName: (bossName) => { try { localStorage.setItem('agent-office-boss', bossName); } catch {} set({ bossName }); },
  setNearScreen: (nearScreen) => set({ nearScreen, ...(nearScreen ? {} : { screenOpen: false }) }),
  setScreenOpen: (screenOpen) => set({ screenOpen }),

  // The team changed (the server, the config, or a new agent appeared): rooms are only added
  setTeam: (incoming, { spawnAtEntrance = true, replace = false } = {}) => {
    if (replace) {
      // first load: the team becomes exactly the project's (the default roles are dropped)
      const team = normTeam(incoming.filter((r) => r.id !== 'manager'));
      const same = team.map((r) => r.id).join() === get().team.map((r) => r.id).join();
      if (same) { set({ team: get().team.map((c) => ({ ...c, ...team.find((t) => t.id === c.id) })) }); return; }
      const L = planFor(team, get().scene);
      set({ team, layout: L, agents: agentsFor(team, L, get().mode === 'live'), services: {}, issues: {}, selected: null, profile: null });
      return;
    }
    const cur = get().team;
    const add = normTeam(incoming.filter((r) => r.id !== 'manager' && !cur.some((c) => c.id === r.id)));
    const updated = cur.map((c) => { const n = incoming.find((r) => r.id === c.id); return n ? { ...c, ...normTeam([n])[0] } : c; });
    if (!add.length && JSON.stringify(updated) === JSON.stringify(cur)) return;
    const team = [...updated, ...add];
    const L = planFor(team, get().scene);
    const agents = { ...get().agents };
    let n = Object.keys(agents).length;
    for (const r of add) {
      agents[r.id] = makeAgent({ ...r, spawn: spawnAtEntrance ? (L.spawn ? L.spawn(n) : [1, 10 + (n % 2)]) : undefined }, L, n++, true);
    }
    // those whose room name or colour changed
    for (const r of updated) if (agents[r.id]) agents[r.id] = { ...agents[r.id], title: r.name, color: r.color, kind: r.kind, deskId: L.desks[r.id] ? r.id : agents[r.id].deskId };
    set({ team, layout: L, agents });
    // new staff come in through the door and go to their room
    for (const r of add) {
      get().say(r.id, tr("Hi! I'm {name} 👋", { name: personName(r.id) }), 3500, 'ok');
      get().log(r.id, tr('Joined the team: {name}', { name: r.name }));
      setTimeout(() => get().goToDesk(r.id, { state: 'idle' }), 600);
    }
  },

  // An unknown agent appeared: add it to the team (the building grows)
  ensureAgent: (id) => {
    if (!id) return null;
    if (!get().agents[id]) get().setTeam([...get().team, { id }]);
    return get().agents[id];
  },

  patch: (id, p) => set((s) => (s.agents[id] ? { agents: { ...s.agents, [id]: { ...s.agents[id], ...p } } } : s)),
  isPanicking: (id) => { const a = get().agents[id]; return !!a?.alarm && a.alarm.until > Date.now(); },

  goTo: (id, cell, after = { state: 'idle' }, force = false) => {
    const a = get().agents[id];
    const pos = positions[id];
    if (!a || !pos) return;
    if (!force && a.down) return;
    if (!force && get().isPanicking(id)) { get().patch(id, { resume: { cell, after } }); return; }
    const L = get().layout;
    const path = L.findPath ? L.findPath([pos.x, pos.z], cell) : findPath(L, [pos.x, pos.z], cell);
    get().patch(id, { path, pathId: a.pathId + 1, state: 'walking', after });
  },
  goToDesk: (id, after = { state: 'working' }) => {
    const a = get().agents[id];
    const d = a && get().layout.desks[a.deskId];
    if (d) get().goTo(id, d.seat, { face: 'desk', ...after });
  },
  goToLounge: (id, after = { state: 'idle' }) => {
    const a = get().agents[id];
    if (!a) return;
    const spots = get().layout.lounge.spots;
    get().goTo(id, spots[a.index % spots.length], after);
  },
  arrived: (id) => {
    const a = get().agents[id];
    if (a) get().patch(id, { path: [], state: a.after?.state ?? 'idle', after: null });
  },
  setState: (id, state) => {
    const a = get().agents[id];
    if (!a || a.down) return;
    if (get().isPanicking(id)) { get().patch(id, { calmState: state }); return; }
    if (a.state === 'walking') get().patch(id, { after: { ...a.after, state } });
    else get().patch(id, { state });
  },

  say: (id, text, ms = 3500, kind = '') => get().patch(id, { bubble: text, bubbleUntil: Date.now() + ms, bubbleKind: kind }),

  // level: an old name ('info'|'warn'|'error') or a level ('minor'…'critical'). With a key, identical lines are grouped into one entry.
  log: (id, text, level = 'info', source = '', { key = null, count = null } = {}) => {
    const time = stamp();
    const severity = LEVELS.includes(level) ? level : level === 'error' ? 'moderate' : level === 'warn' ? 'minor' : 'info';
    set((s) => {
      const a = s.agents[id];
      if (!a) return s;
      const entry = { time, text, level: severity, severity, source, key, count: count ?? 1 };
      const merge = (list, extra) => {
        if (key) {
          const i = list.findIndex((e) => e.key === key);
          if (i >= 0) {
            const old = list[i];
            const upd = { ...old, ...entry, ...extra, count: count ?? old.count + 1, severity: maxSev(old.severity, severity) };
            upd.level = upd.severity;
            return [upd, ...list.slice(0, i), ...list.slice(i + 1)];
          }
        }
        return [{ ...entry, ...extra }, ...list];
      };
      return {
        agents: { ...s.agents, [id]: { ...a, log: merge(a.log).slice(0, 60) } },
        feed: merge(s.feed, { who: a.name, color: a.color, agent: id }).slice(0, 120),
      };
    });
  },

  // ---------- Failures ----------
  // alert: a problem of any level. Panic (the jump, the siren, red) only from the threshold in the settings.
  alert: (id, severity, text, source = '', { key = null, count = null, kind = 'log' } = {}) => {
    if (!severity || severity === 'info') { get().log(id, text, 'info', source, { key, count }); return; }
    get().ensureAgent(id);
    const s = get();
    const a = s.agents[id];
    if (!a) return;
    const k = key || `${id}|${source}|${normalize(text)}`;
    const prev = s.issues[k];
    const issue = {
      key: k, agent: id, text, source, kind,
      severity: prev ? maxSev(prev.severity, severity) : severity,
      count: count ?? (prev ? prev.count + 1 : 1),
      lastAt: Date.now(), firstAt: prev?.firstAt ?? Date.now(),
    };
    set({ issues: { ...s.issues, [k]: issue } });
    s.log(id, text, issue.severity, source, { key: k, count: issue.count });
    if (!prev) s.patch(id, { errors: a.errors + 1 }); // not a repeat: a new problem
    get().recomputeSev(id);

    const st = get().settings;
    const panicNow = atLeast(issue.severity, st.panicAt);
    // a repeated (grouped) line does not make them jump every time: only a new error or a raised level does
    const fresh = !prev || rank(issue.severity) > rank(prev.severity) || Date.now() - prev.lastAt > 30_000;
    if (panicNow && fresh) get().startPanic(id, text, issue.severity);
    else if (fresh && st.colorMode === 'status') get().say(id, `${issue.severity === 'minor' ? '⚠' : '❗'} ${text}`, 3500, `sev-${issue.severity}`);
    if (fresh && !get().muted && atLeast(issue.severity, st.sound)) alarmSound(issue.severity);
  },
  // the old API: panic(id, text) → at least the level of the panic threshold
  panic: (id, text, source = '') => get().alert(id, maxSev('major', get().settings.panicAt), text, source),

  startPanic: (id, text, severity) => {
    const s = get();
    const a = s.agents[id];
    if (!a) return;
    const was = s.isPanicking(id);
    const calmState = was ? a.calmState : (a.state === 'walking' ? (a.after?.state ?? 'idle') : a.state);
    const resume = was ? a.resume : (a.state === 'walking' && a.path.length ? { cell: a.path[a.path.length - 1], after: a.after } : null);
    const ms = severity === 'critical' ? PANIC_MS + 3000 : PANIC_MS;
    s.patch(id, {
      alarm: { until: Date.now() + ms, text, severity },
      calmState: a.down ? 'down' : calmState,
      resume,
      ...(a.down ? {} : { state: 'panic', path: [] }),
    });
    s.say(id, `${severity === 'critical' ? '🚨' : '🔥'} ${text}`, 5000, `sev-${severity}`);
    clearTimeout(calmTimers[id]);
    calmTimers[id] = setTimeout(() => get().calm(id), ms + 50);
  },

  // an agent's current level: the highest of its active problems and its services
  recomputeSev: (id) => {
    const a = get().agents[id];
    if (!a) return;
    let sev = 'info';
    for (const is of Object.values(get().issues)) if (is.agent === id) sev = maxSev(sev, is.severity);
    for (const sv of Object.values(get().services)) if (sv.agent === id) sev = maxSev(sev, sv.severity ?? 'info');
    if (sev !== a.sev) get().patch(id, { sev });
  },

  // slow decay: after 2 quiet minutes, one step every 20 seconds
  decayTick: () => {
    const now = Date.now();
    const issues = { ...get().issues };
    const touched = new Set();
    let changed = false;
    for (const [k, is] of Object.entries(issues)) {
      if (is.kind !== 'log') continue;
      const quiet = now - is.lastAt;
      if (quiet < QUIET_MS) continue;
      const steps = Math.floor((quiet - QUIET_MS) / DECAY_STEP_MS) + 1;
      const target = LEVELS[Math.max(0, rank(is.peak ?? is.severity) - steps)];
      if (target === 'info') { delete issues[k]; changed = true; touched.add(is.agent); }
      else if (target !== is.severity) { issues[k] = { ...is, peak: is.peak ?? is.severity, severity: target }; changed = true; touched.add(is.agent); }
    }
    if (changed) { set({ issues }); for (const id of touched) get().recomputeSev(id); }
  },
  clearIssues: (id) => {
    const issues = Object.fromEntries(Object.entries(get().issues).filter(([, is]) => is.agent !== id));
    set({ issues });
    get().patch(id, { errors: 0 });
    get().recomputeSev(id);
  },

  calm: (id) => {
    const a = get().agents[id];
    if (!a || !a.alarm || a.alarm.until > Date.now()) return;
    get().patch(id, { alarm: null });
    if (a.down) return;
    if (a.resume) {
      get().patch(id, { resume: null, state: 'idle' });
      get().goTo(id, a.resume.cell, a.resume.after);
    } else {
      get().patch(id, { state: a.calmState === 'panic' ? 'idle' : a.calmState });
    }
  },
  clearErrors: (id) => get().clearIssues(id),

  setService: (ev) => {
    const id = ev.agent || 'devops';
    get().ensureAgent(id);
    const prev = get().services[ev.id];
    // old servers send no severity: it is worked out from the state
    const severity = ev.severity ?? serviceSeverity(ev.state, { restarts: ev.restarts ?? 0, exitCode: ev.exitCode ?? (ev.state === 'down' ? 1 : null) });
    set({ services: { ...get().services, [ev.id]: { ...ev, agent: id, severity, at: Date.now() } } });
    const icon = ev.kind === 'docker' ? '🐳' : ev.kind === 'terminal' ? '⌨' : '📄';
    if (!prev || prev.state !== ev.state || prev.severity !== severity) {
      const text = `${icon} ${ev.name}: ${ev.state}${ev.detail ? ` (${ev.detail})` : ''}`;
      get().log(id, text, severity, ev.name);
      if (rank(severity) > 0 && !get().muted && atLeast(severity, get().settings.sound) && rank(severity) > rank(prev?.severity ?? 'info')) alarmSound(severity);
    }
    get().recomputeSev(id);
    get().recomputeDown(id, ev);
  },
  recomputeDown: (id, trigger) => {
    // only a service failure at or above the panic threshold sends them to the lounge
    const panicAt = get().settings.panicAt;
    const bad = Object.values(get().services)
      .filter((sv) => sv.agent === id && BAD.has(sv.state) && atLeast(sv.severity ?? 'major', panicAt))
      .sort((x, y) => rank(y.severity) - rank(x.severity));
    const a = get().agents[id];
    if (!a) return;
    if (bad.length && !a.down) {
      const sv = bad[0];
      const why = sv.state === 'unhealthy' ? tr('is unhealthy') : sv.state === 'restarting' ? tr('keeps crashing') : tr('went down');
      get().patch(id, { down: { service: sv.name, reason: why, severity: sv.severity }, alarm: null, path: [], resume: null });
      get().say(id, `💥 ${sv.name} ${why}`, 6000, `sev-${sv.severity ?? 'major'}`);
      const seats = get().layout.lounge.couchSeats;
      get().goTo(id, seats[a.index % seats.length], { face: 'desk', state: 'down' }, true);
    } else if (!bad.length && a.down) {
      get().patch(id, { down: null });
      get().say(id, tr('✅ {name} is back', { name: trigger?.name ?? tr('service') }), 4000, 'ok');
      get().goToDesk(id, { state: get().mode === 'sim' ? 'working' : 'idle' });
    } else if (bad.length && a.down && a.down.service !== bad[0].name) {
      get().patch(id, { down: { ...a.down, service: bad[0].name, severity: bad[0].severity } });
    }
  },
}));

// the timer of the slow decay
setInterval(() => useOffice.getState().decayTick(), 5000);
