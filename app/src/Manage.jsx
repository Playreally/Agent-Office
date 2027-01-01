// The sheets that the header opens: the team, the skills, the rules, the schedule, what was spent, the
// furniture, the system.
// Every save is one request to the server that keeps the settings; what it answers is what is shown.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useOffice } from './store.js';
import { useManage, hq, count, money, modelName, spentLine } from './manage.js';
import { signOut } from './Header.jsx';
import Board from './Board.jsx';
import ProjectActions from './Actions.jsx';
import { ErrorSettings, Services } from './Screen.jsx';
import { DAYS, dayName, daysLine, nextLine, lastLine } from './schedule-rules.js';
import { tr, LOCALE, dirOf } from './text.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 40);
const day = (t) => new Date(t).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric', year: 'numeric' });
const clock = (t) => new Date(t).toLocaleString(LOCALE, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

// ---------- the pieces every sheet is made of
function Sheet({ title, sub, dirty, split, children }) {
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

function Field({ label, hint, wide, children }) {
  return (
    <label className={`fld ${wide ? 'wide' : ''}`}>
      <span className="fld-l">{label}</span>
      {children}
      {hint && <span className="card-hint">{hint}</span>}
    </label>
  );
}

// a few choices side by side; the first is usually "the default"
function Pick({ label, hint, value, options, onChange }) {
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
function useSave(said = null) {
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
const Note = ({ note }) => (note ? (
  <span className={`sheet-note ${note.bad ? 'bad' : ''}`} role={note.bad ? 'alert' : 'status'}>
    {note.text}{note.url && <> <a href={note.url} target="_blank" rel="noopener noreferrer">{tr('See the change')} ↗</a></>}
  </span>
) : null);

const modelChoices = (config, now) => {
  const list = [['', tr('Default')], ...config.choices.models.map((m) => [m, modelName(m)])];
  if (now && !list.some(([v]) => v === now)) list.push([now, modelName(now)]); // one that was written by hand
  return list;
};
const effortChoices = (config) => [['', tr('Default')], ...config.choices.efforts.map((e) => [e, e === 'xhigh' ? tr('Extra high') : e.replace(/^./, (c) => c.toUpperCase())])];

// ---------- a person's look: the still pictures of the project's picture office
const pictures = new Map();
const picture = (url) => {
  if (!pictures.has(url)) pictures.set(url, new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error(url)); i.src = url; }));
  return pictures.get(url);
};
function LookPic({ actor }) {
  const scene = useOffice((s) => s.scene);
  const ref = useRef(null);
  const sprite = scene?.kit?.sprites?.list?.find((x) => x.id === actor && x.kind === 'character');
  useEffect(() => {
    const c = ref.current;
    if (!sprite || !c) return undefined;
    let gone = false;
    picture(`${scene.base}${scene.kit.sprites.image}${scene.stamp ? `?v=${scene.stamp}` : ''}`).then((img) => {
      if (gone) return;
      const g = c.getContext('2d');
      const [sx, sy, sw, sh] = sprite.src;
      const k = Math.min(c.width / sw, c.height / sh);
      g.clearRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, sx, sy, sw, sh, (c.width - sw * k) / 2, c.height - sh * k, sw * k, sh * k);
    }).catch(() => {});
    return () => { gone = true; };
  }, [scene, sprite]);
  return sprite ? <canvas ref={ref} width={84} height={176} aria-hidden="true" /> : <span className="look-none" aria-hidden="true">{actor.slice(0, 1).toUpperCase()}</span>;
}
function Looks({ value, onChange, wornBy }) {
  const actors = useManage((s) => s.config.choices.actors);
  const names = useOffice((s) => s.scene?.kit?.sprites?.list);
  if (!actors.length) return null;
  return (
    <div className="fld wide" role="group" aria-label={tr('Look')}>
      <span className="fld-l">{tr('Look')}</span>
      <div className="looks">
        {actors.map((a) => {
          const label = names?.find((x) => x.id === a)?.name ?? a;
          return (
            <button key={a} type="button" className={`look ${value === a ? 'on' : ''}`} aria-pressed={value === a} title={wornBy[a] ? tr('{label} · {name} looks like this now', { label, name: wornBy[a] }) : label} onClick={() => onChange(a)}>
              <LookPic actor={a} />
              <span dir="auto" className={wornBy[a] ? '' : 'free'}>{wornBy[a] || label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- the team
const STARTER = (role) => `You are the ${role || '…'} of this team.\n\nWhat you own:\n- \n\nHow you work:\n- \n`;
const DEPTS = 'dept-list';
const blankWorker = (config) => {
  const worn = new Set([config.manager.person.actor, ...config.team.map((w) => w.person.actor)]);
  const free = (list, taken) => list.find((x) => !taken.has(x)) ?? '';
  return { isNew: true, id: '', room: '', dept: '', about: '', when: '', instructions: STARTER(''), model: '', effort: '', skills: [], person: { name: '', actor: free(config.choices.actors, worn) || config.choices.actors[0] || '' }, desk: free(config.choices.desks, new Set(config.team.map((w) => w.desk))) };
};
const workerForm = (w) => ({ id: w.id, room: w.room, dept: w.dept ?? '', about: w.about, when: w.when, instructions: w.instructions, model: w.model, effort: w.effort, skills: w.skills, person: { ...w.person }, desk: w.desk });

function WorkerForm({ start, said, onDirty, onSaved, onRemoved }) {
  const config = useManage((s) => s.config);
  const usage = useManage((s) => s.usage?.workers?.[start.id]);
  const [f, setF] = useState(start);
  const [removing, setRemoving] = useState(false);
  const { busy, note, setNote, save } = useSave(said);
  const set = (patch) => { setF((p) => ({ ...p, ...patch })); setNote(null); };
  const dirty = !same(f, start);
  useEffect(() => { onDirty(dirty); }, [dirty]);
  const others = config.team.filter((w) => w.id !== start.id);
  const wornBy = Object.fromEntries([...others.map((w) => [w.person.actor, w.person.name]), [config.manager.person.actor, config.manager.person.name], [f.person.actor, f.person.name]].filter(([a]) => a));
  const id = f.isNew ? f.id || slug(f.room) : f.id;
  const ready = f.room.trim() && f.when.trim() && f.instructions.trim() && f.person.name.trim() && /^[a-z][a-z0-9-]{0,39}$/.test(id) && (!config.choices.actors.length || f.person.actor);

  const send = async () => {
    const r = await save('worker', { ...f, id });
    if (r && !r.unchanged) onSaved(id, r.note);
  };
  const remove = async () => { const r = await save('worker-remove', { id: f.id }); if (r) onRemoved(); };

  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); if (ready && dirty && !busy) send(); }}>
      <Looks value={f.person.actor} wornBy={wornBy} onChange={(actor) => set({ person: { ...f.person, actor } })} />
      <Field label={tr('Name')}>
        <input value={f.person.name} maxLength={30} dir="auto" onChange={(e) => set({ person: { ...f.person, name: e.target.value } })} />
      </Field>
      <Field label={tr('Role')} hint={f.isNew ? '' : tr('The agent "{id}".', { id })}>
        <input value={f.room} maxLength={40} dir="auto" placeholder={tr('QA, Growth, Design…')} onChange={(e) => set({ room: e.target.value, ...(f.isNew && f.instructions === STARTER(f.room) ? { instructions: STARTER(e.target.value) } : {}) })} />
      </Field>
      {f.isNew && (
        <Field label={tr('Agent name')} hint={tr('How the manager calls them: lower-case letters, digits and hyphens. It cannot be changed later.')}>
          <input className="mono" value={id} maxLength={40} placeholder="qa" onChange={(e) => set({ id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} />
        </Field>
      )}
      <Field label={tr('Department')} hint={tr('Who works together. Each department has a sign in the office. A new name makes a new one.')}>
        <input value={f.dept} maxLength={30} dir="auto" list={DEPTS} placeholder={tr('None')} onChange={(e) => set({ dept: e.target.value })} />
        <datalist id={DEPTS}>{[...new Set(config.team.map((w) => w.dept).filter(Boolean))].map((d) => <option key={d} value={d} />)}</datalist>
      </Field>
      {config.choices.desks.length > 0 && (
        <Field label={tr('Desk')} hint={tr('If someone sits there, the two change places.')}>
          <select value={f.desk} onChange={(e) => set({ desk: e.target.value })}>
            <option value="">{tr('No desk of their own (a spare one)')}</option>
            {config.choices.desks.map((d) => { const at = others.find((w) => w.desk === d); return <option key={d} value={d}>{d.toUpperCase()}{at ? ` · ${at.person.name || at.room}` : d === start.desk ? '' : ` · ${tr('free')}`}</option>; })}
          </select>
        </Field>
      )}
      <Field label={tr('On their card')}>
        <input value={f.about} maxLength={300} dir="auto" placeholder={tr('One line about what they do')} onChange={(e) => set({ about: e.target.value })} />
      </Field>
      <Field wide label={tr('When work goes to them')} hint={tr('The manager reads this line to decide whom to hand a task to.')}>
        <textarea rows={2} value={f.when} maxLength={1024} dir="auto" onChange={(e) => set({ when: e.target.value })} />
      </Field>
      <Field wide label={tr('Instructions')} hint={tr('Who they are, what they own, how they work, what they never do. They read this at the start of every task.')}>
        <textarea className="mono" rows={14} value={f.instructions} dir="auto" spellCheck={false} onChange={(e) => set({ instructions: e.target.value })} />
      </Field>
      <Pick label={tr('Model')} value={f.model} options={modelChoices(config, f.model)} onChange={(model) => set({ model })}
        hint={f.model ? tr('A stronger model reasons better and uses more of the plan.') : tr('Default: {what}.', { what: config.defaults.model ? modelName(config.defaults.model) : tr('the one set under Rules, or Claude Code\'s own') })} />
      <Pick label={tr('Effort')} value={f.effort} options={effortChoices(config)} onChange={(effort) => set({ effort })} hint={tr('How long they think before they answer.')} />
      <div className="fld wide" role="group" aria-label={tr('Skills')}>
        <span className="fld-l">{tr('Skills')}</span>
        {config.skills.length === 0 ? <span className="card-hint">{tr('There are no skills yet. Write one under Skills, then give it here.')}</span> : (
          <div className="chips">
            {config.skills.map((s) => {
              const has = f.skills.includes(s.name);
              return <button key={s.name} type="button" className={`chip ${has ? 'on' : ''}`} aria-pressed={has} title={s.description} onClick={() => set({ skills: has ? f.skills.filter((n) => n !== s.name) : [...f.skills, s.name] })}>{has ? '✓ ' : ''}{s.name}</button>;
            })}
          </div>
        )}
        {config.skills.length > 0 && <span className="card-hint">{tr('A skill they have is part of their instructions from the start. They can open the others when a task calls for one.')}</span>}
      </div>
      {usage && <p className="form-usage wide">{usage.tasks === 1 ? tr('1 task') : tr('{n} tasks', { n: usage.tasks })} · {spentLine({ ...usage, model: usage.last?.model })}</p>}
      <div className="form-foot wide">
        <button className="card-btn main" disabled={!ready || !dirty || busy}>{busy ? tr('Saving…') : f.isNew ? tr('Add to the team') : tr('Save')}</button>
        {dirty && !f.isNew && <button type="button" className="card-btn" disabled={busy} onClick={() => { setF(start); setNote(null); }}>{tr('Discard')}</button>}
        <Note note={note} />
        {!f.isNew && (removing
          ? <span className="form-remove">{tr('Remove {name} from the team?', { name: start.person.name || start.room })} <button type="button" className="card-btn bad" disabled={busy} onClick={remove}>{tr('Remove')}</button><button type="button" className="card-btn" onClick={() => setRemoving(false)}>{tr('Keep')}</button></span>
          : <button type="button" className="card-btn form-remove" disabled={busy || config.team.length < 2} onClick={() => setRemoving(true)}>{tr('Remove…')}</button>)}
      </div>
    </form>
  );
}

// The manager has no instructions of its own: it follows the rules for everyone. Its model is the default one.
function ManagerForm({ onDirty }) {
  const config = useManage((s) => s.config);
  const usage = useManage((s) => s.usage?.workers?.manager);
  const open = useManage((s) => s.open);
  const start = useMemo(() => ({ person: { ...config.manager.person }, ...config.defaults }), [config]);
  const [f, setF] = useState(start);
  const { busy, note, setNote, save } = useSave();
  const set = (patch) => { setF((p) => ({ ...p, ...patch })); setNote(null); };
  useEffect(() => setF(start), [start]);
  const dirty = !same(f, start);
  useEffect(() => { onDirty(dirty); }, [dirty]);
  const wornBy = Object.fromEntries([...config.team.map((w) => [w.person.actor, w.person.name]), [f.person.actor, f.person.name]].filter(([a]) => a));
  const send = async () => {
    if (!same(f.person, start.person) && !(await save('worker', { id: 'manager', person: f.person }))) return;
    if (f.model !== start.model || f.effort !== start.effort) await save('rules', { defaults: { model: f.model, effort: f.effort } });
  };
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); if (dirty && !busy && f.person.name.trim()) send(); }}>
      <Looks value={f.person.actor} wornBy={wornBy} onChange={(actor) => set({ person: { ...f.person, actor } })} />
      <Field label={tr('Name')}>
        <input value={f.person.name} maxLength={30} dir="auto" onChange={(e) => set({ person: { ...f.person, name: e.target.value } })} />
      </Field>
      <Field label={tr('Role')}><input value={tr('Manager')} disabled /></Field>
      <Pick label={tr('Model')} value={f.model} options={modelChoices(config, f.model)} onChange={(model) => set({ model })} hint={tr('The default model: the manager works with it, and so does everyone who has none of their own.')} />
      <Pick label={tr('Effort')} value={f.effort} options={effortChoices(config)} onChange={(effort) => set({ effort })} hint={tr('The default effort, in the same way.')} />
      <p className="card-hint wide">{tr('The manager takes a task, splits it and hands the parts to the team. It has no instructions of its own: it follows the rules for everyone.')} <button type="button" className="linkish" onClick={() => open('rules')}>{tr('Open the rules')}</button></p>
      {usage && <p className="form-usage wide">{usage.tasks === 1 ? tr('1 task') : tr('{n} tasks', { n: usage.tasks })} · {spentLine({ ...usage, model: usage.last?.model })}</p>}
      <div className="form-foot wide">
        <button className="card-btn main" disabled={!dirty || busy || !f.person.name.trim()}>{busy ? tr('Saving…') : tr('Save')}</button>
        {dirty && <button type="button" className="card-btn" disabled={busy} onClick={() => setF(start)}>{tr('Discard')}</button>}
        <Note note={note} />
      </div>
    </form>
  );
}

function TeamSheet() {
  const config = useManage((s) => s.config);
  const focus = useManage((s) => s.focus);
  const loadUsage = useManage((s) => s.loadUsage);
  const agents = useOffice((s) => s.agents);
  const [sel, setSel] = useState(focus === 'manager' || config.team.some((w) => w.id === focus) ? focus : config.team[0]?.id ?? 'manager');
  const [dirty, setDirty] = useState(false);
  const [saves, setSaves] = useState(0); // a saved form starts again from what was saved
  const [hint, setHint] = useState(false);
  const [left, setLeft] = useState(false); // someone was just removed
  const [said, setSaid] = useState(null); // { id, note } of the last save
  useEffect(() => { loadUsage(); }, []);
  const go = (id) => { if (id === sel) return; if (dirty) { setHint(true); return; } setSaid(null); setSel(id); };
  useEffect(() => { if (!dirty) setHint(false); }, [dirty]);
  const w = config.team.find((x) => x.id === sel);
  const start = useMemo(() => (sel === 'new' ? blankWorker(config) : w ? workerForm(w) : null), [sel, saves, config]);
  const row = (id, name, role, model) => (
    <button key={id} type="button" className={`who ${sel === id ? 'on' : ''}`} aria-current={sel === id} onClick={() => go(id)}>
      <span className="who-face" style={{ background: agents[id]?.color ?? '#8b93a4' }}>{(name || role).slice(0, 1).toUpperCase()}</span>
      <b dir="auto">{name || role}</b>
      <em>{role}</em>
      {model && <i>{modelName(model)}</i>}
    </button>
  );
  return (
    <Sheet split title={tr('Team')} sub={tr('Who is on the team, what each one does, and what they work with.')} dirty={dirty}>
      <div className="split">
        <nav className="split-list" aria-label={tr('Team')}>
          {row('manager', config.manager.person.name, tr('Manager'), config.defaults.model)}
          {config.team.map((x) => row(x.id, x.person.name, x.room, x.model))}
          <button type="button" className={`who add ${sel === 'new' ? 'on' : ''}`} onClick={() => go('new')}><span className="who-face">+</span><b>{tr('Add a teammate')}</b></button>
          {hint && <p className="sheet-note bad" role="alert">{tr('Save or discard the changes first.')}</p>}
        </nav>
        <div className="split-main">
          {left ? <p className="card-now">{tr('Removed. The office opens again in a moment…')}</p>
            : sel === 'manager' ? <ManagerForm onDirty={setDirty} />
            : start ? <WorkerForm key={`${sel}:${saves}`} start={start} said={said?.id === sel ? said.note : null} onDirty={setDirty} onSaved={(id, note) => { setSaid({ id, note }); setSel(id); setSaves((n) => n + 1); }} onRemoved={() => { setDirty(false); setLeft(true); setTimeout(() => location.reload(), 3000); }} />
            : null}
        </div>
      </div>
    </Sheet>
  );
}

// ---------- skills
const SKILL_STARTER = '# What this is for\n\n\n# Steps\n1. \n\n# What good looks like\n- \n';
function SkillForm({ start, said, onDirty, onSaved, onRemoved }) {
  const [f, setF] = useState(start);
  const [removing, setRemoving] = useState(false);
  const { busy, note, setNote, save } = useSave(said);
  const set = (patch) => { setF((p) => ({ ...p, ...patch })); setNote(null); };
  const dirty = !same(f, start);
  useEffect(() => { onDirty(dirty); }, [dirty]);
  const ready = /^[a-z][a-z0-9-]{0,39}$/.test(f.name) && f.description.trim() && f.body.trim();
  const send = async () => { const r = await save('skill', { isNew: f.isNew, name: f.name, description: f.description, body: f.body }); if (r && !r.unchanged) onSaved(f.name, r.note); };
  const remove = async () => { const r = await save('skill-remove', { name: f.name }); if (r) onRemoved(); };
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); if (ready && dirty && !busy) send(); }}>
      <Field label={tr('Name')} hint={f.isNew ? tr('Lower-case letters, digits and hyphens. It cannot be changed later.') : ''}>
        <input className="mono" value={f.name} maxLength={40} disabled={!f.isNew} placeholder="weekly-report" onChange={(e) => set({ name: slug(e.target.value.replace(/\s+$/, '-')) })} />
      </Field>
      <Field label={tr('Who has it')} hint={tr('Given under Team, per person.')}>
        <input value={start.usedBy?.length ? start.usedBy.join(', ') : tr('Nobody yet')} disabled />
      </Field>
      <Field wide label={tr('When to use it')} hint={tr('Everyone sees this line, and opens the skill when a task matches it.')}>
        <textarea rows={2} value={f.description} maxLength={1024} dir="auto" onChange={(e) => set({ description: e.target.value })} />
      </Field>
      <Field wide label={tr('The skill')} hint={tr('The how-to itself: steps, rules, examples, what the result should look like.')}>
        <textarea className="mono" rows={16} value={f.body} dir="auto" spellCheck={false} onChange={(e) => set({ body: e.target.value })} />
      </Field>
      <div className="form-foot wide">
        <button className="card-btn main" disabled={!ready || !dirty || busy}>{busy ? tr('Saving…') : f.isNew ? tr('Add the skill') : tr('Save')}</button>
        {dirty && !f.isNew && <button type="button" className="card-btn" disabled={busy} onClick={() => setF(start)}>{tr('Discard')}</button>}
        <Note note={note} />
        {!f.isNew && (removing
          ? <span className="form-remove">{tr('Delete this skill? Whoever has it loses it.')} <button type="button" className="card-btn bad" disabled={busy} onClick={remove}>{tr('Delete')}</button><button type="button" className="card-btn" onClick={() => setRemoving(false)}>{tr('Keep')}</button></span>
          : <button type="button" className="card-btn form-remove" disabled={busy} onClick={() => setRemoving(true)}>{tr('Delete…')}</button>)}
      </div>
    </form>
  );
}
function SkillsSheet() {
  const config = useManage((s) => s.config);
  const [sel, setSel] = useState(config.skills[0]?.name ?? 'new');
  const [dirty, setDirty] = useState(false);
  const [saves, setSaves] = useState(0);
  const [hint, setHint] = useState(false);
  const [said, setSaid] = useState(null);
  const go = (name) => { if (name === sel) return; if (dirty) { setHint(true); return; } setSaid(null); setSel(name); };
  useEffect(() => { if (!dirty) setHint(false); }, [dirty]);
  const s = config.skills.find((x) => x.name === sel);
  const start = useMemo(() => (s ? { name: s.name, description: s.description, body: s.body, usedBy: s.usedBy } : { isNew: true, name: '', description: '', body: SKILL_STARTER, usedBy: [] }), [sel, saves, config]);
  return (
    <Sheet split title={tr('Skills')} sub={tr('A skill is a how-to for one kind of work: a report, a review, a checklist. Write it once, and give it to whoever needs it.')} dirty={dirty}>
      <div className="split">
        <nav className="split-list" aria-label={tr('Skills')}>
          {config.skills.map((x) => (
            <button key={x.name} type="button" className={`who ${sel === x.name ? 'on' : ''}`} onClick={() => go(x.name)}>
              <span className="who-face skill">✦</span><b className="mono">{x.name}</b>
              <em>{x.usedBy.length ? tr('{n} have it', { n: x.usedBy.length }) : tr('Nobody has it yet')}</em>
            </button>
          ))}
          <button type="button" className={`who add ${!s ? 'on' : ''}`} onClick={() => go('new')}><span className="who-face">+</span><b>{tr('New skill')}</b></button>
          {hint && <p className="sheet-note bad" role="alert">{tr('Save or discard the changes first.')}</p>}
        </nav>
        <div className="split-main">
          <SkillForm key={`${sel}:${saves}`} start={start} said={said?.id === sel ? said.note : null} onDirty={setDirty} onSaved={(name, note) => { setSaid({ id: name, note }); setSel(name); setSaves((n) => n + 1); }} onRemoved={() => { setDirty(false); setSaid(null); setSel(config.skills.find((x) => x.name !== sel)?.name ?? 'new'); setSaves((n) => n + 1); }} />
        </div>
      </div>
    </Sheet>
  );
}

