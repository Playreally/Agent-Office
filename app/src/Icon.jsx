// A small drawn icon for each kind of work, so that a desk says what it is for before its text is read.
const P = {
  manager: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
  backend: 'M4 5h16v5H4zM4 14h16v5H4zM7.5 7.5h.01M7.5 16.5h.01',
  frontend: 'M3 5h18v14H3zM3 9h18M6 7h.01',
  mobile: 'M7 8h10a4 4 0 0 1 4 4.6l-.7 3.6a2.3 2.3 0 0 1-4 1L14.5 15h-5l-1.8 2.2a2.3 2.3 0 0 1-4-1L3 12.6A4 4 0 0 1 7 8zM8 10.5v3M6.5 12h3M15.5 11h.01M17.5 13h.01',
  data: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',
  design: 'M4 10v4h3l8 4V6l-8 4zM18 9.5a4 4 0 0 1 0 5',
  docs: 'M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5',
  security: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4',
  devops: 'M7 18a4 4 0 0 1-.5-7.97A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9zM12 11v5M10 14l2 2 2-2',
  dept: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 19c.5-3.5 2.5-5 5.5-5s5 1.5 5.5 5M16 11a2.5 2.5 0 1 0 0-5M16 14c2.8 0 4.7 1.5 5.3 4.5',
  other: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21c.7-4.5 3.3-6.5 7.5-6.5s6.8 2 7.5 6.5',
};
export default function Icon({ kind, size = 14 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[kind] ?? P.other} /></svg>;
}
