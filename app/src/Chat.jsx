// The conversations with a person. The panel opens over the running log: first the topics (what was talked about, the
// latest first), then the one that was picked, which goes on from there. The manager answers, or hands work to the team;
// each piece of work shows here as it goes, and its answer and pull request come back here. Closed, it goes on listening
// to him, so that a new answer puts a mark on him. What was being written is kept, for each topic.
// A server that keeps no topics has one conversation, with the manager: then that is what opens.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useOffice } from './store.js';
import { useManage } from './manage.js';
import { ask, api, Answer, Pr, Quote, Task, when, LIVE } from './Tasks.jsx';
import { markRead } from './work.js';
import { useAttach, AttachButton, Added, SentFiles } from './Files.jsx';
import { useMic, MicButton, MicLine } from './Mic.jsx';
import { draftOf, keepDraft } from './drafts.js';
import Proposals from './Proposal.jsx';
import Mails from './Mail.jsx';
import Icon from './Icon.jsx';
import { spentLine } from './spent.js';
import { tr, dirOf } from './text.js';

const LONG = 900;
const go = (chatTopic) => useOffice.setState({ chatTopic });

function Said({ text }) {
  const [all, setAll] = useState(false);
  if (text.length <= LONG || all) return <Answer text={text} />;
  return <><Answer text={`${text.slice(0, LONG).replace(/\s+\S*$/, '')} …`} /><button type="button" className="linkish" onClick={() => setAll(true)}>{tr('Show all')}</button></>;
}

// Asks again and again while `url` is set, more often while something moves -> { data, error, none, load }
function usePoll(url, moves) {
  const [s, set] = useState({});
  const again = useRef(async () => {});
  const fast = useRef(moves); fast.current = moves;
  useEffect(() => {
    if (!url) { again.current = async () => {}; return undefined; }
    let timer; let gone = false; let seq = 0;
    const load = async () => {
      clearTimeout(timer);
      const my = ++seq; let wait = 10_000;
      try {
        const data = await ask(url);
        if (gone || my !== seq) return;
        set({ url, data, error: '' });
        if (fast.current(data)) wait = 2000;
      } catch (e) {
        if (gone || my !== seq) return;
        set((p) => ({ url, data: p.url === url ? p.data : undefined, error: e.message, none: !!e.none || e.status === 404 }));
      }
      timer = setTimeout(load, wait);
    };
    again.current = load; load();
    return () => { gone = true; clearTimeout(timer); };
  }, [url]);
  const mine = s.url === url ? s : {};
  return { data: mine.data, error: mine.error ?? '', none: !!mine.none, load: useCallback(() => again.current(), []) };
}
const topicMoves = (d) => d.topics.some((t) => LIVE.has(t.state));
const chatMoves = (d) => LIVE.has(d.chat?.state) || d.tasks?.some((t) => LIVE.has(t.state));

const Face = ({ a, news }) => <span className="dept-face" style={{ background: a?.color }}><Icon kind={a?.id === 'manager' ? 'manager' : a?.kind} size={18} />{news && <i className="news-dot" />}</span>;
const Close = () => <button type="button" className="card-x" onClick={useOffice.getState().closeChat} aria-label={tr('Close the chat')}>×</button>;

