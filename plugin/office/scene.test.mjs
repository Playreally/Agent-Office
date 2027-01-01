import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sceneDir, sceneInfo, sceneFile } from './scene.mjs';

function project() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'office-scene-'));
  fs.mkdirSync(path.join(root, 'office', 'motion'), { recursive: true });
  fs.mkdirSync(path.join(root, 'office', 'tools'));
  fs.writeFileSync(path.join(root, 'office', 'scene.json'), '{}');
  fs.writeFileSync(path.join(root, 'office', 'shell.webp'), 'picture');
  fs.writeFileSync(path.join(root, 'office', 'motion', 'ann.webp'), 'picture');
  fs.writeFileSync(path.join(root, 'office', 'tools', 'build.py'), 'print(1)');
  fs.writeFileSync(path.join(root, 'office', '.hidden.json'), '{}');
  fs.writeFileSync(path.join(root, '.env'), 'TOKEN=1');
  fs.writeFileSync(path.join(root, 'secret.json'), '{}');
  return root;
}

test('the scene is a folder inside the project that holds a scene.json', () => {
  const root = project();
  assert.equal(sceneDir(root, { scene: 'office' }), path.join(root, 'office'));
  assert.equal(sceneDir(root, {}), null);
  assert.equal(sceneDir(root, { scene: 'nothing-here' }), null);
  assert.equal(sceneDir(root, { scene: '.' }), null); // not the project itself
  assert.equal(sceneDir(root, { scene: '..' }), null);
  assert.equal(sceneDir(root, { scene: path.join(root, 'office') }), null); // a path from the disk's root is not taken
  assert.equal(sceneDir(root, { scene: 7 }), null);
});

test('the page may read descriptions and pictures of the folder, and nothing else', () => {
  const root = project();
  const dir = sceneDir(root, { scene: 'office' });
  assert.deepEqual(sceneFile(dir, 'scene.json'), { file: path.join(dir, 'scene.json'), type: 'application/json' });
  assert.equal(sceneFile(dir, 'motion/ann.webp').type, 'image/webp');
  assert.equal(sceneFile(dir, 'tools/build.py'), null); // not a description or a picture
  assert.equal(sceneFile(dir, '.hidden.json'), null);
  assert.equal(sceneFile(dir, '../secret.json'), null);
  assert.equal(sceneFile(dir, '../.env'), null);
  assert.equal(sceneFile(dir, 'motion/../../secret.json'), null);
  assert.equal(sceneFile(dir, 'missing.webp'), null);
  assert.equal(sceneFile(dir, 'motion'), null);
  assert.equal(sceneFile(null, 'scene.json'), null);
});

test('a link that leads out of the folder is not followed', { skip: process.platform === 'win32' }, () => {
  const root = project();
  const dir = sceneDir(root, { scene: 'office' });
  fs.symlinkSync(path.join(root, 'secret.json'), path.join(dir, 'link.json'));
  assert.equal(sceneFile(dir, 'link.json'), null);
});

test('the stamp changes when a file of the scene does', () => {
  const root = project();
  const a = sceneInfo(root, { scene: 'office' });
  assert.equal(a.path, '/scene/');
  assert.match(a.stamp, /^[0-9a-f]{8}$/);
  assert.deepEqual(sceneInfo(root, { scene: 'office' }), a);
  fs.writeFileSync(path.join(root, 'office', 'arrangement.json'), '{"disabled":["desk"]}');
  assert.notEqual(sceneInfo(root, { scene: 'office' }).stamp, a.stamp);
  // what the page cannot read does not count
  const b = sceneInfo(root, { scene: 'office' });
  fs.writeFileSync(path.join(root, 'office', 'tools', 'build.py'), 'print(2)');
  assert.deepEqual(sceneInfo(root, { scene: 'office' }), b);
  assert.equal(sceneInfo(root, {}), null);
});
