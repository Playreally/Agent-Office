import test from 'node:test';
import assert from 'node:assert/strict';
import { dictate, heard, join, beganAgain } from '../app/src/dictate.js';

const res = (...l) => l.map((t) => [{ transcript: t }]);
function setup(more = {}) {
  const all = []; const out = { text: null, ends: [] };
  class Recognition {
    constructor() { all.push(this); }
    start() { this.started = true; } stop() { this.stopped = true; } abort() { this.aborted = true; }
  }
  const run = dictate({ Recognition, lang: () => 'he-IL', text: '', phone: true, onText: (t) => { out.text = t; }, onEnd: (p) => out.ends.push(p), ...more });
  return { all, out, run, say: (...l) => all.at(-1).onresult({ results: res(...l) }) };
}

test('results that repeat each other on a phone are written once; on a computer they add up', () => {
  assert.equal(heard(res('שלום', 'שלום מה', 'שלום מה שלומך'), true), 'שלום מה שלומך');
  assert.equal(heard(res('שלום', 'שלום', ''), true), 'שלום');
  assert.equal(heard(res('כן', ' כן אבל לא'), false), 'כן כן אבל לא');
  assert.deepEqual([join('', 'a'), join('a', ''), join('a', 'b'), join('a\n', 'b')], ['a', 'a', 'a b', 'a\nb']);
  assert.equal(beganAgain('one two three four five', 'six'), true);
  assert.equal(beganAgain('one two three four five', 'one two'), false);
});

test('what is heard is added to what is written, over the silences, until it is stopped', () => {
  const { all, out, run, say } = setup({ text: 'כתבתי' });
  assert.deepEqual([all[0].lang, all[0].interimResults, all[0].continuous], ['he-IL', true, false]);
  say('אחת'); say('אחת שתיים'); assert.equal(out.text, 'כתבתי אחת שתיים');
  all[0].onerror({ error: 'no-speech' }); all[0].onend();
  assert.equal(all.length, 2); say('שלוש'); assert.equal(out.text, 'כתבתי אחת שתיים שלוש');
  run.stop(); assert.equal(all[1].stopped, true); assert.deepEqual(out.ends, []);
  say('שלוש ארבע'); all[1].onend(); // the last words come after the stop
  assert.equal(out.text, 'כתבתי אחת שתיים שלוש ארבע'); assert.deepEqual(out.ends, ['']); assert.equal(all.length, 2);
});

test('cancelled, nothing comes any more', () => {
  const { all, out, run, say } = setup();
  say('one'); run.cancel(); assert.equal(all[0].aborted, true);
  say('one two'); all[0].onend(); run.stop(); run.cancel();
  assert.equal(out.text, 'one'); assert.equal(all.length, 1); assert.deepEqual(out.ends, ['']);
});

test('a refused microphone is said once; a refused second session only ends it', () => {
  const a = setup(); a.all[0].onerror({ error: 'not-allowed' }); a.all[0].onend();
  assert.equal(a.out.ends.length, 1); assert.match(a.out.ends[0], /microphone is blocked/); assert.equal(a.all.length, 1);
  const b = setup(); b.say('one'); b.all[0].onend(); b.all[1].onerror({ error: 'not-allowed' }); assert.deepEqual(b.out.ends, ['']);
});

test('sessions that end at once do not go round for ever', () => {
  const { all, out } = setup();
  for (let i = 0; i < 20 && !out.ends.length; i++) all.at(-1).onend();
  assert.equal(all.length, 5); assert.match(out.ends[0], /Try again/);
});

test('a forgotten microphone closes, and so does one that never says it has ended', async () => {
  const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const a = setup({ silence: 10 }); await pause(40); assert.match(a.out.ends[0], /Nothing was heard/);
  const b = setup({ silence: 10, last: 10 }); b.say('one'); await pause(80); assert.deepEqual(b.out.ends, ['']); assert.equal(b.all[0].stopped, true);
});

test('another language starts a new session, and the text stays', () => {
  let l = 'he-IL'; const { all, out, run, say } = setup({ lang: () => l });
  say('שלום'); l = 'en-US'; run.again(); all[0].onend(); assert.equal(all[1].lang, 'en-US');
  say('hello'); assert.equal(out.text, 'שלום hello'); run.cancel();
});
