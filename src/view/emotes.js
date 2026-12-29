// エモートの姿勢。品ぞろえと値段は meta/shop.js。p と t の意味は persona.js と同じ（見た目だけ）。
// どのキャラでも同じ動きにして、体つきの違いで個性を出す。
const { sin, cos, abs, max, min, PI } = Math;
const beat = (v) => [max(0, sin(v)), max(0, -sin(v))];

export const EMOTE_POSES = {
  // 身を乗り出して、両手を耳の横でひらひら
  tongue: { mood: 'foul', pose(p, { t }) {
    Object.assign(p, { lean: 0.34, headX: -0.28, headZ: sin(t * 13) * 0.26, bob: abs(sin(t * 13)) * 3, roll: 0, armX: [-0.4, -0.4], armZ: 2.25 + sin(t * 26) * 0.3, legX: [0.2, -0.2] });
  } },
  // 背を向けて、お尻を左右に
  butt: { mood: 'foul', pose(p, { t }) {
    Object.assign(p, { spin: PI, lean: 0.62, headX: -0.45, headY: 0.8, roll: sin(t * 17) * 0.3, bob: abs(sin(t * 17)) * 4, armX: [-0.9, -0.9], armZ: 0.2, tailX: -0.25, tailZ: sin(t * 17) * 0.6, squash: 0.92 });
  } },
  // 手拍子しながら、左右に体をゆする
  clap: { mood: 'happy', pose(p, { t }) {
    Object.assign(p, { lean: -0.08, roll: sin(t * 7) * 0.2, headZ: -sin(t * 7) * 0.22, bob: abs(sin(t * 7)) * 6, armX: [-1.45, -1.45], armZ: -0.12 + abs(cos(t * 14)) * 0.5, legX: [0, 0] });
  } },
  // 座り込んで、頭をこっくり
  nap: { mood: 'normal', pose(p, { t }) {
    Object.assign(p, { lift: -6, lean: 0.1, roll: 0, bob: 0, headX: 0.3 + sin(t * 2.4) * 0.16, headZ: 0.32, armX: [-0.35, -0.35], armZ: 0.12, legX: [-1.35, -1.35], squash: 0.98 + sin(t * 2.4) * 0.06 });
  } },
  // 片手を上げて、その場で回る
  spin: { mood: 'happy', pose(p, { t }) {
    Object.assign(p, { spin: t * 11, lean: 0, roll: 0.12, bob: 4 + abs(sin(t * 5.5)) * 8, headX: -0.18, armX: [-0.2, -0.2], armZ: [2.5, 0.9], legX: [0.5, -0.1] });
  } },
  // 片手を大きくふる
  wave: { mood: 'happy', pose(p, { t }) {
    Object.assign(p, { lean: -0.04, roll: sin(t * 5) * 0.08, bob: abs(sin(t * 5)) * 4, headZ: 0.16, headX: -0.1, armX: [-0.2, 0], armZ: [2.3 + sin(t * 12) * 0.45, 0.3], legX: [0, 0] });
  } },
  bow: { mood: 'normal', pose(p, { t }) {
    const k = 0.5 - 0.5 * cos(min(1, (t % 1.8) / 1.5) * PI * 2);
    Object.assign(p, { lean: k * 0.85, headX: k * 0.3, headZ: 0, roll: 0, bob: 0, armX: [k * 0.6, k * 0.6], armZ: 0.1, legX: [0, 0] });
  } },
  // 腕を交互に上げて、足踏み
  dance: { mood: 'happy', pose(p, { t }) {
    const [a, b] = beat(t * 8);
    Object.assign(p, { lean: 0, roll: sin(t * 8) * 0.22, spin: sin(t * 4) * 0.7, bob: (a + b) * 9, headZ: -sin(t * 8) * 0.24, armX: [-0.3, -0.3], armZ: [0.4 + a * 2, 0.4 + b * 2], legX: [-a * 0.8, -b * 0.8], squash: 0.92 + (a + b) * 0.14 });
  } },
  // 両手で目をこする
  cry: { mood: 'scared', pose(p, { t }) {
    Object.assign(p, { lean: 0.2, headX: 0.26, headZ: sin(t * 15) * 0.1, roll: 0, bob: abs(sin(t * 15)) * 2, armX: [-2.2 + sin(t * 15) * 0.14, -2.2 - sin(t * 15) * 0.14], armZ: -0.3, legX: [0.1, -0.1], squash: 0.94 });
  } },
  // 両手を上げて跳ねる
  cheer: { mood: 'happy', pose(p, { t }) {
    const h = abs(sin(t * 6));
    Object.assign(p, { lean: -0.12, roll: 0, headX: -0.28, headZ: sin(t * 6) * 0.1, bob: h * 20, armX: [-0.2, -0.2], armZ: 1.9 + h * 0.7, legX: [0.4 * h, -0.4 * h], squash: 0.88 + h * 0.24 });
  } },
};