function Topics({ a, name, list }) {
  const [shown, setShown] = useState(30);
  const boss = useOffice((s) => s.agents.manager?.name) ?? tr('The manager');
  const { data, error } = list;
  const topics = data?.topics ?? [];
  return (
    <>
      <header className="chat-head">
        <Face a={a} />
        <div><h1 dir="auto">{name}</h1><p>{a?.id === 'manager' ? tr('Manager') : a?.title}{topics.length > 0 && ` · ${topics.length === 1 ? tr('1 topic') : tr('{n} topics', { n: topics.length })}`}</p></div>
        <Close />
      </header>
      <button type="button" className="card-btn main topic-new" onClick={() => go('new')}>{tr('+ New topic')}</button>
      <div className="chat-list">
        {!data && !error && <p className="card-empty">{tr('Loading…')}</p>}
        {data && !topics.length && <div className="chat-empty"><b>{tr('Nothing was said here yet.')}</b><p>{tr('Start a topic: it stays in this list, and you can go on with it whenever you like.')}</p></div>}
        {topics.length > 0 && <ul className="topics">{topics.slice(0, shown).map((t) => (
          <li key={t.id}><button type="button" className={`topic ${t.news || t.unread ? 'new' : ''}`} onClick={() => go(t.id)}>
            <b dir={dirOf(t.title)}>{t.title}</b>
            {t.last && <small dir={dirOf(t.last)}>{t.last}</small>}
            <span>
              {(t.news || t.unread) && <i className="news-dot" role="img" aria-label={tr('New answer')} />}
              <time dateTime={new Date(t.at).toISOString()}>{when(t.at)}</time>
              {LIVE.has(t.state) && <i className="task-st running">{t.state === 'queued' ? tr('waiting') : tr('working')}</i>}
              {(t.state === 'failed' || t.state === 'interrupted') && <i className="task-st failed">{tr('did not finish')}</i>}
              {t.waiting && <i className="ask">{tr('Waiting for you')}</i>}
              {t.aboutName && <i className="task-about">{t.aboutName}</i>}
              {t.scheduled && <i className="task-about">{tr('Scheduled')}</i>}
              {t.handed && <i className="task-about">{tr('From {name}', { name: boss })}</i>}
            </span>
          </button></li>
        ))}</ul>}
        {topics.length > shown && <button type="button" className="linkish" onClick={() => setShown(shown + 60)}>{tr('Show earlier')}</button>}
      </div>
      {error && <p className="task-error" role="alert">{error}</p>}
    </>
  );
}

