// 舞台転換の段取り。メニュー画面を切り替えるとき、小さな動物たちが前の画面のセット（紙の札や看板）を担いで運び去り、
// 次の画面のセットを運び込んで据える。ここは時刻から位置と姿を決めるだけで、画面にも描画にも触らない（動かすのは shift.js と renderer.js）
import { CHARACTER_IDS } from '../logic/characters.js';

const { sin, cos, abs, min, max, PI, exp, sign } = Math;
const clamp = (v) => min(1, max(0, v));
const smooth = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };

// 画面の並び。先へ進むと背景は左へ、戻ると右へ運ばれる
export const ORDER = ['title', 'settings', 'shop', 'season', 'custom', 'mode', 'stage', 'char', 'ready', 'final'];
// 画面ごとの大道具。L: 左 / R: 右 / B: 下の帯。それぞれの組が、近い側の袖へ運び去り、同じ袖から次を運び込む
export const PIECES = {
  title: { L: ['.front'], R: ['#plate'], B: ['#leave', '#config'] },
  settings: { L: ['.side'] },
  shop: { L: ['.list'], R: ['.detail'] },
  season: { L: ['.list'], R: ['.detail'], B: ['.strip'] },
  custom: { L: ['.list'], R: ['.detail'], B: ['.strip'] },
  mode: { L: ['[data-mode=run]'], R: ['[data-mode=oni]'], B: ['.card:disabled'] },
  stage: { L: ['.list'] },
  char: { L: ['.list'], R: ['.detail'], B: ['.strip'] },
  ready: { L: ['.list'], R: ['.detail'] },
  final: { L: ['.list'], R: ['.detail'] },
};
export const isShift = (from, to) => from !== to && from in PIECES && to in PIECES;
export const heading = (from, to) => (from === 'final' && to === 'ready' ? 1 : sign(ORDER.indexOf(to) - ORDER.indexOf(from)) || 1); // 「もう一度」は先へ進む

// だれが何を運ぶか。主役は舞台に残り、ほかの5体とホー先生が、場面ごとに持ち場を替わる。F: 背景の書き割りを押す係
export const CREW = { L: 2, R: 1, B: 2, F: 1 };
export function castCrew(hero, turn) {
  const pool = [...CHARACTER_IDS, 'hoo'].filter((id) => id !== hero);
  let i = turn;
  return Object.fromEntries(Object.entries(CREW).map(([slot, n]) => [slot, Array.from({ length: n }, () => pool[i++ % pool.length])]));
}

// ---- 1つの大道具の動き（秒）
export const OUT = 0.34; // 持ち上げてから、袖に消えるまで
const GRIP = 0.12; // そのうち、かがんで持ち上げるまで
export const RUN = 0.27; // 袖から定位置まで
export const PLACED = 0.38; // 据わった瞬間（ここで沈む）
export const IN = 0.56; // 揺れが収まるまで
export const LEAVE = 0.62; // 運び手が袖に引っ込むまで
const PACE = 34; // 足の運び（ラジアン／秒）。1つの大道具を担ぐ全員で同じなので、足並みがそろう

