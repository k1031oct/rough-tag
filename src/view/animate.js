// ロジックの状態から毎フレームの姿勢を作る（骨格や収録済みの動きは使わない）。
import { FOULS } from '../logic/config.js';
import { EMOTE_POSES } from './emotes.js';
import { bump, pull, sink, slump, spring, weight, windup } from './jelly.js';
import { PERSONA } from './persona.js';

const { sin, cos, abs, min, max, PI, atan2, exp } = Math;
const ease = (from, to, rate, dt) => from + (to - from) * (1 - exp(-rate * dt));
const turn = (from, to, rate, dt) => from + atan2(sin(to - from), cos(to - from)) * (1 - exp(-rate * dt));

// 溜めの姿：動作の前に、一瞬だけ反対へ引く
const COCKED = {
  punch: { lean: -0.34, armX: [1.5, -0.7], roll: -0.2, squash: 0.86 }, reach: { lean: -0.34, armX: [1.5, -0.7], squash: 0.86 },
  slide: { lean: -0.3, squash: 0.78 }, rocket: { lean: -0.4, squash: 0.76 }, dive: { lean: -0.2, squash: 0.7 }, jump: { squash: 0.7, armX: [0.9, 0.9] },
  hurl: { lean: -0.5, squash: 0.84 }, seize: { lean: -0.28, squash: 0.86, armX: [0.8, 0.8] }, sand: { lean: 0.24, legX: [0.9, 0], squash: 0.86 }, kick: { lean: 0.24, legX: [0.9, 0], squash: 0.86 },
};
// この姿になった瞬間に、体へ加わる衝撃（正の値で沈み、負の値で伸びる）
const SHOCK = { bark: -0.28,  stun: 0.34, shoved: -0.2, flung: -0.2, held: 0.3, stiff: 0.12, jump: -0.16, vaulted: -0.3, penalty: 0.3, win: -0.12 };
const AIRY = new Set(['jump', 'vaulted', 'dive', 'emerge']);

// 着地や衝突の瞬間に外から呼ぶ。体が沈んで、弾んで戻る
export const jolt = (ch, power) => bump(limbs(ch).squash, power);
const limbs = (ch) => (ch.jelly ??= { weight: spring(), squash: spring(), lean: spring(), roll: spring(), headX: spring(), headZ: spring() });

const QUICK = new Set(['slide', 'slide2', 'punch', 'reach', 'roll', 'dive', 'rocket', 'sand', 'kick', 'hurl']);

// 半透明にする（壁すり抜け中）。戻すときは元の不透明に直す
function ghost(ch, on) {
  if (ch.ghost === on || (ch.ghost === undefined && !on)) return;
  ch.ghost = on;
  ch.root.traverse((o) => {
    if (!o.material) return;
    o.material.userData.clear ??= o.material.transparent;
    o.material.transparent = on || o.material.userData.clear;
    o.material.opacity = on ? 0.4 : 1;
    o.material.needsUpdate = true;
  });
}

