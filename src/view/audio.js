// 効果音はすべてその場で合成する（音声素材ファイルなし）。
let ctx = null;

export function unlockAudio() {
  const Ctx = window.AudioContext ?? window.webkitAudioContext;
  if (!ctx && Ctx) ctx = new Ctx();
  if (ctx?.state === 'suspended') ctx.resume();
}

function tone(type, from, to, dur, vol = 0.12, delay = 0) {
  if (ctx?.state !== 'running') return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

export const SFX = {
  start: () => tone('square', 520, 1040, 0.25),
  punch: () => tone('triangle', 260, 620, 0.12, 0.2),
  slide: () => tone('sawtooth', 700, 180, 0.3, 0.06),
  hit: () => { tone('square', 900, 200, 0.12); tone('sine', 1300, 1900, 0.35, 0.08, 0.08); },
  crash: () => tone('triangle', 160, 50, 0.25, 0.25),
  witness: () => { tone('square', 660, 660, 0.09, 0.09); tone('square', 660, 880, 0.18, 0.09, 0.12); },
  penalty: () => { tone('sawtooth', 440, 110, 0.6, 0.1); },
  tag: () => { tone('sine', 500, 900, 0.1, 0.18); tone('sine', 700, 1200, 0.12, 0.15, 0.09); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.18, 0.09, i * 0.12)),
  lose: () => [392, 330, 262].forEach((f, i) => tone('triangle', f, f * 0.95, 0.25, 0.18, i * 0.18)),
};