// k: 袖までの道のり（0: 定位置、1: 袖の中） / g: 担がれている度合い（0: 据わっている、1: 頭の上） / strain: 重さに耐えている度合い
// drop: 据えたときの沈み（1 が最大） / rush: 進む勢い（傾きに使う。正は袖へ向かう加速）
export function leaving(t) {
  const u = clamp((t - GRIP) / (OUT - GRIP));
  const lift = clamp(t / GRIP);
  return {
    k: u ** 1.8, g: t <= 0 ? 0 : lift < 0.35 ? -0.12 * sin((lift / 0.35) * PI) : smooth((lift - 0.35) / 0.65) + 0.16 * sin(clamp((t - GRIP * 0.8) / 0.1) * PI),
    strain: sin(clamp(t / (GRIP * 1.7)) * PI), drop: 0, rush: sin(u * PI) * 1.1, away: 0,
  };
}
export function arriving(t) {
  const u = clamp(t / RUN);
  const set = clamp((t - RUN) / (PLACED - RUN));
  const after = max(0, t - PLACED);
  const brake = sin(clamp((t - RUN * 0.62) / (PLACED - RUN * 0.62)) * PI);
  return {
    k: (1 - u) ** 1.7 - 0.035 * brake, // 止まりきれず、少し行き過ぎてから戻る
    g: 1 - set ** 2.2, strain: 0.3 + 0.7 * brake,
    drop: t < PLACED || t >= IN ? 0 : exp(-after * 17) * cos(after * 34) * (1 - after / (IN - PLACED)),
    rush: t < RUN * 0.6 ? 0.25 : 1.2 * brake, away: clamp((t - PLACED - 0.04) / (LEAVE - PLACED - 0.04)),
  };
}
// 途中で引き返すとき、いまと同じ道のりにいる時刻を探す
const seek = (f, k, end) => {
  let [a, b] = [0, end];
  const up = f(end) > f(0);
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if ((f(m) < k) === up) a = m; else b = m; }
  return (a + b) / 2;
};
export const turnBack = (k) => (k <= 0.001 ? 0 : seek((t) => leaving(t).k, min(k, 1), OUT)); // 運び込む途中から、運び去る
export const turnIn = (k) => (k >= 0.999 ? 0 : seek((t) => (1 - clamp(t / RUN)) ** 1.7, max(k, 0), RUN)); // 運び去る途中から、運び込む

// 大道具の位置と傾き。side: 袖の向き（-1: 左、1: 右） / far: 袖までの距離 / down: 担ぐ高さと定位置の差（正なら下） / clock: 足並みの時計 / alone: 1体で担いでいる
export function carry(p, { side, far, down, size, wide, clock, alone }) {
  const g = clamp(p.g);
  const step = clock * PACE;
  const unsteady = g * (alone ? 1 : 0.45);
  return {
    x: side * far * p.k + sin(step) * size * 0.03 * g, // 一歩ごとに、ぐいっと進む
    y: down * p.g - abs(sin(step)) * size * 0.07 * g + p.drop * size * 0.075,
    tilt: (-side * p.rush * (alone ? 5 : 3.4) * g + sin(step * 0.5 + 0.6) * 3.6 * unsteady + p.drop * (alone ? 1.6 : 0.8) * side) * min(1, (size * 3) / wide), // 長い物ほど、端が振れないように傾きを抑える
  };
}
// 運び手の姿。i 番目が大道具のどこを支えるか、いま何をしているか。x は大道具の真ん中から、z は床からの高さ
export function bearer(p, i, n, { phase, side, wide, size, clock, far, t }) {
  const seat = n > 1 ? (i ? 1 : -1) * min(wide * 0.34, wide / 2 - size * 0.3) : 0;
  const g = clamp(p.g);
  const free = phase === 'in' && t > PLACED;
  const rise = phase === 'out' ? smooth(t / (GRIP * 0.75)) : 1; // 紙の裏から、ひょいと顔を出す
  const moving = p.k > 0.002 || free;
  const toward = phase === 'out' || p.away > 0 ? side : -side;
  return {
    x: seat + side * p.away ** 1.4 * (far + abs(seat)) + side * far * p.k,
    z: (rise - 1) * size * 1.1 + (free ? sin(clamp((t - PLACED) / 0.12) * PI) * size * 0.1 : 0),
    face: { x: moving ? toward : -sign(seat) * 0.3 || side * 0.2, y: moving ? 0.55 : 1 },
    act: free ? null : 'haul', moving, dashing: free, strain: p.strain, sway: n > 1 ? 0.4 : 1, load: g,
    stride: clock * PACE, mood: free ? 'happy' : p.strain > 0.75 ? 'scared' : 'normal',
  };
}

// ---- 背景の書き割り。画面いっぱいの板を横に並べ、押して入れ替える
export const FLAT = 0.74;
const SURGES = 3; // 「よい、しょ」と押す回数
export function pushed(t) {
  const u = clamp(t / FLAT);
  const e = u < 0.62 ? 0.62 * (u / 0.62) ** 1.7 : 1 - 0.38 * ((1 - u) / 0.38) ** 1.75;
  const inside = sin(u * PI);
  return { k: e - (sin(u * SURGES * 2 * PI) / (SURGES * 2 * PI)) * 0.55 * inside, bob: abs(sin(u * SURGES * PI)) * inside, tilt: cos(u * SURGES * 2 * PI) * inside };
}