// ---------- the rules
function RulesSheet() {
  const config = useManage((s) => s.config);
  const start = useMemo(() => ({ ...config.rules }), [config]);
  const [f, setF] = useState(start);
  const { busy, note, setNote, save } = useSave();
  useEffect(() => setF(start), [start]);
  const set = (patch) => { setF((p) => ({ ...p, ...patch })); setNote(null); };
  const dirty = !same(f, start);
  const send = () => save('rules', { ...(f.everyone !== start.everyone ? { everyone: f.everyone } : {}), ...(f.server !== start.server ? { server: f.server } : {}) });
  return (
    <Sheet title={tr('Rules')} sub={tr('What holds for everyone, whatever their role. A person\'s own instructions are under Team.')} dirty={dirty}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); if (dirty && !busy) send(); }}>
        <Field wide label={tr('For everyone')} hint={tr('The manager and every teammate read this first, in every task.')}>
          <textarea className="mono" rows={14} value={f.everyone} dir="auto" spellCheck={false} onChange={(e) => set({ everyone: e.target.value })} />
        </Field>
        <Field wide label={tr('For a task given from the office')} hint={tr('Added to the above when the work starts here: how to answer, how changes are handed in, what they can reach.')}>
          <textarea className="mono" rows={12} value={f.server} dir="auto" spellCheck={false} onChange={(e) => set({ server: e.target.value })} />
        </Field>
        <div className="form-foot wide">
          <button className="card-btn main" disabled={!dirty || busy || !f.everyone.trim() || !f.server.trim()}>{busy ? tr('Saving…') : tr('Save')}</button>
          {dirty && <button type="button" className="card-btn" disabled={busy} onClick={() => setF(start)}>{tr('Discard')}</button>}
          <Note note={note} />
        </div>
      </form>
    </Sheet>
  );
}

