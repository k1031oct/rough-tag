// ロジックの状態から毎フレームの姿勢を作る（骨格や収録済みの動きは使わない）。
import { TUNE } from '../logic/config.js';

const { sin, cos, abs, min, max, PI, atan2, exp } = Math;
const ease = (from, to, rate, dt) => from + (to - from) * (1 - exp(-rate * dt));
const turn = (from, to, rate, dt) => from + atan2(sin(to - from), cos(to - from)) * (1 - exp(-rate * dt));

// face: 向き（ロジックの平面）, moving, dashing, act: null|punch|slide|stiff|stun|fall|penalty|count
export function animate(ch, { x, y, face, moving, dashing, act, punch = 0, oni = false }, dt) {
  ch.t += dt;
  const t = ch.t;
  ch.root.position.set(x, 0, y);
  const yaw = atan2(face.x, face.y);
  ch.yaw = act === 'slide' || act === 'punch' ? turn(ch.yaw, yaw, 40, dt) : turn(ch.yaw, yaw, 13, dt);
  ch.root.rotation.y = ch.yaw;
  ch.speed = ease(ch.speed, moving ? (dashing ? 1.5 : 1) : 0, 12, dt);
  ch.stride += dt * (9 + ch.speed * 5) * min(1, ch.speed + 0.001);
  const s = ch.speed;
  const swing = sin(ch.stride);
  const down = act === 'fall' || act === 'penalty' || act === 'stun';
  if (act !== ch.last) {
    ch.since = 0;
    ch.last = act;
  }
  ch.since = (ch.since ?? 0) + dt;

  // 目標の姿勢
  const p = {
    tip: 0, lift: 0, shift: 0, // 全身の倒れ・高さ・前後のずらし
    lean: s * 0.16 + (dashing ? 0.16 : 0), roll: swing * 0.13 * min(1, s), bob: abs(cos(ch.stride)) * 5.5 * min(1, s),
    squash: 1 + sin(t * 2.6) * 0.018 * (1 - min(1, s)) + (abs(cos(ch.stride)) - 0.5) * 0.09 * min(1, s),
    headX: -s * 0.08, headZ: -swing * 0.08 * min(1, s),
    armX: [swing * 0.95 * min(1, s), -swing * 0.95 * min(1, s)], armZ: 0.42 + s * 0.12,
    legX: [-swing * 0.95 * min(1, s), swing * 0.95 * min(1, s)],
  };
  if (act === 'slide') { // 足から低く滑る
    Object.assign(p, { tip: -1.02, lift: 3, shift: 22, lean: 0, roll: 0, bob: 0, headX: 0.62, headZ: 0, armX: [0.5, -2.2], armZ: 0.8, legX: [-0.55, -0.1], squash: 1 });
  } else if (act === 'punch' || act === 'stiff') {
    const k = act === 'punch' ? 1 : 0.4;
    Object.assign(p, { lean: 0.3 * k + (act === 'stiff' ? 0.35 : 0), armX: [-1.35 * k, 0.7], headX: -0.15 });
  } else if (act === 'stun') { // ふらふら回る
    Object.assign(p, { lean: sin(t * 5) * 0.16, roll: cos(t * 5) * 0.2, headX: sin(t * 5 + 1) * 0.2, headZ: cos(t * 5 + 1) * 0.24, armX: [0.2, 0.2], armZ: 0.75, legX: [0, 0] });
  } else if (act === 'fall') { // あおむけに転ぶ。着地で一度弾む
    const hop = max(0, sin(min(1, ch.since / 0.38) * PI)) * 15;
    Object.assign(p, { tip: -1.5, lift: 11 + hop, shift: 30, lean: 0, roll: sin(t * 7) * 0.05, headX: 0.12, armX: [-0.4, -0.4], armZ: 1.5, legX: [-0.5 + sin(t * 9) * 0.16, -0.5 - sin(t * 9) * 0.16] });
  } else if (act === 'penalty') { // しょんぼり座り込む
    Object.assign(p, { lift: -6, lean: 0.12, headX: 0.38, headZ: sin(t * 2) * 0.08, armX: [-0.3, -0.3], armZ: 0.25, legX: [-1.35, -1.35], squash: 0.94 });
  } else if (act === 'count') { // 鬼になって気合いをためる
    Object.assign(p, { bob: abs(sin(t * 8)) * 6, armX: [-2.6, -2.6], armZ: 0.5, squash: 1 + sin(t * 16) * 0.05 });
  }

  const r = act === 'slide' || act === 'fall' ? 22 : 16;
  ch.pose.rotation.x = ease(ch.pose.rotation.x, p.tip, r, dt);
  ch.pose.position.y = ease(ch.pose.position.y, p.lift, 26, dt);
  ch.pose.position.z = ease(ch.pose.position.z, p.shift, 20, dt);
  ch.body.position.y = ease(ch.body.position.y, p.bob, 30, dt);
  ch.body.rotation.x = ease(ch.body.rotation.x, p.lean, r, dt);
  ch.body.rotation.z = ease(ch.body.rotation.z, p.roll, r, dt);
  ch.body.scale.set(1 / Math.sqrt(p.squash), p.squash, 1 / Math.sqrt(p.squash));
  // カメラが上から見るので、顔が見えるよう常に少し見上げる
  ch.head.rotation.x = ease(ch.head.rotation.x, p.headX - 0.32, 14, dt);
  ch.head.rotation.z = ease(ch.head.rotation.z, p.headZ, 14, dt);
  ch.arms.forEach((a, i) => {
    const side = i ? -1 : 1;
    a.rotation.x = ease(a.rotation.x, p.armX[i], 24, dt);
    a.rotation.z = ease(a.rotation.z, side * (p.armZ + (ch.wings ? 0.12 + abs(swing) * 0.5 * min(1, s) : 0)), 18, dt);
    ch.legs[i].rotation.x = ease(ch.legs[i].rotation.x, p.legX[i], 24, dt);
  });
  // 耳・しっぽ・スカーフは遅れてついてくる
  ch.lag = ease(ch.lag, s + (act === 'slide' ? 1 : 0), 7, dt);
  ch.ears.forEach((e, i) => {
    const side = i ? -1 : 1;
    e.rotation.x = -ch.lag * 0.55 + sin(ch.stride * 2) * 0.12 * min(1, s) + (down ? -0.5 : 0);
    e.rotation.z = -side * (ch.earSpread + (down ? 0.5 : 0) + sin(t * 1.7 + i) * 0.03);
  });
  if (ch.tail) ch.tail.rotation.set(ch.lag * 0.16, sin(t * 3 + ch.stride * 0.5) * (0.16 + 0.16 * min(1, s)), 0);
  if (ch.cape) ch.cape.rotation.set(-1.05 + ch.lag * 0.85 + sin(t * 11) * 0.13 * min(1, s), sin(t * 7) * 0.2 * min(1, s) + 0.25, 0);

  const mood = down ? 'dizzy' : act === 'slide' || act === 'punch' || act === 'stiff' ? 'foul' : 'normal';
  for (const k in ch.face) ch.face[k].visible = k === mood;
  ch.horns.visible = oni;

  ch.glove.visible = punch > 0;
  if (punch > 0) {
    const k = sin(min(1, (1 - punch / TUNE.punchShow) * 1.5) * PI);
    ch.glove.scale.set(0.85 + k * 0.25, 0.85 + k * 0.25, 0.35 + k * 0.85);
  }
  ch.stars.visible = down;
  if (down) {
    const top = act === 'fall' ? 34 : act === 'penalty' ? 60 : 70;
    const back = act === 'fall' ? -10 : 0;
    ch.stars.children.forEach((m, i) => {
      const a = t * 4.2 + (i * PI) / 2;
      m.position.set(cos(a) * 21, top + sin(a * 2) * 3, back + sin(a) * 21);
      m.rotation.set(-0.5, -ch.yaw, t * 3);
    });
  }
}
