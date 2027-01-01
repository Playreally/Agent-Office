// The outside tools of a department: what its people have anyway, what it was connected to over MCP, and a form to
// connect more. The server keeps the connections and their tokens; this page only ever sends a token, never gets one.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { ask } from './Tasks.jsx';
import { hueOf } from './Row.jsx';
import { tr } from './text.js';

export const useTools = create((set) => ({
  on: null, builtin: [], connections: [], presets: [], redirect: '',
  async load() { try { set({ on: true, ...(await ask('/hq/connections')) }); } catch (e) { set((s) => ({ on: e.none ? false : s.on })); } },
  async send(path, body = {}) { const r = await ask(`/hq/connections${path}`, body); if (r.connections) set({ builtin: r.builtin, connections: r.connections }); return r; },
}));
export const toolsOf = (s, dept, ids) => ({ has: s.builtin.filter((b) => !b.agents || b.agents.some((a) => ids.includes(a))), mine: s.connections.filter((c) => c.depts.includes(dept)), others: s.connections.filter((c) => !c.depts.includes(dept)) });

const STATE = { on: tr('Connected'), 'sign-in': tr('Sign in needed'), error: tr('Not working'), new: tr('Not checked yet') };
const Face = ({ name }) => <span className="tool-face" style={{ '--h': hueOf(name) }}>{name.slice(0, 1).toUpperCase()}</span>;
const goSignIn = async (send, id, dept) => { const { url } = await send(`/${id}/sign-in`, { dept }); if (!/^https:\/\//.test(url)) throw new Error(tr('The server gave no address to sign in at.')); location.assign(url); };

export function ToolTiles({ dept, ids, onOpen }) {
  const s = useTools();
  const { has, mine } = toolsOf(s, dept, ids);
  return (
    <div className="tools">
      {mine.map((c) => <button key={c.id} type="button" className="tool" onClick={() => onOpen(c.id)}><Face name={c.name} /><b dir="auto">{c.name}</b><span className={`tool-st ${c.state}`}><i />{STATE[c.state]} · MCP</span></button>)}
      {has.map((b) => <div key={b.id} className="tool" title={b.about}><Face name={b.name} /><b>{b.name}</b><span className="tool-st on"><i />{tr('Built in')}</span></div>)}
      <button type="button" className="tool add" onClick={() => onOpen('add')}><span className="tool-face">+</span><b>{tr('Connect a tool')}</b><span className="tool-st">MCP</span></button>
    </div>
  );
}

function Access({ value, onChange, disabled }) {
  return (
    <div className="pick" role="group" aria-label={tr('What it may do')}>
      {[['read', tr('Read only')], ['all', tr('Read and change')]].map(([v, l]) => <button key={v} type="button" disabled={disabled} className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}
const Depts = ({ all, value, onChange, disabled }) => (
  <div className="pick" role="group" aria-label={tr('Departments')}>{all.map((d) => <button key={d} type="button" disabled={disabled} className={value.includes(d) ? 'on' : ''} aria-pressed={value.includes(d)} onClick={() => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d])}>{d}</button>)}</div>
);

function Connection({ c, dept, all, first }) {
  const send = useTools((s) => s.send);
  const [open, setOpen] = useState(first); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [sure, setSure] = useState(''); const [token, setToken] = useState('');
  const act = async (fn) => { setBusy(true); setError(''); try { await fn(); } catch (e) { setError(e.message); } setBusy(false); };
  const change = (b) => act(() => send(`/${c.id}/change`, b));
  const writes = c.tools.filter((t) => !t.readOnly).length;
  return (
    <li className="conn-row">
      <button type="button" className="conn-top" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Face name={c.name} /><b dir="auto">{c.name}</b>
        <span className={`tool-st ${c.state}`}><i />{STATE[c.state]}{c.state === 'on' && ` · ${c.usable === 1 ? tr('1 tool') : tr('{n} tools', { n: c.usable })}`}</span>
      </button>
      {c.state === 'sign-in' && <button type="button" className="card-btn approve" disabled={busy} onClick={() => act(() => goSignIn(send, c.id, dept))}>{busy ? tr('Opening…') : tr('Sign in')}</button>}
      {(c.error || error) && <p className="task-error" role="alert">{error || c.error}</p>}
      {open && (
        <div className="conn-body">
          <p className="card-hint" dir="ltr">{c.url}</p>
          <div><span className="fld-l">{tr('What it may do')}</span>
            {sure === 'all'
              ? <div className="card-row wrap"><span className="card-hint">{tr('The team will be able to change things in {name} by itself, without asking you.', { name: c.name })}</span><button type="button" className="card-btn bad" disabled={busy} onClick={() => { setSure(''); change({ access: 'all' }); }}>{tr('Yes, allow it')}</button><button type="button" className="card-btn" onClick={() => setSure('')}>{tr('No')}</button></div>
              : <Access value={c.access} disabled={busy} onChange={(v) => (v === c.access ? null : v === 'all' ? setSure('all') : change({ access: v }))} />}
            {c.state === 'on' && c.access === 'read' && writes > 0 && <p className="card-hint">{writes === 1 ? tr('1 tool that can change things is kept from the team.') : tr('{n} tools that can change things are kept from the team.', { n: writes })}</p>}
          </div>
          <div><span className="fld-l">{tr('Departments')}</span><Depts all={all} value={c.depts} disabled={busy} onChange={(v) => (v.length ? change({ depts: v }) : setError(tr('It needs at least one department. To take it away, remove it.')))} /></div>
          {c.auth === 'token' && <form className="card-row" onSubmit={(e) => { e.preventDefault(); act(async () => { await send(`/${c.id}/change`, { token: token.trim() }); setToken(''); }); }}><input type="password" autoComplete="off" value={token} placeholder={tr('A new token')} aria-label={tr('A new token')} onChange={(e) => setToken(e.target.value)} /><button className="card-btn" disabled={busy || !token.trim()}>{tr('Replace')}</button></form>}
          {c.tools.length > 0 && <details><summary>{tr('All its tools ({n})', { n: c.tools.length })}</summary><ul className="tool-list">{c.tools.map((t) => <li key={t.name} className={c.access === 'all' || t.readOnly ? '' : 'off'}><code>{t.name}</code><span>{t.readOnly ? '' : `${tr('can change')} · `}{t.about}</span></li>)}</ul></details>}
          <div className="card-row wrap">
            <button type="button" className="card-btn" disabled={busy} onClick={() => act(() => send(`/${c.id}/check`))}>{busy ? tr('Checking…') : tr('Check again')}</button>
            {c.auth === 'oauth' && c.state !== 'sign-in' && <button type="button" className="card-btn" disabled={busy} onClick={() => act(() => goSignIn(send, c.id, dept))}>{tr('Sign in again')}</button>}
            {sure === 'remove' ? <><button type="button" className="card-btn bad" disabled={busy} onClick={() => act(() => send(`/${c.id}/remove`))}>{tr('Yes, remove it')}</button><button type="button" className="card-btn" onClick={() => setSure('')}>{tr('No')}</button></>
              : <button type="button" className="card-btn bad" disabled={busy} onClick={() => setSure('remove')}>{tr('Remove')}</button>}
          </div>
        </div>
      )}
    </li>
  );
}

const EMPTY = { name: '', url: '', auth: 'oauth', token: '', clientId: '', clientSecret: '' };
function Add({ dept, all, done }) {
  const { presets, redirect, send } = useTools();
  const [f, setF] = useState(EMPTY); const [pre, setPre] = useState(null); const [access, setAccess] = useState('read'); const [depts, setDepts] = useState([dept]);
  const [own, setOwn] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const put = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const choose = (p) => { setPre(p); setOwn(!!p?.client); setF(p ? { ...EMPTY, name: p.name, url: p.url, auth: p.auth } : EMPTY); setError(''); };
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const { connection: c } = await send('', { name: f.name, url: f.url.trim(), auth: f.auth, access, depts, ...(f.auth === 'token' ? { token: f.token.trim() } : {}), ...(own && f.clientId ? { clientId: f.clientId.trim(), clientSecret: f.clientSecret.trim() } : {}) });
      if (c.state === 'sign-in') { try { await goSignIn(send, c.id, dept); return; } catch (x) { done(c.id); throw x; } }
      done(c.id);
    } catch (x) { setError(x.message); }
    setBusy(false);
  };
  return (
    <form className="conn-add" onSubmit={save}>
      <div className="pick">{presets.map((p) => <button key={p.name} type="button" className={pre === p ? 'on' : ''} aria-pressed={pre === p} onClick={() => choose(p)}>{p.name}</button>)}<button type="button" className={pre ? '' : 'on'} aria-pressed={!pre} onClick={() => choose(null)}>{tr('Another address')}</button></div>
      {pre?.hint && <p className="conn-hint">{pre.hint}</p>}
      <div className="form">
        <label className="fld"><span className="fld-l">{tr('Name')}</span><input required maxLength={40} value={f.name} onChange={put('name')} /></label>
        <label className="fld"><span className="fld-l">{tr('MCP address')}</span><input required type="url" dir="ltr" placeholder="https://mcp.example.com/mcp" value={f.url} onChange={put('url')} /></label>
      </div>
      <div className="fld"><span className="fld-l">{tr('How it lets us in')}</span><div className="pick">{[['oauth', tr('Sign in')], ['token', tr('Token')], ['none', tr('Open to all')]].map(([v, l]) => <button key={v} type="button" className={f.auth === v ? 'on' : ''} aria-pressed={f.auth === v} onClick={() => setF({ ...f, auth: v })}>{l}</button>)}</div></div>
      {f.auth === 'token' && <label className="fld"><span className="fld-l">{tr('Token')}</span><input required type="password" autoComplete="off" value={f.token} onChange={put('token')} /><span className="card-hint">{tr('It is kept on the server only. The team never sees it, and it is not shown here again.')}</span></label>}
      {f.auth === 'oauth' && !own && <button type="button" className="linkish" onClick={() => setOwn(true)}>{tr('I have a client ID of my own')}</button>}
      {f.auth === 'oauth' && own && <div className="form">
        <label className="fld"><span className="fld-l">{tr('Client ID')}</span><input autoComplete="off" value={f.clientId} onChange={put('clientId')} /></label>
        <label className="fld"><span className="fld-l">{tr('Client secret')}</span><input type="password" autoComplete="off" value={f.clientSecret} onChange={put('clientSecret')} /></label>
        <p className="card-hint wide">{tr('Redirect address to give there:')} <code>{redirect}</code></p>
      </div>}
      <div className="fld"><span className="fld-l">{tr('What it may do')}</span><Access value={access} onChange={setAccess} /><span className="card-hint">{access === 'read' ? tr('Only the tools that the server marks as read-only.') : tr('The team can change things there by itself, without asking you.')}</span></div>
      <div className="fld"><span className="fld-l">{tr('Departments')}</span><Depts all={all} value={depts} onChange={setDepts} /></div>
      {error && <p className="task-error" role="alert">{error}</p>}
      <div className="card-row"><button className="card-btn approve" disabled={busy || !depts.length}>{busy ? tr('Connecting…') : tr('Connect')}</button><button type="button" className="card-btn" onClick={() => done(null)}>{tr('Cancel')}</button></div>
    </form>
  );
}

export default function Tools({ dept, ids, all, start }) {
  const s = useTools(); const { has, mine, others } = toolsOf(s, dept, ids);
  const [adding, setAdding] = useState(start === 'add'); const [shown, setShown] = useState(start); const [error, setError] = useState('');
  useEffect(() => { setAdding(start === 'add'); setShown(start); }, [start]);
  return (
    <>
      {adding ? <><h3>{tr('Connect a tool')}</h3><Add dept={dept} all={all} done={(id) => { setAdding(false); setShown(id); }} /></>
        : <div className="card-row"><button type="button" className="card-btn approve" onClick={() => setAdding(true)}>+ {tr('Connect a tool')}</button><span className="card-hint">{tr('Over MCP. It holds from the next task.')}</span></div>}
      <h3>{tr('Connected')} · {mine.length}</h3>
      {mine.length ? <ul className="conns">{mine.map((c) => <Connection key={`${c.id}${shown === c.id}`} c={c} dept={dept} all={all} first={shown === c.id} />)}</ul> : <p className="card-empty">{tr('This department has no outside tools yet.')}</p>}
      {others.length > 0 && <><h3>{tr('Connected elsewhere')}</h3><ul className="conns">{others.map((c) => (
        <li key={c.id} className="conn-row"><div className="conn-top"><Face name={c.name} /><b dir="auto">{c.name}</b><span className="tool-st">{c.depts.join(', ')}</span></div><button type="button" className="card-btn" onClick={async () => { setError(''); try { await s.send(`/${c.id}/change`, { depts: [...c.depts.filter((d) => all.includes(d)), dept] }); } catch (e) { setError(e.message); } }}>{tr('Use here too')}</button></li>
      ))}</ul></>}
      {error && <p className="task-error" role="alert">{error}</p>}
      <h3>{tr('Built in')}</h3>
      <ul className="card-list">{has.map((b) => <li key={b.id}><b>{b.name}</b><span>{b.about}</span></li>)}</ul>
    </>
  );
}
