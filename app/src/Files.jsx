// Files and pictures added to a message: chosen, pasted or dropped. They are sent to the server at once, and the message
// then names them. Only when the server takes files: its answers then say `files: { most, atOnce }`.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { tr } from './text.js';
import { pick, sizeOf, isPicture } from './files-rules.js';

const useLimits = create(() => ({ most: 0, atOnce: 0 }));
export const learnLimits = (f) => { if (f?.most > 0 && f.atOnce > 0 && f.most !== useLimits.getState().most) useLimits.setState({ most: f.most, atOnce: f.atOnce }); };

// A phone's own picture format is not read everywhere; a browser that can open it makes a JPEG of it.
async function readable(file) {
  if (!/^image\/hei[cf]$/.test(file.type) && !/\.hei[cf]$/i.test(file.name)) return file;
  try {
    const map = await createImageBitmap(file);
    const c = document.createElement('canvas'); c.width = map.width; c.height = map.height;
    c.getContext('2d').drawImage(map, 0, 0);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    return blob ? new File([blob], file.name.replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; } // this browser cannot open it either: it goes as it is
}
async function upload(file, signal) {
  const r = await fetch(`/hq/files?name=${encodeURIComponent(file.name)}`, { method: 'POST', headers: { 'content-type': file.type || 'application/octet-stream' }, body: file, signal });
  if (r.status === 401) throw new Error(tr('Sign in again.'));
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.file) throw new Error(j.error || `HTTP ${r.status}`);
  return j.file;
}

let n = 0;
export function useAttach() {
  const limits = useLimits();
  const [list, setList] = useState([]); // { key, name, size, url (a picture), file (when the server has it) }
  const [error, setError] = useState('');
  const now = useRef([]); const running = useRef(new Map());
  const set = (f) => { now.current = f(now.current); setList(now.current); };
  const forget = (x) => { running.current.get(x.key)?.abort(); running.current.delete(x.key); if (x.url) URL.revokeObjectURL(x.url); };
  useEffect(() => () => { now.current.forEach(forget); now.current = []; }, []);

  const on = limits.most > 0;
  const add = (files) => {
    const { take, refused } = pick([...files], now.current.length, limits);
    setError(refused);
    for (const f of take) {
      const key = ++n; const stop = new AbortController(); running.current.set(key, stop);
      set((l) => [...l, { key, name: f.name, size: f.size, url: isPicture(f.type) ? URL.createObjectURL(f) : '' }]);
      readable(f).then((x) => upload(x, stop.signal)).then(
        (file) => set((l) => l.map((x) => (x.key === key ? { ...x, file } : x))),
        (e) => { if (stop.signal.aborted) return; setError(`${f.name}: ${e.message}`); remove(key); },
      ).finally(() => running.current.delete(key));
    }
  };
  const remove = (key) => set((l) => l.filter((x) => { if (x.key === key) forget(x); return x.key !== key; }));
  const clear = () => { setError(''); set((l) => { l.forEach(forget); return []; }); };
  const busy = list.some((x) => !x.file);
  return {
    on, list, error, busy, add, remove, clear,
    some: list.length > 0,
    body: list.length ? { files: list.filter((x) => x.file).map((x) => x.file.id) } : {},
    // text copied from a document often carries a picture of itself: then the text is what was meant
    onPaste: (e) => { const d = e.clipboardData; if (on && d.files.length && !d.getData('text/plain')) { e.preventDefault(); add(d.files); } },
    drop: on ? {
      onDragOver: (e) => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); },
      onDrop: (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); e.stopPropagation(); add(e.dataTransfer.files); } },
    } : {},
  };
}

export function AttachButton({ files, disabled }) {
  const input = useRef(null);
  if (!files.on) return null;
  return (
    <>
      <input ref={input} type="file" multiple hidden onChange={(e) => { files.add(e.target.files); e.target.value = ''; }} />
      <button type="button" className="attach" disabled={disabled} title={tr('Add files or pictures. You can also paste or drop them here.')} aria-label={tr('Add files or pictures')} onClick={() => input.current.click()}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 11.5l-8.6 8.6a5.6 5.6 0 0 1-7.9-7.9l8.6-8.6a3.7 3.7 0 0 1 5.3 5.3l-8.6 8.5a1.9 1.9 0 0 1-2.7-2.6l7.9-7.9" /></svg>
      </button>
    </>
  );
}

// what is about to be sent
export function Added({ files }) {
  return (
    <>
      {files.some && <ul className="files">{files.list.map((x) => (
        <li key={x.key} className={x.file ? 'file' : 'file going'}>
          {x.url && <img src={x.url} alt="" />}
          <span><bdi>{x.name}</bdi><small>{x.file ? sizeOf(x.size) : tr('Uploading…')}</small></span>
          <button type="button" aria-label={tr('Remove {name}', { name: x.name })} onClick={() => files.remove(x.key)}>×</button>
        </li>
      ))}</ul>}
      {files.error && <p className="task-error" role="alert">{files.error}</p>}
    </>
  );
}

// what was sent with a message
function Sent({ f }) {
  const [gone, setGone] = useState(false);
  const picture = isPicture(f.type) && !gone;
  return (
    <li className={picture ? 'file picture' : 'file'}>
      <a href={`/hq/files/${encodeURIComponent(f.id)}`} target="_blank" rel="noopener noreferrer" title={f.name}>
        {picture ? <img src={`/hq/files/${encodeURIComponent(f.id)}`} alt={f.name} loading="lazy" onError={() => setGone(true)} /> : <span><bdi>{f.name}</bdi><small>{sizeOf(f.size)}</small></span>}
      </a>
    </li>
  );
}
export const SentFiles = ({ files }) => (files?.length ? <ul className="files">{files.map((f) => <Sent key={f.id} f={f} />)}</ul> : null);
