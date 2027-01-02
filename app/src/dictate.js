// Speech to text with the browser's own recognition (Web Speech API). Here without React, so that it can be tested.
// Browsers differ: on a computer one session goes on and its results add up; on a phone a session is one utterance,
// whose results repeat each other (Android) or grow (iOS), and it ends after a silence. So on a phone each utterance is
// a session of its own, and the next one starts when it ends, until he stops.
import { tr } from './text.js';

export const join = (a, b) => (!a || !b || /\s$/.test(a) ? a + b : `${a} ${b}`);

// What a session has heard so far. `phone`: a result that continues the one before it takes its place.
export function heard(results, phone) {
  const parts = [];
  for (const r of Array.from(results)) {
    const t = r[0]?.transcript.trim();
    if (!t) continue;
    if (phone && parts.length && t.startsWith(parts.at(-1))) parts.pop();
    parts.push(t);
  }
  return parts.join(' ');
}

// After a pause a phone may begin its one result again, without what was said before: then that is kept.
const words = (s) => s.split(/\s+/).filter(Boolean);
export const beganAgain = (was, now) => words(was).length > 2 && words(now).length * 2 < words(was).length && words(was)[0] !== words(now)[0];

const problemOf = (code) => ({
  'not-allowed': tr('The microphone is blocked. Allow it for this site in the browser\'s settings, and try again.'),
  'service-not-allowed': tr('Speech recognition is off on this device. On an iPhone, turn on Dictation in the keyboard settings, and open the office in Safari itself.'),
  'audio-capture': tr('No microphone was found, or another app is using it.'),
  network: tr('Speech recognition did not answer. Check the connection, and try again.'),
  'language-not-supported': tr('This browser does not recognise speech in this language.'),
}[code] ?? tr('Speech recognition stopped. Try again.'));

// Starts listening at once. `text`: what is written already; `lang()`: asked at the start of each session;
// `onText(all of the text)`; `onEnd(what went wrong, or '')`: once.
// -> { stop: the last words still come, cancel: nothing comes any more, again: goes on in a new session }
export function dictate({ Recognition, lang, text, phone, onText, onEnd, silence = 30_000, last = 3000 }) {
  let before = text, said = '', session = null, wanted = true, over = false, any = false, sessions = 0, short = 0, timer;
  const end = (problem = '') => {
    if (over) return;
    over = true; clearTimeout(timer);
    try { session?.abort(); } catch { /* it has ended */ }
    onEnd(problem);
  };
  const stop = () => {
    if (over || !wanted) return;
    wanted = false; clearTimeout(timer);
    timer = setTimeout(end, last); // a browser that never says it has ended
    try { session.stop(); } catch { end(); }
  };
  // a forgotten microphone does not stay open
  const wait = () => { clearTimeout(timer); timer = setTimeout(() => (any ? stop() : end(tr('Nothing was heard.'))), silence); };
  const open = () => {
    const r = new Recognition(); const at = Date.now();
    session = r; sessions++;
    r.lang = lang(); r.interimResults = true; r.continuous = !phone; r.maxAlternatives = 1;
    r.onresult = (e) => {
      if (over || session !== r) return;
      const now = heard(e.results, phone);
      if (!now) return;
      any = true; if (wanted) wait();
      if (phone && beganAgain(said, now)) before = join(before, said);
      said = now; onText(join(before, said));
    };
    r.onerror = (e) => {
      if (over || session !== r || e.error === 'no-speech' || e.error === 'aborted') return; // these only end the session
      // some browsers want a click for every session: then it simply ends here
      end(!wanted || (sessions > 1 && e.error === 'not-allowed') ? '' : problemOf(e.error));
    };
    r.onend = () => {
      if (over || session !== r) return;
      before = join(before, said); said = '';
      short = Date.now() - at < 1000 ? short + 1 : 0;
      if (!wanted) end(); else if (short > 4) end(problemOf()); else open();
    };
    try { r.start(); } catch { end(problemOf()); }
  };
  wait(); open();
  return { stop, cancel: () => end(), again: () => { try { if (wanted) session.stop(); } catch { /* it has ended */ } } };
}
