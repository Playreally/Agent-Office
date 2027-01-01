// node --test plugin/office/team.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { computeTeam } from './team.mjs';

function project(agents = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-team-'));
  fs.mkdirSync(path.join(dir, '.claude', 'agents'), { recursive: true });
  for (const [id, description] of Object.entries(agents)) {
    fs.writeFileSync(path.join(dir, '.claude', 'agents', `${id}.md`), `---\nname: ${id}\ndescription: ${description}\n---\nBody.\n`);
  }
  return dir;
}

test('a team from the config keeps its own fields: description and links reach the page', () => {
  const links = [{ label: 'Open PRs', url: 'https://example.org/pulls' }];
  const team = computeTeam(project(), { team: [{ id: 'backend', name: 'Server', description: 'The API.', links }, 'devops'] });
  assert.deepEqual(team, [{ id: 'backend', name: 'Server', description: 'The API.', links }, { id: 'devops' }]);
});

test("a description the config does not give comes from the agent's own file", () => {
  const dir = project({ backend: 'Server work.', economy: 'The numbers.' });
  const team = computeTeam(dir, { team: [{ id: 'backend', description: 'From the config.' }, { id: 'economy', name: 'Economy' }, { id: 'qa' }] });
  assert.equal(team[0].description, 'From the config.'); // the config wins
  assert.equal(team[1].description, 'The numbers.');
  assert.equal('description' in team[2], false); // no file, nothing invented
});

test('the manager is never a team entry', () => {
  assert.deepEqual(computeTeam(project(), { team: ['manager', 'backend'] }).map((t) => t.id), ['backend']);
});
