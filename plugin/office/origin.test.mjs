// node --test plugin/office/origin.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { localHost, localOrigin, mayTalk, corsFor } from './origin.mjs';

test('Host: loopback names only, with or without a port', () => {
  for (const h of ['127.0.0.1:4777', 'localhost:4777', '[::1]:4777', '127.0.0.1', 'LOCALHOST:4790', undefined, '']) {
    assert.equal(localHost(h), true, String(h));
  }
  for (const h of ['evil.example:4777', '127.0.0.1.evil.example:4777', 'localhost.evil.example', '192.168.1.5:4777',
    '127.0.0.1:4777@evil.example', '[::1].evil.example', 'localhost:abc', '0.0.0.0:4777']) {
    assert.equal(localHost(h), false, h);
  }
});

test('Origin: pages served from this computer, on any port', () => {
  for (const o of ['http://127.0.0.1:4777', 'http://localhost:5173', 'http://[::1]:4777', 'https://localhost:5173']) {
    assert.equal(localOrigin(o), true, o);
  }
  for (const o of ['https://example.org', 'http://evil.example:4777', 'http://127.0.0.1.evil.example', 'null', '',
    'file://', 'chrome-extension://abcdef', 'http://localhost.evil.example']) {
    assert.equal(localOrigin(o), false, o);
  }
});

test('hooks, ctl and curl (no Origin, no Sec-Fetch-Site) may talk', () => {
  assert.equal(mayTalk({ host: '127.0.0.1:4777' }), true);
  assert.equal(mayTalk({ host: 'localhost:4777', 'content-type': 'application/json' }), true);
});

test('the office page itself and the dev server may talk', () => {
  assert.equal(mayTalk({ host: '127.0.0.1:4777', 'sec-fetch-site': 'same-origin' }), true); // EventSource from the office
  assert.equal(mayTalk({ host: '127.0.0.1:4777', origin: 'http://127.0.0.1:4777' }), true); // POST from the office
  assert.equal(mayTalk({ host: '127.0.0.1:4777', origin: 'http://localhost:5173', 'sec-fetch-site': 'cross-site' }), true);
});

test('another website may not: by Origin, by a script or image tag, or by a rebound name', () => {
  assert.equal(mayTalk({ host: '127.0.0.1:4777', origin: 'https://example.org' }), false);
  assert.equal(mayTalk({ host: '127.0.0.1:4777', origin: 'null' }), false);
  assert.equal(mayTalk({ host: '127.0.0.1:4777', 'sec-fetch-site': 'cross-site' }), false);
  assert.equal(mayTalk({ host: 'evil.example:4777' }), false);
  assert.equal(mayTalk({ host: 'evil.example:4777', origin: 'http://evil.example:4777', 'sec-fetch-site': 'same-origin' }), false);
});

test('CORS headers: the asking local origin, never a wildcard', () => {
  assert.deepEqual(corsFor({ host: '127.0.0.1:4777' }), {});
  assert.deepEqual(corsFor({ origin: 'https://example.org' }), {});
  const c = corsFor({ origin: 'http://localhost:5173' });
  assert.equal(c['access-control-allow-origin'], 'http://localhost:5173');
  assert.equal(c.vary, 'Origin');
});