// One conversation. `topic`: its id, or 'new'; none: the only one that an older server has.
function Talk({ who, a, name, topic, about = [], changed }) {
  const agents = useOffice((s) => s.agents);
  const open = useOffice((s) => s.chatOpen);
  const call = useOffice((s) => s.chatCall);
  const openProfile = useOffice((s) => s.openProfile);
  const key = topic === 'new' ? `new ${who}` : topic ?? '';
  const [whole, setWhole] = useState(false);
  const { data: d, error: offline, load } = usePoll(topic === 'new' ? null : topic ? `/hq/chat?topic=${encodeURIComponent(topic)}${whole ? '&all=1' : ''}` : '/hq/chat', chatMoves);
  const kept = useRef(null); if (d) kept.current = d; // while the earlier part is on its way, what is shown stays
  const { chat, tasks = [] } = d ?? kept.current ?? {};
  const [text, setText] = useState(() => draftOf(key));
  const [on, setOn] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fresh, setFresh] = useState(false); // "new conversation" asked
  const files = useAttach();
  const list = useRef(null), box = useRef(null), stick = useRef(true);
  const write = (x) => { setText(x); keepDraft(key, x); };
  const mic = useMic(text, write, busy);

  // on a phone the keyboard would cover the answer he came to read
  useEffect(() => { if (call && open) { down(); if (!topic) load(); if (topic === 'new' || matchMedia('(pointer: fine)').matches) box.current?.focus(); } }, [call]);
  // new lines are shown, unless someone scrolled up to read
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
    ask('/hq/chat/seen', { at: news, ...(topic ? { topic } : {}) }).then(() => { load(); changed(); }, () => { told.current = null; });
  };
  const down = () => { stick.current = true; setUp(false); if (list.current) list.current.scrollTop = list.current.scrollHeight; look.current(); };
  useEffect(() => { look.current(); if (!topic) useOffice.setState({ chatNews: !!news && told.current !== news }); }, [news, open, covered, mark]);
  useEffect(() => {
    const seen = () => look.current();
    window.addEventListener('focus', seen); document.addEventListener('visibilitychange', seen);
    return () => { window.removeEventListener('focus', seen); document.removeEventListener('visibilitychange', seen); };
  }, []);
  useLayoutEffect(() => { const b = box.current; if (b) { b.style.height = 'auto'; b.style.height = `${Math.min(180, b.scrollHeight + 2)}px`; } }, [text, open]); // hidden, it has no height to measure

  const doing = async (fn) => { setBusy(true); setError(''); try { await fn(); await load(); changed(); } catch (e) { setError(e.message); } setBusy(false); };
  const live = LIVE.has(chat?.state);
  const held = live && !chat.chat && !!topic; // a task takes the next message when its answer is there; the manager at any time
  const ready = (text.trim() || files.some) && !files.busy && !busy && !held && (topic === 'new' || d);
  const subject = on || about[0]?.id;
  const send = () => {
    if (!ready) return;
    stick.current = true;
    doing(async () => {
      const body = { text, ...files.body };
      if (topic === 'new') {
        const made = who === 'manager' ? await ask('/hq/chat', { ...body, topic }) : await api('', { agent: who, ...body, ...(about.length > 1 ? { about: subject } : {}) });
        keepDraft(key, '');
        const s = useOffice.getState();
        if (s.chatTopic === 'new' && s.chatWith === who) go(made.id); // unless he went elsewhere meanwhile
        return;
      }
      if (topic && !chat.chat) await api(`/${topic}/reply`, body); else await ask('/hq/chat', { ...body, ...(topic ? { topic } : {}) });
      write(''); files.clear();
    });
  };
  useEffect(() => { if (!topic) useOffice.setState({ chatBusy: live }); }, [live]);
  const task = (id) => tasks.find((t) => t.id === id);
  const running = tasks.filter((t) => LIVE.has(t.state));
  const role = who === 'manager' ? tr('Manager') : a?.title;
  const last = new Map(); // the latest answer of each piece of work carries its pull request
  for (const [i, x] of (chat?.turns ?? []).entries()) if (x.who === 'worker') last.set(x.task, i);

  return (
    <div className="chat-talk" {...files.drop}>
      <header className="chat-head">
        {topic ? <button type="button" className="chat-back" aria-label={tr('All topics')} title={tr('All topics')} onClick={() => go(null)}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button> : <Face a={a} news={news} />}
        <div><h1 dir="auto">{name}</h1><p className="chat-topic" title={chat?.title}>{live ? tr('{role} · working', { role }) : running.length ? tr('{role} · {n} at work for you', { role, n: running.length }) : topic === 'new' ? tr('New topic') : topic ? <bdi dir={dirOf(chat?.title)}>{chat?.title}</bdi> : role}</p></div>
        {topic && topic !== 'new' && <button type="button" className="chat-x" title={tr('A new conversation: it starts without this one in mind')} onClick={() => go('new')}>{tr('New topic')}</button>}
        {!topic && chat && !live && (fresh
          ? <span className="chat-new">{tr('Start over?')} <button type="button" className="link" disabled={busy} onClick={() => { setFresh(false); doing(() => ask('/hq/chat/new', {})); }}>{tr('Yes')}</button><button type="button" className="link" onClick={() => setFresh(false)}>{tr('No')}</button></span>
          : <button type="button" className="chat-x" title={tr('A new conversation: he starts without this one in mind')} onClick={() => setFresh(true)}>{tr('New chat')}</button>)}
        <Close />
      </header>

      <div className="chat-list" ref={list} role="log" onScroll={(e) => { const n = e.currentTarget; stick.current = n.scrollHeight - n.scrollTop - n.clientHeight < 60; setUp(!stick.current); if (stick.current) look.current(); }}>
        {topic && topic !== 'new' && !chat && !offline && <p className="card-empty">{tr('Loading…')}</p>}
        {(topic === 'new' || (!topic && d && !chat)) && <div className="chat-empty"><b>{tr('Tell {name} what you need.', { name })}</b><p>{who === 'manager' ? tr('He answers, or hands the work to whoever it belongs to. Their answers and pull requests come back here.') : tr('The answer comes back here. Code changes come back as a draft PR; nothing is merged without your click.')}</p></div>}
        {chat?.earlier > 0 && !whole && <button type="button" className="linkish" onClick={() => { stick.current = false; setWhole(true); }}>{tr('Show {n} earlier messages', { n: chat.earlier })}</button>}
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
          const by = x.who === 'worker' ? agents[x.agent] : null;
          const t = by && last.get(x.task) === i ? task(x.task) : null;
          return (
            <div key={i} className={`msg ${x.who}`}>
              {by && <b className="msg-who" style={{ color: by.color }}>{by.name} <em>{by.title}</em></b>}
              <Said text={x.text} />
              <Quote q={x.quote} />
              <SentFiles files={x.files} />
              {t && [t.pr, ...(t.more ?? []), t.ask].filter(Boolean).map((p) => <Pr key={`${p.repo}#${p.number}`} t={t} p={p} busy={busy} act={(what, body) => doing(() => api(`/${t.id}/${what}`, body))} />)}
              <time>{when(x.at)}</time>
            </div>
          );
        })}
        {chat && [chat.pr, ...(chat.more ?? []), chat.ask].filter(Boolean).map((p) => <Pr key={`${p.repo}#${p.number}`} t={chat} p={p} busy={busy} act={(what, body) => doing(() => api(`/${chat.id}/${what}`, body))} />)}
        {chat && <><Proposals t={chat} reload={load} /><Mails t={chat} reload={load} /></>}
        {chat?.unread && <button type="button" className="card-btn" disabled={busy} onClick={() => doing(() => markRead([{ id: chat.id, at: chat.turns.findLast((x) => x.who === 'agent')?.at }]))}>✓ {tr('Mark as read')}</button>}
        {live && <p className="chat-now"><span className="dots"><i /><i /><i /></span><span>{chat.state === 'queued' ? tr('Waiting for a free place') : chat.now || tr('Thinking…')}</span><button type="button" className="link" disabled={busy} onClick={() => doing(() => api(`/${chat.id}/stop`, {}))}>{tr('Stop')}</button></p>}
      </div>

      {news && up && <button type="button" className="chat-news" onClick={down}><i className="news-dot" />{tr('Something new')} ↓</button>}
      {(error || offline) && <p className="task-error" role="alert">{error || offline}</p>}
      {topic === 'new' && who !== 'manager' && about.length > 1 && <div className="pick about" role="group" aria-label={tr('About')}><span>{tr('About')}</span>{about.map((x) => <button key={x.id} type="button" className={subject === x.id ? 'on' : ''} aria-pressed={subject === x.id} title={x.hint} onClick={() => setOn(x.id)}>{x.name}</button>)}</div>}
      <Added files={files} />
      <MicLine mic={mic} />
      <form className="chat-box" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <AttachButton files={files} disabled={busy} />
        <textarea ref={box} rows={1} dir="auto" value={text} placeholder={held ? tr('You can send when the answer is here') : tr('Write to {name}…', { name })} aria-label={tr('Write to {name}…', { name })} onPaste={files.onPaste} onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); } }} />
        <MicButton mic={mic} disabled={busy} />
        <button disabled={!ready} aria-label={tr('Send')}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20V5M5 12l7-7 7 7" /></svg></button>
      </form>
      {chat?.usage && <p className="chat-spent" title={tr('What this conversation used, without the team\'s work: an estimate at list prices')}>{spentLine(chat.usage)}</p>}
    </div>
  );
}

