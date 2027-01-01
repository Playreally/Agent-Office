// node --test plugin/office/actions.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readActions, publicActions, runAction } from './actions.mjs';

const project = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ao-actions-'));
const ok = { id: 'restart', label: 'Update and restart', script: 'hq.mjs', args: ['restart', '--no-open'], restarts: true };

test('a valid action is kept, with its script inside the project', () => {
  const dir = project();
  const [a] = readActions(dir, { actions: [ok] });
  assert.equal(a.file, path.resolve(dir, 'hq.mjs'));
  assert.deepEqual([a.id, a.label, a.args, a.restarts], ['restart', 'Update and restart', ['restart', '--no-open'], true]);
});

test('the page is told the id and the label, never the script or its arguments', () => {
  assert.deepEqual(publicActions(project(), { actions: [ok] }), [{ id: 'restart', label: 'Update and restart', restarts: true }]);
});

test('an entry that breaks a rule is left out', () => {
  const dir = project();
  const bad = [
    { ...ok, script: '../outside.mjs' }, // climbs out of the project
    { ...ok, script: path.join(os.tmpdir(), 'abs.mjs') }, // absolute path
    { ...ok, script: 'run.cmd' }, // not a Node script
    { ...ok, script: 'sub/../../x.mjs' },
    { ...ok, id: 'Restart Now' }, // not a plain id
    { ...ok, id: '' },
    { ...ok, label: '   ' },
    { ...ok, args: ['a', 5] }, // arguments are text
    { ...ok, args: Array(13).fill('x') },
    { ...ok, args: ['x'.repeat(201)] },
    'restart',
    null,
  ];
  assert.deepEqual(readActions(dir, { actions: bad }), []);
  assert.deepEqual(readActions(dir, {}), []);
  assert.deepEqual(readActions(dir, { actions: 'restart' }), []);
});

test('the first of two actions with one id wins', () => {
  const list = readActions(project(), { actions: [ok, { ...ok, label: 'Another', script: 'other.mjs' }] });
  assert.deepEqual(list.map((a) => a.label), ['Update and restart']);
});

test('a script in a sub-folder of the project is fine', () => {
  const dir = project();
  assert.equal(readActions(dir, { actions: [{ ...ok, script: 'tools/do.mjs' }] })[0].file, path.resolve(dir, 'tools', 'do.mjs'));
});

test('running: an unknown id and a missing script are refused; a real script is started', async () => {
  const dir = project();
  assert.equal(runAction(dir, { actions: [ok] }, 'nope').status, 404);
  assert.equal(runAction(dir, { actions: [ok] }, 'restart').status, 404); // hq.mjs is not there
  const mark = path.join(dir, 'ran.txt');
  fs.writeFileSync(path.join(dir, 'hq.mjs'), `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(mark)}, process.argv.slice(2).join(' ') + '|' + process.cwd());`);
  const r = runAction(dir, { actions: [ok] }, 'restart');
  assert.deepEqual([r.ok, r.status, r.restarts], [true, 202, true]);
  for (let i = 0; i < 50 && !fs.existsSync(mark); i++) await new Promise((res) => setTimeout(res, 100));
  const [args, cwd] = fs.readFileSync(mark, 'utf8').split('|');
  assert.equal(args, 'restart --no-open');
  assert.equal(fs.realpathSync(cwd), fs.realpathSync(dir)); // it runs in the project folder
});
