#!/usr/bin/env node
// The Agent Office server:
//  - POST /event      takes events from the hooks, run.mjs and the watchers (one or an array)
//  - GET  /events     the SSE stream to the browser
//  - GET  /           the built 3D office (the ui/ folder)
//  - GET  /premium/   the premium office (ui-premium/); /models/ are the models built on the user's own computer
//  - GET  /scene/     the project's own picture office, when it has one (scene.mjs)
//  - GET  /health     its state
// It also watches Docker containers and log files.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { UI_DIR, PREMIUM_UI_DIR, MODELS_DIR, premiumReady, loadConfig, resolveAgent, makeClassifier } from './common.mjs';
import { settingsFrom } from './severity.mjs';
import { PORTS, probe, writeState, clearState } from './net.mjs';
import { localHost, mayTalk, corsFor } from './origin.mjs';
import { publicActions, runAction } from './actions.mjs';
import { startDocker } from './watch-docker.mjs';
import { startFiles } from './watch-files.mjs';
import { computeTeam, signature } from './team.mjs';
import { sceneDir, sceneInfo, sceneFile } from './scene.mjs';

const project = process.env.AGENT_OFFICE_PROJECT || process.cwd();
const config = loadConfig(project); // updated in place when the file changes
let team = computeTeam(project, config);
let scene = sceneInfo(project, config); // { path, stamp } when the project draws its own office
const sev = makeClassifier(config); // error levels and repeats
const clients = new Set();
const services = new Map(); // id -> the latest Service event
const recentLogs = []; // the latest logs, for a browser that has just connected

function broadcast(ev) {
  if (ev.hook === 'Service') services.set(ev.id, ev);
  if (ev.hook === 'Log') { recentLogs.push(ev); if (recentLogs.length > 40) recentLogs.shift(); }
  const data = `data: ${JSON.stringify(ev)}\n\n`;
  for (const c of clients) c.write(data);
}

const status = { docker: 'off', logs: 0 };
let listening = { port: null, host: null, urls: [], tried: [] };
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gltf': 'model/gltf+json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
};
// The endpoints that carry what the agents do. Only this computer's own pages may use them (origin.mjs).
const DATA = new Set(['/event', '/events', '/team', '/health']);

function sendFile(res, file) {
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

function serveStatic(req, res) {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  // the user's own converted models (premium); a missing file is a plain 404
  if (url.startsWith('/models/')) {
    const file = path.normalize(path.join(MODELS_DIR, url.slice('/models/'.length)));
    if (!file.startsWith(MODELS_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    sendFile(res, file);
    return;
  }
  // the project's own picture office: descriptions and pictures of its scene folder, nothing else
  if (url.startsWith('/scene/')) {
    const found = sceneFile(sceneDir(project, config), url.slice('/scene/'.length));
    if (!found) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': found.type });
    fs.createReadStream(found.file).pipe(res);
    return;
  }
  if (url === '/premium' || url.startsWith('/premium/')) {
    if (!premiumReady()) {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
        .end('The premium office is not built yet. In Claude Code run: /agent-office:premium <folder of your Synty POLYGON Office pack>');
      return;
    }
    let file = path.normalize(path.join(PREMIUM_UI_DIR, url.slice('/premium'.length) || '/'));
    if (!file.startsWith(PREMIUM_UI_DIR)) { res.writeHead(403).end(); return; }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PREMIUM_UI_DIR, 'index.html');
    sendFile(res, file);
    return;
  }
  let file = path.normalize(path.join(UI_DIR, url === '/' ? 'index.html' : url));
  if (!file.startsWith(UI_DIR)) { res.writeHead(403).end(); return; }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(UI_DIR, 'index.html');
  if (!fs.existsSync(file)) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
      .end('UI is not built. Run: cd app && npm install && npm run build');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

function handler(req, res) {
  // A page of another website, or a name that only resolves to this computer, gets nothing (see origin.mjs).
  const data = req.method !== 'GET' || DATA.has(String(req.url).split('?')[0]);
  if (!localHost(req.headers.host) || (data && !mayTalk(req.headers))) {
    res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' })
      .end('Agent Office answers only pages opened from this computer.');
    return;
  }
  const CORS = corsFor(req.headers);

  if (req.method === 'OPTIONS') { res.writeHead(204, CORS).end(); return; }

  if (req.method === 'POST' && req.url === '/event') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 256_000) req.destroy(); });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body);
        for (const ev of Array.isArray(parsed) ? parsed : [parsed]) if (ev && ev.hook) broadcast(ev);
        if (process.env.AGENT_OFFICE_DEBUG) console.log(body);
      } catch {}
      res.writeHead(204, CORS).end();
    });
    return;
  }

  // A button of the project (.agent-office.json "actions"): the request names it, the file decides what runs.
  const action = req.method === 'POST' && /^\/action\/([a-z0-9-]+)$/.exec(String(req.url).split('?')[0]);
  if (action) {
    const r = runAction(project, config, action[1]);
    console.log(`Action ${action[1]}: ${r.ok ? 'started' : r.error}`);
    res.writeHead(r.status, { ...CORS, 'content-type': 'application/json' }).end(JSON.stringify(r));
    return;
  }

  if (req.url === '/events') {
    res.writeHead(200, { ...CORS, 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    res.write(`data: ${JSON.stringify({ hook: 'Snapshot', services: [...services.values()], logs: recentLogs, project: path.basename(project), team, severity: settingsFrom(config), actions: publicActions(project, config), scene })}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (req.url === '/team') {
    res.writeHead(200, { ...CORS, 'content-type': 'application/json' }).end(JSON.stringify({ team, project: path.basename(project), severity: settingsFrom(config), actions: publicActions(project, config), scene }));
    return;
  }

  if (req.url === '/health') {
    res.writeHead(200, { ...CORS, 'content-type': 'application/json' }).end(JSON.stringify({
      name: 'agent-office', ok: true, pid: process.pid, project, clients: clients.size, docker: status.docker, logs: status.logs,
      config: config.file, services: services.size, port: listening.port, urls: listening.urls, tried: listening.tried,
      premium: premiumReady(), scene: !!scene,
    }));
    return;
  }

  if (req.method === 'GET') { serveStatic(req, res); return; }
  res.writeHead(404, CORS).end();
}

// ---------- Choosing the port and the address ----------
// It listens on 127.0.0.1 (reachable from this computer only). If the port is taken (EADDRINUSE)
// or reserved by Windows (EACCES), it moves to the next port.
// If IPv4 does not work: IPv6 [::1]. If neither: a free port given by the system.
function tryListen(port, host) {
  return new Promise((resolve) => {
    const srv = http.createServer(handler);
    const onErr = (e) => resolve({ ok: false, code: e.code, message: e.message });
    srv.once('error', onErr);
    srv.listen(port, host, () => { srv.off('error', onErr); resolve({ ok: true, srv, port: srv.address().port }); });
  });
}

async function listen() {
  const tried = [];
  for (const port of [...PORTS, 0]) {
    for (const host of ['127.0.0.1', '::1']) {
      const r = await tryListen(port, host);
      if (r.ok) return { ...r, host, tried };
      tried.push(`${host}:${port} ${r.code}`);
      if (r.code === 'EADDRINUSE') {
        // is an Agent Office already running on this port?
        const other = await probe(`http://${host.includes(':') ? `[${host}]` : host}:${port}`);
        if (other) return { already: other, tried };
        break; // the next port
      }
      if (r.code === 'EACCES') break; // a reserved port (Windows Hyper-V/WSL): the next port
      // EADDRNOTAVAIL / EAFNOSUPPORT and others: try another host on this port
    }
  }
  return { failed: true, tried };
}