// face: 向き（ロジックの平面）, act: 犯則の種類 または stiff|stun|fall|penalty|count|out|win|lose|emerge|emote
// emote: act が emote のときの種類（emotes.js）
// glare: にらむ（タイトル画面）
// idle: ホーム画面の待機（息づかいを大きくし、体と腕を揺らす）
// strain: 重さに耐えている度合い / sway: よろけの大きさ（act が haul のとき）
// pace: 足の回転の速さ（速く走らせるときに上げる）
// punch: グローブの伸び（1→0）, reach: グローブの届く距離, wobble: ふらつき中か, mood: 表情
export function animate(ch, { x, y, z = 0, face, moving, dashing, act, punch = 0, reach = 62, oni = false, wobble = false, idle = false, mood = 'normal', emote = null, pace = 1, strain = 0, sway = 0 }, dt) {
  ch.t += dt;
  const t = ch.t;
  if (act === 'slide2') act = 'slide';
  if (act === 'sprint') act = null;
  ch.root.position.set(x, z, y);
  ch.root.visible = act !== 'burrow';
  ghost(ch, act === 'phase');
  const yaw = atan2(face.x, face.y);
  ch.yaw = QUICK.has(act) ? turn(ch.yaw, yaw, 40, dt) : turn(ch.yaw, yaw, 13, dt);
  ch.speed = ease(ch.speed, moving ? (dashing ? 1.5 : 1) : 0, 12, dt);
  const own = PERSONA[ch.id]; // ホー先生にはない
  ch.stride += dt * (10.5 + ch.speed * 5.5) * min(1, ch.speed + 0.001) * (own?.rate ?? 1) * pace;
  const s = ch.speed;
  const swing = sin(ch.stride);
  const j = limbs(ch);
  const lag = weight(j.weight, moving ? (dashing ? 1.5 : 1) : 0, dt);
  const beaten = act === 'out' || act === 'lose';
  const down = act === 'fall' || act === 'penalty' || act === 'stun' || beaten;
  if (act !== ch.last) {
    if (SHOCK[act]) bump(j.squash, SHOCK[act]);
    else if (AIRY.has(ch.last)) bump(j.squash, 0.26); // 宙から戻った
    ch.since = 0;
    ch.last = act;
  }
  ch.since = (ch.since ?? 0) + dt;

  // 目標の姿勢
  const p = {
    tip: 0, lift: 0, shift: 0, // 全身の倒れ・高さ・前後のずらし
    lean: s * 0.16 + (dashing ? 0.16 : 0), roll: swing * 0.2 * min(1, s), bob: abs(cos(ch.stride)) * 4 * min(1, s),
    squash: 1 + sin(t * 1.7) * 0.03 * (1 - min(1, s)) + (abs(cos(ch.stride)) - 0.5) * 0.09 * min(1, s),
    // 立ち止まると、ゆっくり船をこぐ
    headX: -s * 0.08 + max(0, sin(t * 0.9)) * 0.12 * (1 - min(1, s)), headZ: -swing * 0.14 * min(1, s) + sin(t * 0.7) * 0.06 * (1 - min(1, s)),
    armX: [swing * 0.95 * min(1, s), -swing * 0.95 * min(1, s)], armZ: 0.24 + s * 0.3,
    legX: [-swing * 0.95 * min(1, s), swing * 0.95 * min(1, s)],
  };
  if (idle && !act) Object.assign(p, { squash: 1 + sin(t * 1.7) * 0.04, roll: sin(t * 0.85) * 0.06, headX: max(0, sin(t * 0.85)) * 0.16, headZ: sin(t * 0.85 + 0.6) * 0.12, armX: [sin(t * 0.85) * 0.12, -sin(t * 0.85) * 0.12], armZ: 0.26 + sin(t * 1.7) * 0.06 });
  if (own && !act) {
    const c = { t, s: min(1, s), fast: dashing, swing, step: ch.stride };
    if (s < 0.98 && mood !== 'scared' && !wobble) {
      const base = { ...p };
      own.idle(p, c);
      if (s > 0.02) for (const k of ['lean', 'bob', 'squash', 'headX', 'headZ', 'roll']) p[k] = base[k] + (p[k] - base[k]) * (1 - min(1, s * 3));
    }
    if (s > 0.02) own.walk(p, c);
  }
  if (!act) { // 走ると、頭と腕が足から遅れて左右に振れる。走り出しと停止では、体が置いていかれる
    const k = min(1, s) * (own?.flop ?? 0.5);
    const late = sin(ch.stride - 1);
    p.roll += swing * 0.1 * k;
    p.headZ += late * 0.24 * k;
    p.headX += abs(late) * 0.14 * k + lag * 0.5;
    p.armX = p.armX.map((a, i) => a + (i ? -1 : 1) * late * 0.5 * k - lag * 1.7);
    p.armZ = [0, 1].map((i) => (p.armZ[i] ?? p.armZ) + max(0, (i ? -1 : 1) * late) * 0.55 * k + abs(lag) * 0.7);
    p.lean += lag;
    p.squash -= abs(lag) * 0.16;
  }
  if (act === 'slide') { // 足から低く滑る
    Object.assign(p, { tip: -1.02, lift: 3, shift: 22, lean: 0, roll: 0, bob: 0, headX: 0.62, headZ: 0, armX: [0.5, -2.2], armZ: 0.8, legX: [-0.55, -0.1], squash: 1 });
  } else if (act === 'punch' || act === 'reach' || act === 'stiff') {
    const k = act === 'stiff' ? 0.4 : 1;
    Object.assign(p, { lean: 0.3 * k + (act === 'stiff' ? 0.12 : 0), armX: [-1.35 * k, 0.7], headX: -0.2 });
  } else if (act === 'stun') { // 骨が抜けたように、ぐにゃっと座り込む。頭だけが遅れて回る
    const k = slump(ch.since);
    Object.assign(p, { lift: -8 * k, bob: 0, lean: 0.1 * k + sin(t * 4) * 0.12, roll: cos(t * 4) * 0.22, headX: 0.08 * k + sin(t * 4 - 1.2) * 0.22, headZ: cos(t * 4 - 1.2) * 0.44, armX: [0.25 + sin(t * 4) * 0.2, 0.25 - sin(t * 4) * 0.2], armZ: 0.75 - 0.5 * k, legX: [-1.25 * k, -1.05 * k], squash: 1 - 0.2 * k });
  } else if (act === 'shoved' || act === 'flung') { // 殴られて吹っ飛ぶ。手足は置いていかれる
    const k = min(1, ch.since / 0.34);
    Object.assign(p, { tip: -0.8 * sin(k * PI) - 0.12, lift: sin(k * PI) * 26, bob: 0, lean: -0.25, roll: sin(t * 13) * 0.16, headX: 0.5, headZ: sin(t * 13) * 0.3, armX: [-1.7, -1.5], armZ: 0.8, legX: [-1.3, -1], squash: 1.14 });
  } else if (act === 'fall') { // あおむけに転ぶ。着地で一度弾む
    const hop = max(0, sin(min(1, ch.since / 0.38) * PI)) * 15;
    Object.assign(p, { tip: -1.5, lift: 11 + hop, shift: 30, lean: 0, roll: sin(t * 7) * 0.05, headX: 0.12, armX: [-0.4, -0.4], armZ: 1.5, legX: [-0.5 + sin(t * 9) * 0.16, -0.5 - sin(t * 9) * 0.16] });
  } else if (own && beaten) {
    own.lose(p, { t });
  } else if (own && act === 'win') {
    own.win(p, { t });
  } else if (act === 'emote') {
    EMOTE_POSES[emote].pose(p, { t });
  } else if (act === 'glare') { // 悪だくみ：背中を丸めて、上目づかいでにらむ
    Object.assign(p, { lean: 0.2, headX: 0.04, headZ: sin(t * 3) * 0.05, bob: 0, roll: 0, armX: [-0.75, -0.75], armZ: -0.12 + sin(t * 9) * 0.06, squash: 0.95 + sin(t * 9) * 0.015 });
  } else if (act === 'emerge') { // 土の中から、両手を上げて飛び出す
    const k = min(1, ch.since / 0.5);
    Object.assign(p, { lift: sin(k * PI) * 34, bob: 0, roll: 0, lean: -0.1, headX: -0.3, spin: k * PI * 2, armX: [-0.3, -0.3], armZ: 2.2, legX: [0.4, -0.4], squash: 1.16 - k * 0.16 });
  } else if (act === 'penalty') { // しょんぼり座り込む
    Object.assign(p, { lift: -6, lean: 0.12, headX: 0.38, headZ: sin(t * 2) * 0.08, armX: [-0.3, -0.3], armZ: 0.25, legX: [-1.35, -1.35], squash: 0.94 });
  } else if (act === 'count') { // 鬼になって気合いをためる
    Object.assign(p, { bob: abs(sin(t * 8)) * 6, armX: [-2.6, -2.6], armZ: 0.5, squash: 1 + sin(t * 16) * 0.05 });
  } else if (act === 'dive') { // 前のめりに滑空する
    Object.assign(p, { tip: 1.05, lift: 16 + sin(min(1, ch.since / FOULS.dive.time) * PI) * 62, shift: -14, lean: 0, roll: 0, bob: 0, headX: -0.7, armX: [0, 0], armZ: 1.5 + sin(t * 30) * 0.12, legX: [0.7, 0.7] });
  } else if (act === 'rocket') { // 頭から突っ込む
    Object.assign(p, { lean: 0.75, headX: -0.55, armX: [1.5, 1.5], armZ: 0.35, legX: [sin(t * 45) * 1.1, -sin(t * 45) * 1.1], squash: 0.96 });
  } else if (act === 'phase') { // 両手を前に出して、すうっと抜ける
    Object.assign(p, { lift: 7, lean: 0.25, roll: sin(t * 14) * 0.1, armX: [-1.5, -1.5], armZ: 0.2, legX: [0.4, 0.4], bob: 0 });
  } else if (act === 'jump') { // 手足をひらいて、ぽよんと跳ぶ
    Object.assign(p, { bob: 0, roll: 0, headX: -0.12, armX: [-0.4, -0.4], armZ: 1.5, legX: [0.5, -0.4], squash: 1.1 });
  } else if (act === 'climb') { // 両手で交互につかんで登る
    Object.assign(p, { bob: 0, lean: -0.1, roll: sin(t * 11) * 0.12, headX: -0.4, armX: [-2.5 + sin(t * 11) * 0.5, -2.5 - sin(t * 11) * 0.5], armZ: 0.25, legX: [-0.6 - sin(t * 11) * 0.5, -0.6 + sin(t * 11) * 0.5] });
  } else if (act === 'chute') { // 座って滑り降りる
    Object.assign(p, { tip: -0.5, lift: 1, shift: 6, lean: 0, roll: sin(t * 9) * 0.06, bob: 0, headX: 0.3, armX: [-2.7, -2.7], armZ: 0.7, legX: [-1, -1] });
  } else if (act === 'skid') { // 足を取られて、のけぞる
    Object.assign(p, { tip: -0.45, lean: 0, roll: sin(t * 22) * 0.25, bob: 0, armX: [sin(t * 34) * 2, -sin(t * 34) * 2], armZ: 1.2, legX: [-0.9, -0.5] });
  } else if (act === 'vaulted') { // 踏切板：体を丸めて高く跳ぶ
    const k = min(1, ch.since / 0.5);
    Object.assign(p, { bob: 0, roll: 0, lean: 0.5 * sin(k * PI), headX: 0.2, armX: [-2.6, -2.6], armZ: 0.5, legX: [-1.2 * sin(k * PI), -1.2 * sin(k * PI)], squash: 1.06 });
  } else if (own && act === 'held') { // もがき方もキャラごと
    own.held(p, { t });
  } else if (act === 'held') { // じたばたもがく
    Object.assign(p, { lift: 3, roll: sin(t * 26) * 0.2, lean: sin(t * 19) * 0.12, headZ: sin(t * 23) * 0.22, armX: [-1.6 + sin(t * 31) * 0.9, -1.6 - sin(t * 31) * 0.9], armZ: 0.9, legX: [sin(t * 34) * 0.8, -sin(t * 34) * 0.8], squash: 1 + sin(t * 28) * 0.06 });
  } else if (act === 'grab') { // 両手でがっちりつかむ
    Object.assign(p, { lean: 0.32, roll: sin(t * 26) * 0.06, headX: -0.2, armX: [-1.5, -1.5], armZ: 0.05 });
  } else if (act === 'haul') { // 舞台転換：大道具を頭にのせて、両手で支える。重いほど沈み、足がもつれる
    const heavy = 0.35 + strain * 0.65;
    Object.assign(p, { lean: 0.05 + 0.2 * s - strain * 0.16, roll: swing * 0.16 * min(1, s) + sin(t * 9) * 0.12 * sway * heavy, squash: 0.97 - strain * 0.2 - abs(cos(ch.stride)) * 0.05 * min(1, s), headX: 0.1 + strain * 0.12, headZ: sin(t * 9 - 1) * 0.12 * sway * heavy, armX: [-2.75, -2.75], armZ: 0.5 + strain * 0.12 });
  } else if (act === 'hurl') { // 振りかぶって放り投げる
    Object.assign(p, { lean: 0.6, headX: -0.35, armX: [-2.7, -2.7], armZ: 0.2, legX: [0.7, -0.5], squash: 1.08 });
  } else if (act === 'seize') { // 両手を伸ばして飛びつく
    Object.assign(p, { lean: 0.42, headX: -0.25, armX: [-1.6, -1.6], armZ: 0.3 });
  } else if (act === 'sand' || act === 'kick') { // 片足をけり上げる
    Object.assign(p, { lean: -0.3, armX: [0.7, -0.6], armZ: 0.9, legX: [-1.6, 0.25] });
  } else if (act === 'decoy') { // 印を結んで、どろん
    Object.assign(p, { lean: 0.04, bob: sin(min(1, ch.since / 0.5) * PI) * 16, headX: 0.1, armX: [-1.65, -1.4], armZ: -0.38, legX: [0.3, 0.3], squash: 1.08 });
  } else if (act === 'cloud') { // くるりとしっぽを向けて、お尻をふる
    Object.assign(p, { spin: PI, lean: 0.55, headX: -0.5, headY: 0.7, roll: sin(t * 26) * 0.16, armX: [-0.9, -0.9], armZ: 0.3, tailX: -0.35, tailZ: sin(t * 26) * 0.4, squash: 0.9 });
  } else if (act === 'bark') { // 胸をふくらませて、体ごと前へ吠える
    Object.assign(p, { lean: 0.24, headX: -0.5, headZ: sin(t * 60) * 0.05, roll: sin(t * 48) * 0.05, bob: 4, armX: [0.8, 0.8], armZ: 0.7, legX: [0.4, -0.4], squash: 1.14 + sin(t * 48) * 0.04, tailX: 0.4 });
  } else if (act === 'feint') { // 相手の鼻先で、両手をぱちん
    Object.assign(p, { lean: 0.36, headX: -0.2, bob: 5, roll: 0, armX: [-1.75, -1.75], armZ: -0.5, legX: [0.4, -0.3], squash: 1.1 });
  } else if (act === 'trap') { // しゃがんで置く
    Object.assign(p, { lift: -4, lean: 0.45, squash: 0.8, armX: [-0.9, -0.9], armZ: 0.3 });
  } else if (act === 'lure') { // 口に手を当てて呼ぶ
    Object.assign(p, { lean: -0.12, headX: -0.25, armX: [-2.3, -2.3], armZ: 0.05, squash: 1.06 });
  }
  if (wobble && !act) { // 足元がふらつく
    p.roll += sin(t * 6) * 0.3;
    p.headZ += cos(t * 6) * 0.25;
  }

  if (COCKED[act]) {
    const k = windup(ch.since);
    for (const [key, to] of Object.entries(COCKED[act])) p[key] = Array.isArray(to) ? to.map((v, i) => (p[key][i] ?? p[key]) * (1 - k) + v * k) : p[key] * (1 - k) + to * k;
  }
  const dent = sink(j.squash, dt);

  const r = act === 'slide' || act === 'fall' ? 22 : 16;
  if (act === 'roll') { // 丸まって前転する。回転の中心を体の真ん中に置く
    const spin = ch.since * 17;
    const h = 30;
    ch.pose.rotation.x = spin;
    ch.pose.position.set(0, h - 6 - h * cos(spin), -h * sin(spin));
    Object.assign(p, { lean: 0.5, headX: 0.7, headZ: 0, roll: 0, bob: 0, armX: [-1.2, -1.2], armZ: 0, legX: [-1.5, -1.5], squash: 0.82 });
  } else {
    if (ch.pose.rotation.x > PI) ch.pose.rotation.x = 0; // 前転の残りを巻き戻さない
    ch.pose.rotation.x = ease(ch.pose.rotation.x, p.tip, r, dt);
    ch.pose.position.y = ease(ch.pose.position.y, p.lift, 26, dt);
    ch.pose.position.z = ease(ch.pose.position.z, p.shift, 20, dt);
  }
  ch.body.position.y = ease(ch.body.position.y, p.bob, 30, dt);
  // 体と頭はばねで動かす。頭の方が重く、遅れて揺れ残る
  const snap = QUICK.has(act) ? 34 : 19;
  ch.body.rotation.x = pull(j.lean, p.lean, snap, 0.5, dt);
  ch.body.rotation.z = pull(j.roll, p.roll, snap, 0.5, dt);
  // 骨：おしりは足に合わせて振れ、胸はその逆へねじれる。関節の先（手首・足首）は、付け根の動きに引かれて遅れる
  const twist = swing * min(1, s) * (act ? 0 : 1);
  ch.hips.rotation.set(0, twist * 0.16, -twist * 0.1);
  ch.chest.rotation.set(0, -twist * 0.16, twist * 0.06);
  const [bw, bh, bd] = ch.build;
  const tall = max(0.5, p.squash - dent);
  ch.body.scale.set(bw / Math.sqrt(tall), bh * tall, bd / Math.sqrt(tall));
  ch.spin = turn(ch.spin, p.spin ?? 0, 18, dt);
  ch.root.rotation.y = ch.yaw + ch.spin;
  ch.head.rotation.x = pull(j.headX, p.headX - 0.1, 17, 0.36, dt) + dent * 0.7;
  ch.head.rotation.y = ease(ch.head.rotation.y, p.headY ?? 0, 9, dt);
  ch.head.rotation.z = pull(j.headZ, p.headZ, 17, 0.36, dt);
  ch.arms.forEach((a, i) => {
    const side = i ? -1 : 1;
    const held = a.rotation.x;
    a.rotation.x = ease(a.rotation.x, p.armX[i], 24, dt);
    const drag = max(-0.7, min(0.7, (held - p.armX[i]) * 0.6)); // 振り出す向きと逆へ、手先が残る
    ch.hands[i].rotation.x = ease(ch.hands[i].rotation.x, drag - 0.16, 14, dt);
    a.rotation.z = ease(a.rotation.z, side * ((p.armZ[i] ?? p.armZ) + 0.12 + (ch.wings ? 0.3 + abs(swing) * 0.5 * min(1, s) : 0)), 18, dt);
    if (ch.wings) { // 飛ぶときは翼を大きく広げる
      ch.span = ease(ch.span ?? 1, act === 'dive' ? 2.1 : act === 'jump' || act === 'vaulted' ? 1.45 : 1, 16, dt);
      a.scale.set(ch.limb, ch.limb * ch.span, ch.limb * (1 + (ch.span - 1) * 0.7));
    }
    ch.legs[i].rotation.x = ease(ch.legs[i].rotation.x, p.legX[i], 24, dt);
    ch.feet[i].rotation.x = ease(ch.feet[i].rotation.x, -p.legX[i] * 0.35, 16, dt); // 足の裏を、なるべく床へ向ける
  });
  // 耳・しっぽ・スカーフは遅れてついてくる
  ch.lag = ease(ch.lag, s + (act === 'slide' ? 1 : 0), 7, dt);
  ch.ears.forEach((e, i) => {
    const side = i ? -1 : 1;
    e.rotation.x = -ch.lag * 0.55 + sin(ch.stride * 2) * 0.12 * min(1, s) + (down ? -0.5 : 0);
    e.rotation.z = -side * (ch.earSpread + (down ? 0.5 : 0) + sin(t * 1.7 + i) * 0.03);
  });
  if (ch.tail) {
    ch.tail.rotation.set(ch.lag * 0.16 + (p.tailX ?? 0), sin(t * 3 + ch.stride * 0.5) * (0.16 + 0.16 * min(1, s)), p.tailZ ?? 0);
    ch.puff = ease(ch.puff ?? 1, act === 'cloud' ? 1.5 : 1, 14, dt);
    ch.tail.scale.setScalar(ch.puff);
    ch.chain.forEach((b, i) => { if (i) b.rotation.set(-ch.lag * 0.1 + sin(t * 1.7 - i * 0.7) * 0.04, sin(t * 3 + ch.stride * 0.5 - i * 0.8) * (0.08 + 0.1 * min(1, s)), 0); }); // 節ごとに遅れて、しなる
  }
  if (ch.urchin) { // ハリ玉：転がる間だけ、全身を針の玉が包む
    ch.bristle = ease(ch.bristle ?? 0, act === 'roll' ? 1 : 0, 22, dt);
    ch.urchin.visible = ch.bristle > 0.05;
    ch.urchin.scale.setScalar(max(0.01, ch.bristle));
  }
  if (ch.cape) ch.cape.rotation.set(-1.05 + ch.lag * 0.85 + sin(t * 11) * 0.13 * min(1, s), sin(t * 7) * 0.2 * min(1, s) + 0.25, 0);

  ch.setMood((down && !beaten) || wobble || act === 'shoved' || act === 'flung' || act === 'skid' ? 'dizzy' : mood);
  ch.horns.visible = oni;

  ch.glove.visible = punch > 0;
  if (punch > 0) {
    const k = sin(min(1, (1 - punch) * 1.5) * PI);
    ch.glove.scale.set(0.85 + k * 0.25, 0.85 + k * 0.25, 0.35 + k * (reach / 52 - 0.35));
  }
  ch.stars.visible = down && !beaten;
  if (down) {
    const top = act === 'fall' ? 32 : act === 'penalty' ? 54 : act === 'stun' ? 50 : 62;
    const back = act === 'fall' ? -10 : 0;
    ch.stars.children.forEach((m, i) => {
      const a = t * 4.2 + (i * PI) / 2;
      m.position.set(cos(a) * 21, top + sin(a * 2) * 3, back + sin(a) * 21);
      m.rotation.set(-0.5, -ch.yaw, t * 3);
    });
  }
}
