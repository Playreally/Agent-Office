// The conversation with the manager. It opens over the running log when he or his sign is clicked; closed, it goes on
// listening, so that a new answer puts a mark on him, and what was being written is kept. He answers, or hands work to the team; each piece of work
// shows here as it goes, and its answer and pull request come back here.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useOffice } from './store.js';
import { useManage } from './manage.js';
import { ask, api, Answer, Pr, Task, when, LIVE } from './Tasks.jsx';
import { useAttach, AttachButton, Added, SentFiles } from './Files.jsx';
import Proposals from './Proposal.jsx';
import Mails from './Mail.jsx';
import Icon from './Icon.jsx';
import { spentLine } from './spent.js';
import { tr } from './text.js';

const DRAFT = 'agent-office-chat-draft';
const saved = () => { try { return localStorage.getItem(DRAFT) ?? ''; } catch { return ''; } };
const LONG = 900;

function Said({ text }) {
  const [all, setAll] = useState(false);
  if (text.length <= LONG || all) return <Answer text={text} />;
  return <><Answer text={`${text.slice(0, LONG).replace(/\s+\S*$/, '')} …`} /><button type="button" className="linkish" onClick={() => setAll(true)}>{tr('Show all')}</button></>;
}

export default function Chat() {
  const agents = useOffice((s) => s.agents);
  const open = useOffice((s) => s.chatOpen);
  const close = useOffice((s) => s.closeChat);
  const call = useOffice((s) => s.chatCall);
  const openProfile = useOffice((s) => s.openProfile);
  const boss = agents.manager;
  const [d, setD] = useState(null); // { chat, tasks }
  const [text, setText] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fresh, setFresh] = useState(false); // "new conversation" asked
  const files = useAttach();
  const list = useRef(null), box = useRef(null), timer = useRef(0), stick = useRef(true), seq = useRef(0);

  const load = useCallback(async () => {
    clearTimeout(timer.current);
    const my = ++seq.current;
    let wait = 10_000;
    try {
      const r = await ask('/hq/chat');
      if (my !== seq.current) return;
      setD(r); setError('');
      if (LIVE.has(r.chat?.state) || r.tasks?.some((t) => LIVE.has(t.state))) wait = 2000;
    } catch (e) { if (my !== seq.current) return; setError(e.message); setD((p) => p ?? { chat: null }); }
    timer.current = setTimeout(load, wait);
  }, []);
  useEffect(() => { useOffice.setState({ hasChat: true }); load(); return () => { seq.current++; clearTimeout(timer.current); useOffice.setState({ hasChat: false, chatOpen: false, chatBusy: false }); }; }, [load]);
  // on a phone the keyboard would cover the answer he came to read
  useEffect(() => { if (call && open) { down(); load(); if (matchMedia('(pointer: fine)').matches) box.current?.focus(); } }, [call]);
  useEffect(() => { try { localStorage.setItem(DRAFT, text); } catch { /* private window */ } }, [text]);
  // new lines are shown, unless someone scrolled up to read
  const { chat, tasks = [] } = d ?? {};
  const mark = `${chat?.id}|${chat?.turns.length}|${chat?.state}|${chat?.proposals?.map((p) => p.id).join()}|${chat?.mails?.map((m) => `${m.id}${m.state}`).join()}`;
  useLayoutEffect(() => { if (stick.current && list.current) list.current.scrollTop = list.current.scrollHeight; }, [mark]);
  // An answer or a report is news until it was really on the screen: the chat open, the page in front, no card or sheet
  // over it, and the list at its end. The server keeps it, so the phone and the computer agree.
  const news = chat?.news ?? null;
  const covered = [useOffice((s) => !!(s.profile || s.dept)), useManage((s) => !!s.sheet)].some(Boolean);
  const [up, setUp] = useState(false); // scrolled up
  const told = useRef(null);
  const look = useRef(() => {});
  look.current = () => {
    if (!news || told.current === news || !open || covered || !stick.current || document.hidden || !document.hasFocus()) return;
    told.current = news;
    ask('/hq/chat/seen', { at: news }).then(load, () => { told.current = null; });
  };
  const down = () => { stick.current = true; setUp(false); if (list.current) list.current.scrollTop = list.current.scrollHeight; look.current(); };
  useEffect(() => { look.current(); useOffice.setState({ chatNews: !!news && told.current !== news }); }, [news, open, covered, mark]);
  useEffect(() => {
    if (!open || covered) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !e.isComposing) close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, covered, close]);
  useEffect(() => {
    const on = () => look.current();
    window.addEventListener('focus', on); document.addEventListener('visibilitychange', on);
    return () => { window.removeEventListener('focus', on); document.removeEventListener('visibilitychange', on); useOffice.setState({ chatNews: false }); };
  }, []);
  useLayoutEffect(() => { const b = box.current; if (b) { b.style.height = 'auto'; b.style.height = `${Math.min(180, b.scrollHeight + 2)}px`; } }, [text, open]); // hidden, it has no height to measure

  const doing = async (fn) => { setBusy(true); setError(''); try { await fn(); await load(); } catch (e) { setError(e.message); } setBusy(false); };
  const ready = (text.trim() || files.some) && !files.busy && !busy;
  const send = () => { if (ready) { stick.current = true; doing(async () => { await ask('/hq/chat', { text, ...files.body }); setText(''); files.clear(); }); } };
  const live = LIVE.has(chat?.state);
  useEffect(() => { useOffice.setState({ chatBusy: live }); }, [live]);
  const task = (id) => tasks.find((t) => t.id === id);
  const running = tasks.filter((t) => LIVE.has(t.state));
  const name = boss?.name ?? tr('The manager');
  const last = new Map(); // the latest answer of each piece of work carries its pull request
  for (const [i, x] of (chat?.turns ?? []).entries()) if (x.who === 'worker') last.set(x.task, i);

  return (
    <aside {...files.drop} className="panel chat" hidden={!open} aria-label={tr('Chat with {name}', { name })}>
      <header className="chat-head">
        <span className="dept-face" style={{ background: boss?.color }}><Icon kind="manager" size={18} />{news && <i className="news-dot" />}</span>
        <div><h1 dir="auto">{name}</h1><p>{live ? tr('Manager · working') : running.length ? tr('Manager · {n} at work for you', { n: running.length }) : tr('Manager')}</p></div>
        {chat && !live && (fresh
          ? <span className="chat-new">{tr('Start over?')} <button type="button" className="link" disabled={busy} onClick={() => { setFresh(false); doing(() => ask('/hq/chat/new', {})); }}>{tr('Yes')}</button><button type="button" className="link" onClick={() => setFresh(false)}>{tr('No')}</button></span>
          : <button type="button" className="chat-x" title={tr('A new conversation: he starts without this one in mind')} onClick={() => setFresh(true)}>{tr('New chat')}</button>)}
        <button type="button" className="card-x" onClick={close} aria-label={tr('Close the chat')}>×</button>
      </header>

      <div className="chat-list" ref={list} role="log" onScroll={(e) => { const n = e.currentTarget; stick.current = n.scrollHeight - n.scrollTop - n.clientHeight < 60; setUp(!stick.current); if (stick.current) look.current(); }}>
        {d && !chat && <div className="chat-empty"><b>{tr('Tell {name} what you need.', { name })}</b><p>{tr('He answers, or hands the work to whoever it belongs to. Their answers and pull requests come back here.')}</p></div>}
        {(chat?.turns ?? []).map((x, i) => {
          if (x.who === 'assign') {
            const t = task(x.task);
            return (
              <div key={i} className="chat-work">
                <p><Icon kind={agents[x.agent]?.kind} size={13} /> {tr('Handed to')} <button type="button" className="linkish" onClick={() => openProfile(x.agent)}>{agents[x.agent]?.name ?? x.agent}</button></p>
                {t ? <ul className="tasks"><Task t={t} reload={load} /></ul> : <span dir="auto">{x.text}</span>}
              </div>
            );
          }
          const who = x.who === 'worker' ? agents[x.agent] : null;
          const t = who && last.get(x.task) === i ? task(x.task) : null;
          return (
            <div key={i} className={`msg ${x.who}`}>
              {who && <b className="msg-who" style={{ color: who.color }}>{who.name} <em>{who.title}</em></b>}
              <Said text={x.text} />
              <SentFiles files={x.files} />
              {t && [t.pr, ...(t.more ?? []), t.ask].filter(Boolean).map((p) => <Pr key={`${p.repo}#${p.number}`} t={t} p={p} busy={busy} act={(what, body) => doing(() => api(`/${t.id}/${what}`, body))} />)}
              <time>{when(x.at)}</time>
            </div>
          );
        })}
        {chat && [chat.pr, ...(chat.more ?? []), chat.ask].filter(Boolean).map((p) => <Pr key={`${p.repo}#${p.number}`} t={chat} p={p} busy={busy} act={(what, body) => doing(() => api(`/${chat.id}/${what}`, body))} />)}
        {chat && <><Proposals t={chat} reload={load} /><Mails t={chat} reload={load} /></>}
        {live && <p className="chat-now"><span className="dots"><i /><i /><i /></span><span>{chat.now || tr('Thinking…')}</span><button type="button" className="link" disabled={busy} onClick={() => doing(() => api(`/${chat.id}/stop`, {}))}>{tr('Stop')}</button></p>}
      </div>

      {news && up && <button type="button" className="chat-news" onClick={down}><i className="news-dot" />{tr('Something new')} ↓</button>}
      {error && <p className="task-error" role="alert">{error}</p>}
      <Added files={files} />
      <form className="chat-box" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <AttachButton files={files} disabled={busy} />
        <textarea ref={box} rows={1} dir="auto" value={text} placeholder={tr('Write to {name}…', { name })} aria-label={tr('Write to {name}…', { name })} onPaste={files.onPaste} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); } }} />
        <button disabled={!ready} aria-label={tr('Send')}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20V5M5 12l7-7 7 7" /></svg></button>
      </form>
      {chat?.usage && <p className="chat-spent" title={tr('What this conversation used, without the team\'s work: an estimate at list prices')}>{spentLine(chat.usage)}</p>}
    </aside>
  );
}