const result = await listen();
if (result.already) {
  console.log(`Agent Office already running at ${result.already.base} (pid ${result.already.pid}). Exiting.`);
  process.exit(0);
}
if (result.failed) {
  console.error(`Agent Office could not listen on any port:\n  ${result.tried.join('\n  ')}`);
  process.exit(1);
}
const { port, host } = result;
const hostUrl = host.includes(':') ? `[${host}]` : host;
listening = {
  port, host, tried: result.tried,
  urls: [`http://${hostUrl}:${port}`, `http://localhost:${port}`],
};
// Besides IPv4 it also listens on the IPv6 loopback (so it opens even when localhost goes to ::1)
if (host === '127.0.0.1') {
  const v6 = await tryListen(port, '::1');
  if (v6.ok) listening.urls.push(`http://[::1]:${port}`);
}
writeState({ pid: process.pid, port, host, urls: listening.urls, project, startedAt: new Date().toISOString() });
if (result.tried.length) console.log(`Skipped: ${result.tried.join(', ')}`);
console.log(`Agent Office: ${listening.urls[0]}  (also ${listening.urls.slice(1).join(', ')})  project: ${project}`);
{
  const resolve = (name) => resolveAgent(name, config, team);
  if (config.docker !== false) startDocker(config, broadcast, status, resolve, sev);
  startFiles(config, project, broadcast, status, resolve, sev);
}

setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 15_000);

// When .agent-office.json or .claude/agents changes: the team is read again and sent to the office (the building grows)
let sig = signature(project);
setInterval(() => {
  const now = signature(project);
  // a picture office that was changed (a new arrangement, another picture) is shown again by the open pages
  const drawn = sceneInfo(project, config);
  if (now === sig && drawn?.stamp === scene?.stamp) return;
  sig = now;
  const fresh = loadConfig(project);
  if (!('scene' in fresh)) delete config.scene; // taken out of the file: back to the drawn office
  Object.assign(config, fresh);
  sev.reload(config);
  scene = sceneInfo(project, config);
  broadcast({ hook: 'Settings', severity: settingsFrom(config), actions: publicActions(project, config), scene });
  const next = computeTeam(project, config);
  if (JSON.stringify(next) !== JSON.stringify(team)) {
    team = next;
    broadcast({ hook: 'Team', team });
    console.log(`Team changed: ${team.map((r) => r.id).join(', ')}`);
  }
}, 2000);
const bye = () => { clearState(process.pid); process.exit(0); };
process.on('SIGTERM', bye);
process.on('SIGINT', bye);
