// A mail that a worker wrote in your name and that waits for your click: every address and the whole text, as it will
// go out. The mail server may ask a question of its own before it sends; it is shown in its words, with all its choices.
import { useState } from 'react';
import { api } from './ask.js';
import { useBoard } from './work.js';
import { tr, dirOf } from './text.js';

function Mail({ t, m, reload }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const act = async (what, more) => {
    setBusy(true); setError('');
    try { await api(`/${t.id}/${what}`, { mail: m.id, ...more }); } catch (e) { setError(e.message); }
    setBusy(false); reload?.(); if (useBoard.getState().on) useBoard.getState().load();
  };
  const live = t.state === 'queued' || t.state === 'running';
  const people = [[tr('To'), m.to], [tr('Cc'), m.cc], [tr('Bcc'), m.bcc]].filter(([, l]) => l.length);
  const sending = busy || m.state === 'sending';
  return (
    <section className="prop mail" aria-label={tr('A mail that waits for you')}>
      <h4>{m.reply ? tr('A reply in your name') : tr('A mail in your name')}<span className="h-note">{m.from}</span></h4>
      <dl>
        {people.map(([k, l]) => <div key={k} className="text"><dt>{k}</dt><dd dir="ltr">{l.join(', ')}</dd></div>)}
        {m.about && <div className="text"><dt>{tr('In reply to')}</dt><dd dir="auto">{m.about}</dd></div>}
        {m.subject && <div className="text"><dt>{tr('Subject')}</dt><dd dir={dirOf(m.subject)}>{m.subject}</dd></div>}
      </dl>
      <div className="mail-body" dir={dirOf(m.body)}>{m.body}</div>
      {m.signature && <p className="card-hint">{tr('The signature of the mailbox is added.')}</p>}
      {m.question && <div className="mail-ask"><p className="mail-msg" dir="auto">{m.question.message.replace(/\*\*/g, '')}</p>{m.question.title && <b dir="auto">{m.question.title}</b>}</div>}
      {m.state === 'unsure' && <p className="task-error" role="alert">{tr('The connection broke while it was being sent, so it may have gone out. Look in the mailbox, under Sent, before you write it again.')}</p>}
      {(error || m.error) && m.state !== 'unsure' && <p className="task-error" role="alert">{error || m.error}</p>}
      {error && m.state === 'unsure' && <p className="task-error" role="alert">{error}</p>}
      {live ? <p className="card-hint">{tr('You can send it when the work is finished.')}</p> : (
        <div className="card-row wrap">
          {m.state === 'asking' && m.question ? m.question.options.map((o) => <button key={o.id} type="button" className="card-btn" disabled={sending} onClick={() => act('send', { choice: o.id })}>{o.label}</button>)
            : m.state !== 'unsure' && <button type="button" className="card-btn approve" disabled={sending} onClick={() => act('send')}>{sending ? tr('Sending…') : tr('Send')}</button>}
          <button type="button" className="card-btn" disabled={sending} onClick={() => act('discard')}>{m.state === 'unsure' ? tr('Take it off my list') : tr('Do not send')}</button>
        </div>
      )}
    </section>
  );
}
export default function Mails({ t, reload }) {
  return t.mails?.length ? t.mails.map((m) => <Mail key={m.id} t={t} m={m} reload={reload} />) : null;
}
