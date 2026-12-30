// 効果音とBGMの出口。どちらもその場で合成する（音声素材ファイルなし）。
import { createPlayer, songFor } from './music.js';
import { save } from './save.js';

const LEVELS = [0, 0.3, 0.6, 1]; // 音量：なし・小・中・大
let ctx = null;

let player = null;
let song = songFor('title');

// 押された時に呼ぶ。ブラウザは、最初に押されるまで音を出させない
export function unlockAudio() {
  const Ctx = window.AudioContext ?? window.webkitAudioContext;
  if (!ctx && Ctx) {
    ctx = new Ctx();
    player = createPlayer(ctx);
    setInterval(playSong, 100);
    document.addEventListener('visibilitychange', playSong);
  }
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
}

// 画面が変わるたびに呼ぶ。曲は画面で決まる
export function sceneSong(state) {
  song = songFor(state);
  playSong();
}

// 音量「なし」の間と、ページが隠れている間は鳴らさない
function playSong() {
  if (ctx?.state !== 'running') return;
  const level = LEVELS[save.volume];
  player.update(level && !document.hidden ? song : null, level);
}

function tone(type, from, to, dur, vol = 0.12, delay = 0) {
  const level = LEVELS[save.volume];
  if (ctx?.state !== 'running' || !level) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(vol * level, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

export const SFX = {
  start: () => tone('square', 520, 1040, 0.25),
  punch: () => tone('triangle', 260, 620, 0.12, 0.2),
  slide2: () => tone('sawtooth', 900, 220, 0.3, 0.07),
  slide: () => tone('sawtooth', 700, 180, 0.3, 0.06),
  sand: () => tone('sawtooth', 1800, 500, 0.16, 0.05),
  kick: () => tone('triangle', 320, 90, 0.16, 0.22),
  rocket: () => tone('sawtooth', 160, 900, 0.45, 0.07),
  trap: () => tone('sine', 420, 180, 0.16, 0.16),
  phase: () => { tone('sine', 300, 1200, 0.5, 0.08); tone('sine', 310, 1240, 0.5, 0.06); },
  lure: () => [880, 700, 880].forEach((f, i) => tone('sine', f, f * 0.8, 0.22, 0.14, i * 0.22)),
  reach: () => tone('triangle', 180, 760, 0.18, 0.18),
  burrow: () => tone('sawtooth', 130, 60, 0.4, 0.1),
  decoy: () => { tone('square', 700, 1100, 0.08, 0.07); tone('square', 900, 1400, 0.08, 0.07, 0.08); },
  bark: () => { tone('sawtooth', 420, 150, 0.13, 0.16); tone('square', 300, 110, 0.13, 0.1); tone('sawtooth', 460, 160, 0.17, 0.18, 0.16); tone('square', 320, 110, 0.17, 0.1, 0.16); },
  feint: () => { tone('square', 2100, 500, 0.05, 0.14); tone('triangle', 900, 200, 0.08, 0.2); },
  roll: () => tone('sawtooth', 240, 480, 0.4, 0.06),
  cloud: () => tone('sine', 190, 80, 0.4, 0.2),
  taunt: () => [620, 520, 620, 520].forEach((f, i) => tone('square', f, f * 1.15, 0.09, 0.07, i * 0.11)),
  seize: () => tone('square', 240, 170, 0.14, 0.12),
  hurl: () => { tone('sawtooth', 220, 760, 0.22, 0.1); tone('triangle', 500, 160, 0.3, 0.16, 0.12); },
  pickup: () => tone('sine', 520, 900, 0.1, 0.14),
  pitch: () => tone('triangle', 420, 1100, 0.16, 0.14),
  lob: () => tone('sine', 360, 980, 0.32, 0.1),
  spill: () => { tone('sine', 1200, 700, 0.09, 0.08); tone('sine', 900, 520, 0.09, 0.07, 0.1); },
  plop: () => tone('triangle', 260, 110, 0.12, 0.12),
  shield: () => { tone('square', 340, 680, 0.1, 0.1); tone('triangle', 200, 90, 0.2, 0.2, 0.08); },
  coin: () => { tone('square', 988, 988, 0.07, 0.07); tone('square', 1319, 1319, 0.22, 0.07, 0.07); },
  dive: () => tone('sawtooth', 1500, 500, 0.3, 0.06),
  // others: 自分以外は小さく鳴らす
  jump: (me) => tone('sine', 280, 560, 0.14, me ? 0.12 : 0.02),
  chute: (me) => tone('sine', 900, 260, 0.4, me ? 0.1 : 0.03),
  rustle: (me) => { tone('sawtooth', 2400, 1500, 0.07, me ? 0.03 : 0.01); tone('sawtooth', 2000, 1200, 0.07, me ? 0.03 : 0.01, 0.09); },
  blow: () => { tone('sine', 240, 620, 0.9, 0.05); tone('sawtooth', 1500, 2300, 0.8, 0.012, 0.1); },
  gush: () => tone('sawtooth', 300, 1400, 0.5, 0.03),
  spring: (me) => { tone('triangle', 160, 900, 0.2, me ? 0.2 : 0.04); tone('sine', 500, 1400, 0.25, me ? 0.1 : 0.02, 0.08); },
  wade: (me) => tone('sine', 420, 180, 0.18, me ? 0.12 : 0.02),
  fling: () => tone('triangle', 220, 1100, 0.3, 0.14),
  slip: () => { tone('sine', 700, 1500, 0.12, 0.1); tone('triangle', 200, 70, 0.2, 0.18, 0.3); },
  grab: () => { tone('square', 300, 200, 0.12, 0.1); tone('square', 360, 240, 0.12, 0.1, 0.14); },
  wriggle: () => [500, 750, 1100].forEach((f, i) => tone('triangle', f, f * 1.2, 0.1, 0.16, i * 0.06)),
  hit: () => { tone('square', 900, 200, 0.12); tone('sine', 1300, 1900, 0.35, 0.08, 0.08); },
  crash: () => tone('triangle', 160, 50, 0.25, 0.25),
  witness: () => { tone('square', 660, 660, 0.09, 0.09); tone('square', 660, 880, 0.18, 0.09, 0.12); },
  penalty: () => { tone('sawtooth', 440, 110, 0.6, 0.1); },
  tag: () => { tone('sine', 500, 900, 0.1, 0.18); tone('sine', 700, 1200, 0.12, 0.15, 0.09); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.18, 0.09, i * 0.12)),
  lose: () => [392, 330, 262].forEach((f, i) => tone('triangle', f, f * 0.95, 0.25, 0.18, i * 0.18)),
};
