// What was being written in a conversation, kept on this device for each topic until it is sent.
const KEY = 'agent-office-chat-drafts';
const MOST = 30; // the oldest go first
const read = (store) => { try { const d = JSON.parse(store.getItem(KEY)); return Array.isArray(d) ? d.filter((x) => Array.isArray(x) && typeof x[1] === 'string') : []; } catch { return []; } };
const local = () => { try { return globalThis.localStorage; } catch { return null; } };

export const draftOf = (topic, store = local()) => (store ? read(store).find(([k]) => k === topic)?.[1] ?? '' : '');
export function keepDraft(topic, text, store = local()) {
  if (!store) return;
  const rest = read(store).filter(([k]) => k !== topic);
  try { store.setItem(KEY, JSON.stringify((text ? [...rest, [topic, text]] : rest).slice(-MOST))); } catch { /* private window */ }
}
