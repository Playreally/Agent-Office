// A short beep (WebAudio). The browser blocks sound until the user has clicked the page.
let ctx = null;
let last = 0;
export function alarmSound(severity = 'major') {
  const now = Date.now();
  if (now - last < 2500) return;
  last = now;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    const seq = severity === 'critical' ? [988, 659, 988, 659, 988, 659] : severity === 'minor' ? [660] : severity === 'moderate' ? [740, 740] : [880, 620, 880, 620];
    seq.forEach((f, i) => o.frequency.setValueAtTime(f, t + i * 0.14));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.02);
    const end = seq.length * 0.14;
    g.gain.setValueAtTime(0.06, t + end - 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + end);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + seq.length * 0.14 + 0.02);
  } catch {}
}

// A new answer: two soft notes, far from the alarm. The page may be in the background, or the browser may still block
// sound: then it stays silent, and does not ring late.
export async function answerSound() {
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 800))]);
    if (ctx.state !== 'running') return;
    [[587, 0], [880, 0.16]].forEach(([f, after]) => {
      const t = ctx.currentTime + 0.02 + after;
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      o.connect(g).connect(ctx.destination);
      o.start(t); o.stop(t + 0.72);
    });
  } catch { /* no sound here */ }
}
// The browser lets a page sound only after a touch or a key: from the first one on, it may.
export function allowSound() {
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch { /* no sound here */ }
}
