// Buttons a project puts in the office. Each one runs one Node script of that project:
//
//   .agent-office.json
//   "actions": [{ "id": "restart", "label": "Update and restart", "script": "hq.mjs", "args": ["restart"], "restarts": true }]
//
// What keeps this narrow:
//   - only a script inside the project folder, run with this same Node, never through a shell;
//   - the request names an action by its id and carries nothing else: what runs is decided by the file alone;
//   - only a page opened from this computer reaches the server at all (origin.mjs).
// `restarts: true` tells the page that the action stops and starts the office, so it waits and reloads.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const SCRIPT = /\.(mjs|cjs|js)$/i;

// The valid actions of a config, each with the script's full path. An entry that breaks a rule is left out.
export function readActions(projectDir, config) {
  const root = path.resolve(projectDir);
  const out = [];
  for (const a of Array.isArray(config?.actions) ? config.actions : []) {
    if (!a || typeof a !== 'object' || !ID.test(String(a.id ?? '')) || out.some((o) => o.id === a.id)) continue;
    const label = typeof a.label === 'string' ? a.label.trim().slice(0, 40) : '';
    if (!label || typeof a.script !== 'string' || !SCRIPT.test(a.script) || path.isAbsolute(a.script)) continue;
    const file = path.resolve(root, a.script);
    if (!file.startsWith(root + path.sep)) continue; // climbs out of the project
    const args = Array.isArray(a.args) ? a.args : [];
    if (args.length > 12 || args.some((x) => typeof x !== 'string' || x.length > 200)) continue;
    out.push({ id: a.id, label, file, args, restarts: a.restarts === true });
  }
  return out;
}

// What the page is told: never the script or its arguments.
export const publicActions = (projectDir, config) =>
  readActions(projectDir, config).map(({ id, label, restarts }) => ({ id, label, restarts }));

// Starts the action's script and does not wait for it: it may stop this very server.
export function runAction(projectDir, config, id) {
  const action = readActions(projectDir, config).find((a) => a.id === id);
  if (!action) return { ok: false, status: 404, error: 'No such action in this project.' };
  if (!fs.existsSync(action.file)) return { ok: false, status: 404, error: `The script of "${action.label}" is not in the project.` };
  try {
    const child = spawn(process.execPath, [action.file, ...action.args], { cwd: path.resolve(projectDir), detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => {});
    child.unref();
    return { ok: true, status: 202, id: action.id, restarts: action.restarts };
  } catch (e) {
    return { ok: false, status: 500, error: `Could not start "${action.label}": ${e.message}` };
  }
}