// ---------- tasks that start by themselves
const blankRow = (config) => ({ isNew: true, agent: config.team[0]?.id ?? 'manager', text: '', days: ['mon'], time: '09:00', on: false });
function ScheduleForm({ start, people, zone, hint, onDirty, onDone }) {
  const [f, setF] = useState(start);
  const [removing, setRemoving] = useState(false);
  const { busy, note, setNote, save } = useSave();
  const set = (patch) => { setF((p) => ({ ...p, ...patch })); setNote(null); };
  const dirty = !same(f, start);
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty]);
  const ready = f.text.trim() && f.days.length > 0 && f.time;
  const send = async () => { const r = await save('schedule', { isNew: f.isNew, id: f.id, agent: f.agent, text: f.text, days: f.days, time: f.time }); if (r) onDone(r.note); };
  const remove = async () => { const r = await save('schedule-remove', { id: f.id }); if (r) onDone(r.note); };
  return (
    <form className="form sch-form" onSubmit={(e) => { e.preventDefault(); if (ready && dirty && !busy) send(); }}>
      <Field label={tr('Who')}>
        <select value={f.agent} onChange={(e) => set({ agent: e.target.value })}>{people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
      </Field>
      <Field label={tr('Time')} hint={zone?.name ? tr('{name} time.', { name: zone.name }) : ''}>
        <input type="time" value={f.time} required onChange={(e) => set({ time: e.target.value.slice(0, 5) })} />
      </Field>
      <div className="fld wide" role="group" aria-label={tr('Days')}>
        <span className="fld-l">{tr('Days')}</span>
        <div className="pick">{DAYS.map((d) => { const has = f.days.includes(d); return <button key={d} type="button" className={has ? 'on' : ''} aria-pressed={has} onClick={() => set({ days: DAYS.filter((x) => (x === d ? !has : f.days.includes(x))) })}>{dayName(d)}</button>; })}</div>
      </div>
      <Field wide label={tr('What to do')} hint={[tr('They get exactly this text, as if you had just sent it.'), hint].filter(Boolean).join(' ')}>
        <textarea rows={5} value={f.text} maxLength={4000} dir="auto" onChange={(e) => set({ text: e.target.value })} />
      </Field>
      <div className="form-foot wide">
        <button className="card-btn main" disabled={!ready || !dirty || busy}>{busy ? tr('Saving…') : f.isNew ? tr('Add, switched off') : tr('Save')}</button>
        <button type="button" className="card-btn" disabled={busy} onClick={() => onDone(null)}>{dirty ? tr('Discard') : tr('Close')}</button>
        <Note note={note} />
        {!f.isNew && (removing
          ? <span className="form-remove">{tr('Remove this scheduled task?')} <button type="button" className="card-btn bad" disabled={busy} onClick={remove}>{tr('Remove')}</button><button type="button" className="card-btn" onClick={() => setRemoving(false)}>{tr('Keep')}</button></span>
          : <button type="button" className="card-btn form-remove" disabled={busy} onClick={() => setRemoving(true)}>{tr('Remove…')}</button>)}
      </div>
    </form>
  );
}
function ScheduleSheet() {
  const config = useManage((s) => s.config);
  const load = useManage((s) => s.load);
  const { rows, zone, hint } = config.schedule;
  const [sel, setSel] = useState(null); // the row that is open: its id, or 'new'
  const [dirty, setDirty] = useState(false);
  const [going, setGoing] = useState(''); // the row whose switch is being saved
  const { note, setNote, save } = useSave();
  useEffect(() => { load(); }, []); // when each ran last may have changed since the page was opened
  const people = [{ id: 'manager', name: config.manager.person.name, role: tr('Manager') }, ...config.team.map((w) => ({ id: w.id, name: w.person.name, role: w.room }))].map((p) => ({ ...p, label: p.name ? `${p.name} · ${p.role}` : p.role }));
  const go = (id) => { if (dirty) { setNote({ text: tr('Save or discard the changes first.'), bad: true }); return; } setNote(null); setSel(sel === id ? null : id); };
  const done = (said) => { setDirty(false); setSel(null); setNote(said); };
  const flip = async (r) => { setGoing(r.id); await save('schedule', { id: r.id, on: !r.on }); setGoing(''); };
  const form = (start) => <ScheduleForm key={start.id ?? 'new'} start={start} people={people} zone={zone} hint={hint} onDirty={setDirty} onDone={done} />;
  const edit = (r) => ({ id: r.id, agent: r.agent, text: r.text, days: r.days, time: r.time });
  return (
    <Sheet title={tr('Schedule')} sub={tr('Tasks that start by themselves. Each run is a normal task, on the card of whoever does it.')} dirty={dirty}>
      {rows.length === 0 && sel !== 'new' && <p className="card-empty">{tr('Nothing is scheduled yet.')}</p>}
      <ul className="sch">
        {rows.map((r) => (
          <li key={r.id} className={r.on ? 'on' : ''}>
            <div className="sch-top">
              <button type="button" className="sch-text" aria-expanded={sel === r.id} onClick={() => go(r.id)}>
                <b dir={dirOf(r.text)}>{r.text}</b>
                <span>{people.find((p) => p.id === r.agent)?.label ?? r.agent} · {daysLine(r.days)} · {r.time}{zone?.name ? ` (${zone.name})` : ''}</span>
                <span>{[r.on ? (r.next ? tr('Next: {when}', { when: nextLine(r.next, zone) }) : '') : tr('Off'), r.last ? tr('last ran {day}', { day: lastLine(r.last) }) : tr('has not run yet')].filter(Boolean).join(' · ')}</span>
              </button>
              <button type="button" role="switch" className="switch" aria-checked={r.on} aria-label={tr('Runs by itself: {what}', { what: r.text.slice(0, 60) })} aria-busy={going === r.id} disabled={!!going || (sel === r.id && dirty)} onClick={() => flip(r)}><i /></button>
            </div>
            {sel === r.id && form(edit(r))}
          </li>
        ))}
        {sel === 'new' && <li>{form(blankRow(config))}</li>}
      </ul>
      <div className="card-row wrap">
        {sel !== 'new' && <button type="button" className="card-btn" onClick={() => go('new')}>{tr('Add a scheduled task')}</button>}
        {going ? <span className="card-hint" role="status">{tr('Saving…')}</span> : <Note note={note} />}
      </div>
      <p className="card-hint sheet-foot">{tr('Every run uses tokens, like a task you give. Send the text once by hand first, and read under Usage what it cost.')}</p>
    </Sheet>
  );
}