export default function Chat() {
  const open = useOffice((s) => s.chatOpen);
  const close = useOffice((s) => s.closeChat);
  const who = useOffice((s) => s.chatWith);
  const topic = useOffice((s) => s.chatTopic);
  const a = useOffice((s) => s.agents[s.chatWith]);
  const [old, setOld] = useState(false); // a server without topics
  const boss = usePoll(old ? null : '/hq/topics?agent=manager', topicMoves);
  const theirs = usePoll(!old && open && who !== 'manager' ? `/hq/topics?agent=${encodeURIComponent(who)}` : null, topicMoves);
  const mine = who === 'manager' ? boss : theirs;
  const changed = useCallback(() => { boss.load(); theirs.load(); }, [boss.load, theirs.load]);
  useEffect(() => { if (boss.none && !boss.data) setOld(true); }, [boss.none, boss.data]);
  useEffect(() => { useOffice.setState({ hasTopics: !old && !!boss.data }); }, [old, !!boss.data]);
  useEffect(() => { useOffice.setState({ hasChat: true }); return () => useOffice.setState({ hasChat: false, hasTopics: false, chatOpen: false, chatBusy: false, chatNews: false }); }, []);
  // his marks in the office; the topic that is on the screen has its own
  const chats = (boss.data?.topics ?? []).filter((t) => t.chat);
  const news = chats.some((t) => t.news && !(open && topic === t.id));
  const busy = chats.some((t) => LIVE.has(t.state));
  useEffect(() => { if (boss.data) useOffice.setState({ chatNews: news, chatBusy: busy }); }, [!!boss.data, news, busy]);
  const covered = [useOffice((s) => !!(s.profile || s.dept)), useManage((s) => !!s.sheet)].some(Boolean);
  useEffect(() => {
    if (!open || covered) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !e.isComposing) close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, covered, close]);
  const name = a?.name ?? (who === 'manager' ? tr('The manager') : who);
  return (
    <aside className="panel chat" hidden={!open} aria-label={tr('Chat with {name}', { name })}>
      {old ? <Talk who="manager" a={a} name={name} changed={changed} />
        : topic ? <Talk key={`${who} ${topic}`} who={who} a={a} name={name} topic={topic} about={mine.data?.about} changed={changed} />
          : <Topics key={who} a={a} name={name} list={mine} />}
    </aside>
  );
}
