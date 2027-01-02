// Talking to the server that runs the tasks (/hq/...).
import { learnLimits } from './Files.jsx';
import { tr } from './text.js';

export const api = (path, body) => ask(`/hq/tasks${path}`, body);
export async function ask(url, body) {
  const r = await fetch(url, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  if (r.status === 401) { location.assign('/hq/login'); throw new Error(tr('Sign in again.')); }
  if (!String(r.headers.get('content-type')).includes('application/json')) throw Object.assign(new Error(tr('No answer from the server.')), { status: r.status, none: r.ok || r.status === 404 });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status });
  learnLimits(j.files);
  return j;
}
