// Shared settings and helpers (Node's own modules only, no package needed).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const UI_DIR = path.join(HERE, '..', 'ui');
// Premium office: its UI ships with the plugin; its 3D models are built on the user's own machine
// from their own Synty POLYGON Office pack (/agent-office:premium) and never leave it.
export const PREMIUM_UI_DIR = path.join(HERE, '..', 'ui-premium');
export const PREMIUM_DIR = process.env.AGENT_OFFICE_PREMIUM_DIR || path.join(os.homedir(), '.agent-office', 'premium');
export const MODELS_DIR = path.join(PREMIUM_DIR, 'models');
export const premiumReady = () => fs.existsSync(path.join(MODELS_DIR, 'manifest.json'));

// Guess the agent from a container's or a terminal's name
export function guessAgent(name = '') {
  const n = name.toLowerCase();
  if (/flutter|mobile|ios|android|dart|expo|react-?native/.test(n)) return 'mobile';
  if (/\bqa\b|e2e|cypress|playwright|selenium/.test(n)) return 'qa';
  if (/\bml\b|jupyter|notebook|train|mlflow|ray|spark/.test(n)) return 'data';
  if (/front|web|ui|client|next|nuxt|vite|react|vue|angular|svelte/.test(n)) return 'frontend';
  if (/nginx|traefik|caddy|haproxy|redis|kafka|rabbit|nats|prometheus|grafana|loki|jaeger|elastic|kibana|minio|vault|consul|runner|ci|cron/.test(n)) return 'devops';
  if (/api|back|server|svc|service|app|worker|db|postgres|mysql|maria|mongo|sql|django|flask|rails|spring|express|nest|fastapi|go|rust/.test(n)) return 'backend';
  return 'devops';
}

// A log line's level (the old API): info | warn | error. New code uses severityOf from severity.mjs.
import { severityOf, legacyLevel, compileRules, Repeats, classify } from './severity.mjs';
export function levelOf(line) {
  return legacyLevel(severityOf(line) ?? 'info');
}

// One classifier for the whole server: the project's rules and the count of repeats
export function makeClassifier(config) {
  const st = { compiled: compileRules(config?.severity?.rules), repeats: new Repeats() };
  return {
    reload(cfg) { st.compiled = compileRules(cfg?.severity?.rules); },
    line(source, text) { return classify(text, { source, compiled: st.compiled, repeats: st.repeats }); },
    get compiled() { return st.compiled; },
  };
}

// The project's config: <project>/.agent-office.json (optional)
export function loadConfig(projectDir) {
  const file = path.join(projectDir, '.agent-office.json');
  try {
    const c = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { file, containers: {}, ignoreContainers: [], logs: [], allContainers: false, docker: true, actions: [], ...c };
  } catch {
    return { file: null, containers: {}, ignoreContainers: [], logs: [], allContainers: false, docker: true, actions: [] };
  }
}

export { post, health, findServer, DEFAULT_PORT, RUN_DIR, LOG_FILE, STATE_FILE } from './net.mjs';

export const trim = (v, n = 300) => (typeof v === 'string' && v.length > n ? v.slice(0, n) + '…' : v);

// Tie a name to a role of the team: first the config, then a role inside the name, then by kind
export function resolveAgent(name, config, team) {
  if (config.containers?.[name]) return config.containers[name];
  const n = name.toLowerCase();
  // when a compose service's name is inside the container's name (shop-api-1 ⊃ api)
  const svc = Object.keys(config.containers || {}).sort((a, b) => b.length - a.length).find((k) => n.includes(k.toLowerCase()));
  if (svc) return config.containers[svc];
  const byId = team.find((r) => n.includes(r.id.toLowerCase()));
  if (byId) return byId.id;
  const kind = guessAgent(name);
  const byKind = team.find((r) => (r.kind || guessAgent(r.id)) === kind);
  if (byKind) return byKind.id;
  return team.find((r) => (r.kind || guessAgent(r.id)) === 'devops')?.id ?? team[0]?.id ?? 'devops';
}