// ---------- what was spent
function UsageSheet() {
  const config = useManage((s) => s.config);
  const usage = useManage((s) => s.usage);
  const loadUsage = useManage((s) => s.loadUsage);
  const open = useManage((s) => s.open);
  useEffect(() => { loadUsage(); const t = setInterval(loadUsage, 15_000); return () => clearInterval(t); }, []);
  const people = [{ id: 'manager', name: config.manager.person.name, role: tr('Manager'), model: config.defaults.model }, ...config.team.map((w) => ({ id: w.id, name: w.person.name, role: w.room, model: w.model || config.defaults.model }))];
  const num = (n) => <td className="num">{n ? count(n) : '–'}</td>;
  return (
    <Sheet title={tr('Usage')} sub={tr('Which model each one works with, and what their tasks used.')}>
      {!usage ? <p className="card-empty">{tr('Reading…')}</p> : (
        <>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>{tr('Who')}</th><th>{tr('Model')}</th><th className="num">{tr('Tasks')}</th><th className="num">{tr('Read')}</th><th className="num">{tr('From cache')}</th><th className="num">{tr('Written')}</th><th className="num">{tr('Cost, about')}</th></tr></thead>
              <tbody>
                {people.map((p) => {
                  const u = usage.workers[p.id];
                  const used = u ? Object.keys(u.models) : [];
                  return (
                    <tr key={p.id}>
                      <td><button type="button" className="linkish" onClick={() => open('team', p.id)}><b dir="auto">{p.name || p.role}</b></button><em>{p.role}</em></td>
                      <td>{p.model ? modelName(p.model) : tr('Default')}{used.length > 0 && <em>{tr('ran on {list}', { list: used.map(modelName).join(', ') })}</em>}</td>
                      <td className="num">{u?.tasks ?? '–'}</td>{num(u && u.in + u.cacheWrite)}{num(u?.cacheRead)}{num(u?.out)}
                      <td className="num">{u ? money(u.cost) : '–'}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot><tr><td colSpan={2}>{tr('Everyone')}</td><td className="num">{usage.total.tasks}</td>{num(usage.total.in + usage.total.cacheWrite)}{num(usage.total.cacheRead)}{num(usage.total.out)}<td className="num">{money(usage.total.cost)}</td></tr></tfoot>
            </table>
          </div>
          <p className="card-hint sheet-foot">
            {usage.since ? tr('Counted since {day}, over the last {n} tasks that are kept.', { day: day(usage.since), n: usage.kept }) : tr('Nothing is counted yet: the count starts with the next task.')}{' '}
            {tr('Tokens: read and written by the model; "from cache" is text it had already read, which costs far less. A task counts for whoever it was given to, with the helpers it called. The cost is Claude Code\'s own estimate at list prices: on a subscription it is not a bill, it shows how much of the plan went where.')}
          </p>
        </>
      )}
    </Sheet>
  );
}

// ---------- the furniture of a picture office
function OfficeSheet() {
  const config = useManage((s) => s.config);
  const { busy, note, setNote, save } = useSave();
  const file = useRef(null);
  const a = config.arrangement;
  const own = a.disabled > 0 || a.items > 0;
  const take = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    let arrangement;
    try { arrangement = JSON.parse(await f.text()); } catch { setNote({ text: tr('That file is not an arrangement: it is not JSON.'), bad: true }); return; }
    save('arrangement', { arrangement });
  };
  return (
    <Sheet title={tr('Office')} sub={tr('The rooms and the furniture everyone works in.')}>
      <div className="form">
        <div className="fld wide">
          <span className="fld-l">{tr('Furniture')}</span>
          <p className="card-now">{own ? tr('Your own arrangement. Put away from the kit: {off}. Added: {n}.', { off: a.disabled, n: a.items }) : tr('As the kit has it: nothing is moved.')}</p>
          <span className="card-hint">{tr('Arrange the office in the kit\'s editor (Office.html in the Office Game Kit), save, and bring the file here. Open offices show it within seconds. People walk behind what you add, and whoever\'s desk you put away moves to a spare one.')}</span>
          <div className="card-row">
            <input ref={file} type="file" accept="application/json,.json" hidden onChange={take} />
            <button type="button" className="card-btn main" disabled={busy} onClick={() => file.current?.click()}>{tr('Bring an arrangement…')}</button>
            {own && <button type="button" className="card-btn" disabled={busy} onClick={() => save('arrangement', {})}>{tr('Back to the kit\'s own')}</button>}
            <Note note={note} />
          </div>
        </div>
        <div className="fld wide">
          <span className="fld-l">{tr('Who sits where')}</span>
          <span className="card-hint">{tr('Desks, names and looks are per person, under Team.')} <a href="?plan=1" target="_blank" rel="noopener noreferrer">{tr('Show the desks and the walking routes')} ↗</a></span>
        </div>
      </div>
    </Sheet>
  );
}

// ---------- the system
function SystemSheet() {
  const sys = useManage((s) => s.config.system) ?? {};
  const muted = useOffice((s) => s.muted);
  const toggleMute = useOffice((s) => s.toggleMute);
  const [log, setLog] = useState(null);
  useEffect(() => { hq('config/history').then((j) => setLog(j.commits), () => setLog([])); }, []);
  return (
    <Sheet title={tr('System')} sub={tr('What is running, and what changed lately.')}>
      <div className="form">
        <div className="fld wide">
          <span className="fld-l">{tr('Running now')}</span>
          <ul className="card-list sys">
            {sys.commit && <li><b>{tr('This server')}</b><span className="mono">{sys.commit}</span></li>}
            {sys.office && <li><b>{tr('Office')}</b><span className="mono">{sys.office}</span></li>}
            {sys.claude && <li><b>Claude Code</b><span className="mono">{sys.claude}</span></li>}
          </ul>
          <span className="card-hint">{tr('Changes made in these sheets hold at once. New code, and anything changed by hand in the repository, arrives with the button below; it stops the tasks that are running.')}</span>
          <ProjectActions />
        </div>
        <div className="fld wide">
          <span className="fld-l">{tr('This screen')}</span>
          <button type="button" className="card-btn sound" onClick={toggleMute}>{muted ? tr('🔕 Sound is off') : tr('🔔 Sound is on')}</button>
          <ErrorSettings />
          <Services />
        </div>
        <div className="fld wide">
          <span className="fld-l">{tr('Lately')}</span>
          {!log ? <p className="card-empty">{tr('Reading…')}</p> : log.length === 0 ? <p className="card-empty">{tr('Nothing to show.')}</p> : (
            <ul className="card-list card-log sys-log">
              {log.map((c) => <li key={c.sha}><time>{clock(c.at)}</time><span><a href={c.url} target="_blank" rel="noopener noreferrer" dir="auto">{c.title}</a>{c.by && <i className="src"> · {c.by}</i>}</span></li>)}
            </ul>
          )}
        </div>
        <div className="form-foot wide">
          {sys.repo && <a className="card-btn" href={`https://github.com/${sys.repo}`} target="_blank" rel="noopener noreferrer">{tr('The repository')} ↗</a>}
          <button type="button" className="card-btn" onClick={signOut}>{tr('Sign out')}</button>
        </div>
      </div>
    </Sheet>
  );
}

const SHEETS = { board: Board, team: TeamSheet, skills: SkillsSheet, rules: RulesSheet, schedule: ScheduleSheet, usage: UsageSheet, office: OfficeSheet, system: SystemSheet };
export default function Sheets() {
  const sheet = useManage((s) => s.sheet);
  const config = useManage((s) => s.config);
  const Open = SHEETS[sheet];
  if (sheet === 'schedule' && !config?.schedule) return null; // a server that starts nothing by itself
  return Open && config ? <Open key={sheet} /> : null;
}
