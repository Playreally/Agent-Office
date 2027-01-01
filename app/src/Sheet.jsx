// The pieces every sheet of the bar is made of.
import { useEffect, useState } from 'react';
import { useManage } from './manage.js';
import { tr } from './text.js';

export function Sheet({ title, sub, dirty, split, children }) {
  const close = useManage((s) => s.close);
  const [asking, setAsking] = useState(false);
  const leave = () => (dirty ? setAsking(true) : close());
  useEffect(() => { if (!dirty) setAsking(false); }, [dirty]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') leave(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className="card-veil" onClick={() => { if (!dirty) close(); }}>
      <section className="card sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>
          {asking
            ? <span className="sheet-ask">{tr('Not saved.')} <button type="button" className="card-btn" onClick={close}>{tr('Discard')}</button><button type="button" className="card-btn main" onClick={() => setAsking(false)}>{tr('Keep editing')}</button></span>
            : <button type="button" className="card-x" onClick={leave} aria-label={tr('Close')}>×</button>}
        </header>
        {split ? children : <div className="sheet-body">{children}</div>}
      </section>
    </div>
  );
}

export function Field({ label, hint, wide, children }) {
  return (
    <label className={`fld ${wide ? 'wide' : ''}`}>
      <span className="fld-l">{label}</span>
      {children}
      {hint && <span className="card-hint">{hint}</span>}
    </label>
  );
}

// a few choices side by side; the first is usually "the default"
export function Pick({ label, hint, value, options, onChange }) {
  return (
    <div className="fld" role="group" aria-label={label}>
      <span className="fld-l">{label}</span>
      <div className="pick">
        {options.map(([v, l]) => <button key={v} type="button" className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
      </div>
      {hint && <span className="card-hint">{hint}</span>}
    </div>
  );
}

// `said`: what the last save answered, for a form that is opened again right after it (a saved form starts over
// from what the server now has)
export function useSave(said = null) {
  const change = useManage((s) => s.change);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(said); // { text, bad, url }
  const save = async (kind, body) => {
    setBusy(true); setNote(null);
    try {
      const r = await change(kind, body);
      const done = r.unchanged ? { text: tr('Nothing changed.') }
        : { text: r.applied === false ? tr('Saved, but the office has not taken it yet. It will with the next change.') : tr('Saved. It holds from the next task.'), url: r.commit?.url };
      setNote(done);
      return { ...r, note: done };
    } catch (e) { setNote({ text: e.message, bad: true }); return null; } finally { setBusy(false); }
  };
  return { busy, note, setNote, save };
}
export const Note = ({ note }) => (note ? (
  <span className={`sheet-note ${note.bad ? 'bad' : ''}`} role={note.bad ? 'alert' : 'status'}>
    {note.text}{note.url && <> <a href={note.url} target="_blank" rel="noopener noreferrer">{tr('See the change')} ↗</a></>}
  </span>
) : null);
