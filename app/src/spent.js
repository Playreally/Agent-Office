// How what a task used is written: tokens, a model's name, money.
import { tr } from './text.js';

// 1234 -> 1.2k, 1234567 -> 1.23M
export const count = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}k` : String(Math.round(n || 0)));
export const money = (n) => (!n ? '$0' : n < 0.01 ? '<$0.01' : `$${n.toFixed(n < 100 ? 2 : 0)}`);
// claude-opus-5-6 -> Opus 5.6 ; an alias stays a word
export const modelName = (m) => {
  if (!m) return '';
  const x = /^claude-([a-z]+)-(\d+)(?:-(\d+))?/.exec(m);
  const word = (x ? x[1] : m).replace(/^./, (c) => c.toUpperCase());
  return x ? `${word} ${x[2]}${x[3] ? `.${x[3]}` : ''}` : word;
};
// what a task or a person spent, in one line
export const spentLine = (u) => [modelName(u.model), tr('{n} in', { n: count((u.in ?? 0) + (u.cacheWrite ?? 0)) }), tr('{n} from cache', { n: count(u.cacheRead ?? 0) }), tr('{n} out', { n: count(u.out ?? 0) }), `≈ ${money(u.cost)}`].filter(Boolean).join(' · ');
