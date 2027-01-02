// Speaking instead of typing, in every message box. What is heard is added to what is written, while you speak; it is
// never sent by itself. Typing, sending, closing the box or leaving it stops the microphone, and nothing comes later.
// Where the browser has no speech recognition there is no button.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { dictate } from './dictate.js';
import { tr } from './text.js';

const Recognition = globalThis.isSecureContext ? globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition : undefined;
const LANGS = [['he-IL', 'עברית'], ['en-US', 'English']];
const KEY = 'agent-office-speech-lang';
const kept = () => { try { const l = localStorage.getItem(KEY); return LANGS.some(([k]) => k === l) ? l : LANGS[0][0]; } catch { return LANGS[0][0]; } };
let current = null; // one microphone: starting it in one box ends it in another

// `text`, `onText`: the box's text and how to change it. `busy`: it is being sent.
export function useMic(text, onText, busy) {
  const [on, setOn] = useState(false);
  const [error, setError] = useState('');
  const [lang, setLang] = useState(kept);
  const run = useRef(null);
  const wrote = useRef(null); // what was put in the box last; anything else there was typed
  const button = useRef(null);
  const write = useRef(onText); write.current = onText;
  const cancel = () => run.current?.cancel();

  const start = () => {
    current?.cancel(); setError(''); setLang(kept());
    wrote.current = text;
    let mine = null, ended = false; // it may end before it has begun
    mine = dictate({
      Recognition, lang: kept, text, phone: matchMedia('(pointer: coarse)').matches,
      onText: (t) => { wrote.current = t; write.current(t); },
      onEnd: (problem) => { ended = true; if (mine && run.current === mine) run.current = null; if (mine && current === mine) current = null; setOn(false); setError(problem); },
    });
    if (!ended) { run.current = current = mine; setOn(true); }
  };
  useLayoutEffect(() => {
    if (!run.current) return;
    if (text !== wrote.current) { cancel(); return; }
    requestAnimationFrame(() => { const b = button.current?.closest('form, .give-box')?.querySelector('textarea'); if (b) b.scrollTop = b.scrollHeight; });
  }, [text]);
  useLayoutEffect(() => { if (busy) cancel(); }, [busy]);
  useLayoutEffect(() => cancel, []);
  useEffect(() => {
    if (!on) return undefined;
    const away = () => { if (document.hidden) cancel(); };
    document.addEventListener('visibilitychange', away);
    // a closed chat or form is only hidden: its button has no size then
    const size = new ResizeObserver(() => { if (!button.current?.getClientRects().length) cancel(); });
    if (button.current) size.observe(button.current);
    return () => { document.removeEventListener('visibilitychange', away); size.disconnect(); };
  }, [on]);
  return {
    on, error, lang, button,
    toggle: () => { if (on) { setOn(false); run.current?.stop(); } else start(); },
    speak: (l) => { try { localStorage.setItem(KEY, l); } catch { /* private window */ } setLang(l); run.current?.again(); },
  };
}

export function MicButton({ mic, disabled }) {
  if (!Recognition) return null;
  const label = mic.on ? tr('Stop listening') : tr('Speak instead of typing');
  return (
    <button ref={mic.button} type="button" className={mic.on ? 'attach mic on' : 'attach mic'} disabled={disabled} aria-pressed={mic.on} title={label} aria-label={label} onClick={mic.toggle}>
      {mic.on
        ? <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3" /></svg>
        : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-5a3.5 3.5 0 0 0-7 0v5A3.5 3.5 0 0 0 12 15zM5 11.5a7 7 0 0 0 14 0M12 18.5V22" /></svg>}
    </button>
  );
}

// that it listens and in which language, or what went wrong
export function MicLine({ mic }) {
  if (mic.on) {
    return (
      <div className="mic-line"><i className="mic-dot" /><span role="status">{tr('Listening…')}</span>
        <div className="pick" role="group" aria-label={tr('Language')}>{LANGS.map(([k, name]) => <button key={k} type="button" className={mic.lang === k ? 'on' : ''} aria-pressed={mic.lang === k} onClick={() => { if (mic.lang !== k) mic.speak(k); }}>{name}</button>)}</div>
      </div>
    );
  }
  return mic.error ? <p className="task-error" role="alert">{mic.error}</p> : null;
}
