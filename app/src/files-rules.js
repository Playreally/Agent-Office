// Which of the chosen files can be added to a message.
import { tr } from './text.js';

export const sizeOf = (n) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1).replace(/\.0$/, '')} MB`);
export const isPicture = (type) => /^image\/(png|jpeg|gif|webp)$/.test(type ?? '');

export function pick(files, have, { most, atOnce }) {
  const big = files.filter((f) => f.size > most); const empty = files.filter((f) => !f.size);
  const fit = files.filter((f) => f.size && f.size <= most);
  const take = fit.slice(0, Math.max(0, atOnce - have));
  const refused = [
    big.length ? tr('{name}: a file can be up to {size}.', { name: big.map((f) => f.name).join(', '), size: sizeOf(most) }) : '',
    empty.length ? tr('{name}: the file is empty.', { name: empty.map((f) => f.name).join(', ') }) : '',
    take.length < fit.length ? tr('Up to {n} files in one message.', { n: atOnce }) : '',
  ].filter(Boolean).join(' ');
  return { take, refused };
}
