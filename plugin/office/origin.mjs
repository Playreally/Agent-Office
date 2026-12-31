// Who may talk to the office server.
//
// The server listens on loopback only, but a browser on this computer will carry a request from any website
// to 127.0.0.1. Without a check, a page open in another tab could read the event stream (the start of every
// prompt, commands, file paths) or post events of its own. So the server answers:
//   - only when it is addressed by a loopback name (Host): a name that merely resolves to 127.0.0.1
//     (DNS rebinding) is refused;
//   - a browser page only when that page itself was opened from this computer (Origin);
//   - never a cross-site request that names no Origin (a <script> or <img> on another site).
// Hooks, ctl, run.mjs and curl send neither Origin nor Sec-Fetch-Site, so nothing changes for them.
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

// Host header: 127.0.0.1, localhost or [::1], with or without a port.
export function localHost(host) {
  if (host === undefined || host === '') return true; // an HTTP/1.0 client without Host is not a browser
  const h = String(host).trim().toLowerCase();
  const name = h.startsWith('[') ? h.slice(0, h.indexOf(']') + 1) : h.split(':')[0];
  return LOOPBACK.has(name) && /^(:\d{1,5})?$/.test(h.slice(name.length));
}

// Origin header: a page served from this computer, on any port (the office itself, or the Vite dev server).
// "null" (a page opened from a file, a sandboxed frame) is refused: any website can produce it.
export function localOrigin(origin) {
  try {
    const u = new URL(origin);
    return (u.protocol === 'http:' || u.protocol === 'https:') && LOOPBACK.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

// The data endpoints (/event, /events, /team, /health): may this request use them?
export function mayTalk(headers = {}) {
  if (!localHost(headers.host)) return false;
  if (headers.origin !== undefined) return localOrigin(headers.origin);
  return String(headers['sec-fetch-site'] ?? '').toLowerCase() !== 'cross-site';
}

// CORS headers for the answer: only for a local page that asked from another local address
// (the dev server on :5173 talking to the office on :4777). Never a wildcard.
export function corsFor(headers = {}) {
  if (headers.origin === undefined || !localOrigin(headers.origin)) return {};
  return {
    'access-control-allow-origin': headers.origin,
    vary: 'Origin',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
  };
}
