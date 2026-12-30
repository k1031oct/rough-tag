// タイトル画面の段取り。時刻 t から、全員の位置と仕草を決める（描画はしない）。
//
// 1周の流れ：
//   じゃれ合い（殴り合い、先生との追いかけっこ）→ 先生が背を向ける → 全員が悪い顔でこちらを見る
//   → 手前のキャラが画面を殴る → 先生が振り返る → 全員、何もしていない顔
export const LOOP = 14;
export const START = 7.4; // 開いてから2秒あまりで、最初の悪い顔が来る
const CHASE = [2.6, 7.2]; // 追いかけっこ
export const AWAY = 8.6; // 先生が背を向ける
const BAD = [9.6, 12.2]; // 悪い顔
const JAB = 11.3; // 画面へのパンチ
const TURN = 12.2; // 先生が振り返る
const FIGHT = [[1.5, 0], [3.9, 1], [6.3, 0]]; // 殴り合い：[時刻, どちらが殴るか]

// 立ち位置 { x, y, z: 高さ }。手前に5体、ジャングルジムの上に3体
export const HERO = { x: 474, y: 476 };
export const SPOTS = [
  { x: 426, y: 446 }, { x: 382, y: 440 }, // 殴り合う2体
  { x: 519, y: 452 }, // 先生に追われる役
  { x: 446, y: 318, z: 48 }, { x: 543, y: 318, z: 48 }, // ジムの上
  { x: 494, y: 318, z: 48 }, { x: 559, y: 440 }, // ジムの真ん中と、右の手前
];
export const HOO = { x: 588, y: 299, z: 29 }; // 滑り台の上から見張る
const RING = { x: 464, y: 398, rx: 92, ry: 27 }; // 追いかけっこの道
export const TITLE_STALL = { x: 690, z: 330 }; // 校庭の売店（places.js）を置く場所
// メニューの間だけ片付ける校庭の部品（立ち位置と重なるもの）
export const CLEARED = new Set(['podium', 'ramp', 'tires']);

const clamp = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const span = (t, [from, to], soft) => smooth((t - from) / soft) * smooth((to - t) / soft);
const FRONT = { x: 0, y: 1 };

// bad: 悪だくみの強さ 0〜1 / hit: 画面を殴った直後の揺れ 1→0
export function beat(clock) {
  const t = clock % LOOP;
  const since = t - JAB - 0.14;
  return { t, bad: span(t, BAD, 0.22), hit: since > 0 && since < 0.45 ? 1 - since / 0.45 : 0 };
}

// 追いかけっこの途中の位置。lag: 遅れ（ラジアン）
function onRing(home, t, lag) {
  const [from, to] = CHASE;
  const k = clamp((t - from - lag * 0.7) / (to - from - 0.7));
  const go = smooth(k * 7) * smooth((1 - k) * 7);
  const a = -Math.PI * 2 * smooth(k);
  const ring = { x: RING.x + Math.cos(a) * RING.rx, y: RING.y + Math.sin(a) * RING.ry };
  return {
    x: home.x + (ring.x - home.x) * go, y: home.y + (ring.y - home.y) * go, z: (home.z ?? 0) * (1 - go),
    moving: k > 0 && k < 1, face: { x: Math.sin(a) * RING.rx, y: -Math.cos(a) * RING.ry },
  };
}

// 主役（0番）と残りの全員、先生（最後）の、その時刻の姿
export function titleCast(clock, { camera = HERO.x } = {}) {
  const { t } = beat(clock);
  const bad = t > BAD[0] && t < BAD[1];
  const calm = t >= TURN || t < 0.9; // 先生に見られて、とぼけている
  const eye = (at) => ({ x: (camera - at.x) / 290, y: 1 });
  const still = { z: 0, moving: false, dashing: false, idle: true, act: null, punch: 0, mood: 'normal' };
  const jab = t >= JAB && t < JAB + 0.55 ? 1 - (t - JAB) / 0.55 : 0;

  const cast = [{ ...still, ...HERO, face: bad ? eye(HERO) : { x: Math.sin(t * 0.9) * 0.24, y: 1 }, act: jab ? 'punch' : null, punch: jab }];
  SPOTS.forEach((at, i) => cast.push({ ...still, ...at, face: bad ? eye(at) : { x: (HERO.x - 30 - at.x) / 300, y: 1 } }));

  // 殴り合い：かわるがわる殴って、殴り返す
  for (const [when, who] of FIGHT) {
    const now = t - when;
    if (now < -0.5 || now > 1.9) continue;
    const [a, b] = [cast[1 + who], cast[2 - who]];
    const side = Math.sign(b.x - a.x);
    if (now < 0.55) Object.assign(a, { face: { x: side, y: 0.25 }, mood: 'foul' });
    else a.mood = 'happy';
    if (now >= 0 && now < 0.5) Object.assign(a, { act: 'punch', punch: 1 - now / 0.5 });
    if (now > 0.14) b.act = 'stun';
  }
  // 追いかけっこ
  const chased = onRing(SPOTS[2], t, 0);
  if (chased.moving) Object.assign(cast[3], chased, { dashing: true, idle: false, mood: 'happy' });
  const hoo = { ...still, ...HOO, idle: false, face: t > AWAY && t < TURN ? { x: 0.5, y: -1 } : { x: -0.35, y: 1 }, mood: t >= TURN || t < 0.9 ? 'angry' : 'normal' };
  const chaser = onRing(HOO, t, 1.2);
  if (chaser.moving) Object.assign(hoo, chaser, { dashing: true, mood: 'angry' });
  // ジムの上は、下の騒ぎに大喜び
  if (t > CHASE[0] && t < CHASE[1]) for (const c of [cast[4], cast[5], cast[6]]) Object.assign(c, { act: 'win', mood: 'happy' });
  if (bad) for (const c of cast) Object.assign(c, { mood: 'foul', act: c.act ?? 'glare' });
  if (calm) cast.forEach((c, i) => { Object.assign(c, { mood: 'happy', face: { x: i % 2 ? -0.7 : 0.7, y: 1 } }); });
  return [...cast, hoo];
}

// この瞬間に星を散らす場所。殴り合いが当たった時刻をまたいだときだけ返す
export function impact(before, after) {
  const [a, b] = [before % LOOP, after % LOOP];
  const f = FIGHT.find(([when]) => a <= when + 0.14 && b > when + 0.14);
  return f ? SPOTS[1 - f[1]] : null;
}
