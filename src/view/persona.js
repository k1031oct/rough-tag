// キャラごとの動きの癖。animate.js が作った基本の姿勢 p を、性格に合わせて書き換える（見た目だけ）。
//
// p: tip 全身の倒れ / lift 高さ / shift 前後 / lean 前傾 / roll 左右の傾き / bob 弾み / squash 縦の伸び
//    headX・headY・headZ 頭 / armX・legX [右, 左]（負の値で前へ） / armZ 腕の開き（数値か [右, 左]） / spin 体の向き / tailX しっぽ
// c: t 時刻 / s 歩きの強さ 0〜1 / fast ダッシュ中 / swing 足の振り -1〜1 / step 歩みの位相 / since 今の動きに入ってからの時間
//
// color: 名札と固有犯則の演出の色 / rate: 足の運びの速さ / flop: 走るときの頭と腕の揺れの大きさ / walk: 歩き方 / idle: 立っているときの仕草
// held: つかまれたときのもがき方 / lose: つかまった後 / win: 勝ったとき / loseMood: つかまった後の表情
const { sin, cos, abs, max, min, PI } = Math;

// period 秒ごとに length 秒だけ 1 になる、角の丸い山
export const pulse = (t, period, length) => {
  const q = t % period;
  return q < length ? min(1, q * 5, (length - q) * 5) : 0;
};
const blend = (p, g, to) => {
  for (const k in to) {
    const pair = Array.isArray(to[k]) || Array.isArray(p[k]);
    const mix = (from, goal) => from + (goal - from) * g;
    p[k] = pair ? [0, 1].map((i) => mix(p[k]?.[i] ?? p[k] ?? 0, to[k][i] ?? to[k])) : mix(p[k] ?? 0, to[k]);
  }
};
const beat = (v) => [max(0, sin(v)), max(0, -sin(v))]; // 右、左、右、左……

export const PERSONA = {
  // とぼけた忍び屋：地面をかくように、低く小走り。立つと左右をうかがう。つかまると死んだふり
  dogu: {
    color: '#c9824f', rate: 1.45, flop: 0.8, loseMood: 'normal',
    walk(p, { s, swing }) {
      blend(p, s, { lean: 0.42, bob: 1.2, roll: swing * 0.1, headX: -0.3, headZ: 0, armX: [-1 + swing * 0.8, -1 - swing * 0.8], armZ: 0.42, squash: 0.97 });
    },
    idle(p, { t }) {
      const g = pulse(t, 5.6, 2.8);
      blend(p, g, { lean: 0.24, squash: 0.96, headX: -0.08, armX: [-0.9, -0.9], armZ: -0.1 });
      p.headY = sin(t * 2.7) * 0.85 * g;
    },
    held(p, { t }) {
      const twitch = pulse(t, 0.7, 0.16);
      Object.assign(p, { lift: 2, roll: 0.1 + twitch * 0.16, lean: -0.12, headX: 0.5, headZ: 0.42, armX: [0.1, 0.1], armZ: 0.12 + twitch * 0.5, legX: [0.1, -0.1 - twitch * 0.6], squash: 1.04 });
    },
    lose(p, { t }) {
      const twitch = pulse(t, 2.6, 0.3);
      Object.assign(p, { tip: 1.48, lift: 12, shift: -28, lean: 0, headX: -0.15, armX: [-0.5, -0.5], armZ: 1.35, legX: [0.2 + twitch * 0.5, 0.2] });
    },
    win(p, { t }) {
      Object.assign(p, { lean: 0.05, headZ: sin(t * 2) * 0.16, headX: 0.06, armX: [-1.3, -1.3], armZ: -0.3 + abs(sin(t * 5)) * 0.42, bob: 0, squash: 1 + sin(t * 10) * 0.015 });
    },
  },
  // はしゃぐ負けず嫌い：両足をそろえて跳ねて走る。じっとしていられない。つかまると地団駄
  pyoko: {
    color: '#ff5464', rate: 1, flop: 1, loseMood: 'scared',
    walk(p, { s, step }) {
      const h = abs(sin(step * 0.5));
      const kick = cos(step * 0.5) * (sin(step * 0.5) < 0 ? -1 : 1);
      blend(p, s, { bob: h * 15, roll: 0, lean: 0.2 + kick * 0.12, headX: -0.1 - kick * 0.12, headZ: 0, armX: [0.5 - h * 1.5, 0.5 - h * 1.5], armZ: 0.45, legX: [kick * 1.1, kick * 1.1], squash: 0.88 + h * 0.24 });
    },
    idle(p, { t }) {
      const g = pulse(t, 3.2, 1.3);
      p.bob += abs(sin(t * 7.2)) * 11 * g;
      p.squash += (abs(sin(t * 7.2)) - 0.4) * 0.14 * g;
      p.legX = [0, -max(0, sin(t * 16)) * 0.4 * (1 - g)]; // 待ちきれずに足を鳴らす
      p.headZ = sin(t * 1.6) * 0.16;
    },
    held(p, { t }) {
      Object.assign(p, { lift: 5, lean: 0.1 + sin(t * 24) * 0.16, roll: 0, headZ: sin(t * 24) * 0.12, armX: [-2.3 + sin(t * 30) * 0.5, -2.3 - sin(t * 30) * 0.5], armZ: 0.6, legX: [sin(t * 44) * 1.2, -sin(t * 44) * 1.2], squash: 1.05 });
    },
    lose(p, { t }) {
      const [a, b] = beat(t * 15);
      Object.assign(p, { bob: (a + b) * 3, lean: 0.22, headX: 0.2, headZ: sin(t * 15) * 0.14, armX: [-1.9 * a - 0.2, -1.9 * b - 0.2], armZ: 0.5, legX: [-1 * a, -1 * b], squash: 0.96 });
    },
    win(p, { t }) {
      const h = abs(sin(t * 5));
      Object.assign(p, { bob: h * 26, squash: 0.86 + h * 0.28, armX: [-0.3, -0.3], armZ: 1.5 + h * 0.8, legX: [0.5 * h, -0.5 * h], headX: -0.15, spin: Math.floor((t * 5) / PI) % 3 === 2 ? ((t * 5) % PI) * 2 : 0 });
    },
  },
  // 食えない口達者：もみ手をしながら、腹を突き出して忍び足。立つと腹つづみ。つかまると土下座
  tanukeru: {
    color: '#f0b445', rate: 0.74, flop: 1.1, loseMood: 'happy',
    walk(p, { s, swing, fast }) {
      blend(p, s, { lean: fast ? 0.12 : -0.16, roll: swing * 0.27, headX: 0.12, headZ: -swing * 0.1, bob: abs(swing) * 6, armX: [-1.2 + swing * 0.14, -1.2 - swing * 0.14], armZ: -0.22, legX: [-swing * 1.35, swing * 1.35] });
    },
    idle(p, { t }) {
      const [a, b] = beat(t * 11);
      blend(p, pulse(t, 4.8, 2.6), { lean: -0.24, headX: 0.1, armX: [-0.7 - a * 0.8, -0.7 - b * 0.8], armZ: 0.02, squash: 1 + sin(t * 22) * 0.035 });
    },
    held(p, { t }) {
      Object.assign(p, { lift: 3, lean: 0.12, roll: sin(t * 9) * 0.1, headX: 0.1 + sin(t * 17) * 0.24, armX: [-1.9 + sin(t * 17) * 0.2, -1.9 + sin(t * 17) * 0.2], armZ: -0.4, legX: [sin(t * 14) * 0.5, -sin(t * 14) * 0.5] });
    },
    lose(p, { t }) {
      const bow = 0.5 + 0.5 * sin(t * 2.6);
      Object.assign(p, { lift: -7, lean: 0.14 + bow * 0.75, headX: 0.1 + bow * 0.2, armX: [-1.5 - bow * 0.8, -1.5 - bow * 0.8], armZ: 0.05, legX: [-1.35, -1.35], squash: 0.94 });
    },
    win(p, { t }) {
      const [a, b] = beat(t * 9);
      Object.assign(p, { lean: -0.22, roll: sin(t * 4.5) * 0.24, bob: abs(sin(t * 4.5)) * 7, spin: sin(t * 2.25) * 0.6, headZ: -sin(t * 4.5) * 0.2, armX: [-0.6 - a, -0.6 - b], armZ: 0.05, legX: [-a * 0.7, -b * 0.7] });
    },
  },
  // けんかっ早い正面突破：腕を振って、のしのし踏み鳴らす。立つとシャドーボクシング。つかまると大暴れ
  hariki: {
    color: '#ff8a3c', rate: 0.92, flop: 0.9, loseMood: 'foul',
    walk(p, { s, swing, step }) {
      const h = abs(cos(step));
      blend(p, s, { lean: 0.3, roll: swing * 0.12, bob: h * 8, squash: 0.86 + h * 0.2, headX: -0.22, headZ: 0, armX: [-0.5 + swing * 1.4, -0.5 - swing * 1.4], armZ: 0.62, legX: [-swing * 1.25, swing * 1.25] });
    },
    idle(p, { t }) {
      const g = pulse(t, 3.8, 2);
      const [a, b] = beat(t * 14);
      blend(p, g, { lean: 0.22, roll: sin(t * 14) * 0.12, bob: abs(sin(t * 14)) * 3, headX: -0.1, armX: [-0.7 - a * 1, -0.7 - b * 1], armZ: 0.2, legX: [0.35, -0.35] });
    },
    held(p, { t }) {
      Object.assign(p, { lift: 5, roll: sin(t * 31) * 0.34, lean: sin(t * 23) * 0.28, headZ: sin(t * 27) * 0.35, armX: [sin(t * 38) * 2, -sin(t * 38) * 2], armZ: 1.1, legX: [sin(t * 40) * 1.2, -sin(t * 40) * 1.2], squash: 1 + sin(t * 31) * 0.1 });
    },
    lose(p, { t }) {
      Object.assign(p, { tip: -1.45, lift: 11 + abs(sin(t * 11)) * 3, shift: 28, lean: 0, roll: sin(t * 11) * 0.12, headZ: sin(t * 11) * 0.3, armX: [sin(t * 22) * 0.9, -sin(t * 22) * 0.9], armZ: 1.3, legX: [-0.6 + sin(t * 22) * 0.7, -0.6 - sin(t * 22) * 0.7] });
    },
    win(p, { t }) {
      const h = abs(sin(t * 6));
      Object.assign(p, { lean: -0.2, headX: -0.3, bob: h * 6, squash: 0.92 + h * 0.16, armX: [-0.4, -0.4], armZ: 1.7 + h * 0.6, legX: [0.25, -0.25] });
    },
  },
  // のんき者：左右にゆらゆら、よたよた歩く。立つとうとうとして、はっと起きる。つかまっても寝る
  puko: {
    color: '#b98cf0', rate: 0.64, flop: 1.25, loseMood: 'normal',
    walk(p, { s, swing, step }) {
      blend(p, s, { lean: -0.05, roll: swing * 0.38, bob: abs(swing) * 3, headX: 0.05, headZ: sin(step - 0.9) * 0.28, armX: [swing * 0.25, -swing * 0.25], armZ: 0.5, legX: [-swing * 0.75, swing * 0.75], squash: 1 + abs(swing) * 0.05 });
      p.tailZ = -swing * 0.35 * s;
    },
    idle(p, { t }) {
      const k = (t % 6.5) / 6.5; // だんだん頭が落ちて、はっと戻る
      p.headX = k < 0.86 ? k * k * 0.85 : -0.22;
      p.headZ = k < 0.86 ? k * 0.3 : 0;
      p.lean = k < 0.86 ? k * 0.14 : -0.12;
      p.squash = 1 + sin(t * 1.5) * 0.05;
      p.tailZ = sin(t * 1.1) * 0.22;
    },
    held(p, { t }) {
      Object.assign(p, { lift: 5, roll: sin(t * 6) * 0.28, lean: -0.05, headZ: sin(t * 6 + 1) * 0.3, armX: [-0.3, -0.3], armZ: 2.2, legX: [sin(t * 6) * 0.5, sin(t * 6 + 0.6) * 0.5] });
    },
    lose(p, { t }) {
      Object.assign(p, { lift: -6, lean: 0.14, headX: 0.42 + sin(t * 1.5) * 0.08, headZ: 0.34, armX: [-0.35, -0.35], armZ: 0.12, legX: [-1.35, -1.35], squash: 0.98 + sin(t * 1.5) * 0.07 });
    },
    win(p, { t }) {
      Object.assign(p, { spin: t * 2.2, bob: abs(sin(t * 2.2)) * 5, roll: sin(t * 4.4) * 0.14, headZ: sin(t * 2.2) * 0.2, armX: [-0.4, -0.4], armZ: 1.25, tailX: 0.1 });
    },
  },
  // 気取り屋：翼を後ろへ流し、頭を低くしてすべるように走る。立つと羽づくろい。つかまるとそっぽを向く
  kuroe: {
    color: '#6f9bff', rate: 1.2, flop: 0.45, loseMood: 'normal',
    walk(p, { t, s, swing, fast }) {
      blend(p, s, { lean: fast ? 0.72 : 0.48, bob: 1.5, roll: swing * 0.05, headX: fast ? -0.62 : -0.42, headZ: 0, armX: [1, 1], armZ: (fast ? 1 : 0.55) + sin(t * 20) * 0.05, legX: [-swing * 1.1, swing * 1.1], squash: 1 });
    },
    idle(p, { t }) {
      const g = pulse(t, 5, 2.6);
      blend(p, g, { headX: 0.28 + sin(t * 13) * 0.09, headZ: 0.2, lean: -0.05, armX: [-0.25, 0], armZ: [0.95, 0.15] });
      p.headY = 0.95 * g + (1 - g) * sin(t * 0.6) * 0.3;
    },
    held(p, { t }) {
      Object.assign(p, { lift: 7, lean: -0.08, roll: sin(t * 20) * 0.08, headX: -0.15, headY: 0.55, armX: [0, 0], armZ: 1.25 + sin(t * 38) * 0.75, legX: [0.4, 0.2] });
    },
    lose(p, { t }) {
      const shrug = pulse(t, 3.4, 0.9);
      Object.assign(p, { lift: -4, spin: 2.5, lean: -0.05, headX: -0.12 + shrug * 0.2, headY: -0.35 - shrug * 0.25, armX: [0.1, 0.1], armZ: 0.15 + shrug * 0.7, legX: [-0.9, -0.9] });
    },
    win(p, { t }) {
      const g = pulse(t, 2.8, 1.7);
      Object.assign(p, { headX: -0.18, armX: [0, 0], armZ: 0.2 });
      blend(p, g, { lean: 0.62, headX: 0.2, armX: [-1.1, 0.3], armZ: [-0.25, 1.35], legX: [0.35, -0.2] });
    },
  },
  // 人なつっこい甘えん坊：耳と体を弾ませて、つんのめりながら駆ける。立つとお尻ごとしっぽを振る。つかまると、腹を見せて降参する
  wafuru: {
    color: '#e8663f', rate: 1.12, flop: 1.2, loseMood: 'happy',
    walk(p, { s, swing, step }) {
      const h = abs(sin(step));
      blend(p, s, { lean: 0.1 + h * 0.3, bob: h * 9, roll: swing * 0.08, headX: -0.34 + h * 0.2, headZ: swing * 0.12, armX: [-1 + h * 1.7, -1 + h * 1.7], armZ: 0.3, legX: [0.8 - h * 1.5, 0.8 - h * 1.5], squash: 1.06 - h * 0.12 });
      p.tailZ = sin(step * 2) * 0.3 * s;
    },
    idle(p, { t }) {
      const g = pulse(t, 5.4, 2.2); // 首をかしげて、じっと見る
      p.roll = sin(t * 9) * 0.1 * (1 - g);
      p.tailZ = sin(t * 18) * 0.5;
      blend(p, g, { lean: 0.14, headZ: 0.42 * (sin(t * 0.6) > 0 ? 1 : -1), headX: -0.12, armX: [-0.7, -0.7], armZ: 0 });
    },
    held(p, { t }) { // 犬かき
      Object.assign(p, { lift: 5, lean: 0.4, roll: 0, headX: -0.4, armX: [-1.2 + sin(t * 18) * 1, -1.2 - sin(t * 18) * 1], armZ: 0.2, legX: [-sin(t * 18) * 1, sin(t * 18) * 1], tailZ: sin(t * 22) * 0.5 });
    },
    lose(p, { t }) {
      Object.assign(p, { tip: -1.4, lift: 11, shift: 28, lean: 0, roll: sin(t * 3) * 0.24, headX: 0.2, headZ: sin(t * 3 - 0.8) * 0.3, armX: [-1.5, -1.5], armZ: 0.3, legX: [-1.2 + sin(t * 12) * 0.15, -1.2], tailZ: sin(t * 14) * 0.5 });
    },
    win(p, { t }) { // 前足を伏せて、お尻を振る。「もう1回！」の誘い
      const h = abs(sin(t * 7));
      Object.assign(p, { lean: 0.62, headX: -0.62, headZ: 0, roll: sin(t * 14) * 0.18, bob: h * 8, armX: [-1.5, -1.5], armZ: 0.5, legX: [0.3, 0.3], tailZ: sin(t * 20) * 0.7, squash: 0.92 + h * 0.12 });
    },
  },
  // 気まぐれなすまし屋：一直線に足を運び、音もなく歩く。立つと、のびをして顔を洗う。つかまると、液体のようにのびる
  myaro: {
    color: '#6fd0d8', rate: 0.86, flop: 0.25, loseMood: 'normal',
    walk(p, { s, swing, step, fast }) {
      blend(p, s, { lean: fast ? 0.5 : 0.18, bob: 0.6, roll: -swing * 0.06, headX: fast ? -0.42 : -0.2, headZ: 0, armX: [swing * 0.7 - 0.2, -swing * 0.7 - 0.2], armZ: -0.06, legX: [-swing * 0.9, swing * 0.9], squash: 1.02 + sin(step * 2) * 0.025 });
      p.tailX = 0.3 * s;
    },
    idle(p, { t }) {
      const [wash, long] = [pulse(t, 6.4, 2.6), pulse(t + 3, 6.4, 1.3)];
      blend(p, wash, { headZ: 0.26, headX: 0.16 + sin(t * 8) * 0.08, armX: [-2.35 + sin(t * 8) * 0.24, 0.1], armZ: [-0.1, 0.1] });
      blend(p, long, { lean: 0.5, headX: -0.5, armX: [-1.9, -1.9], armZ: 0.1, squash: 1.12 });
      p.tailZ = sin(t * 1.6) * 0.2;
    },
    held(p, { t }) {
      Object.assign(p, { lift: 7, lean: -0.06, roll: sin(t * 3) * 0.1, headX: -0.08, headZ: sin(t * 3 - 1) * 0.16, armX: [-0.3, -0.3], armZ: 1.9, legX: [0.12, -0.06], squash: 1.28 });
    },
    lose(p, { t }) { // 丸くなって、ふて寝
      Object.assign(p, { lift: -6, roll: 0.5, lean: 0.5, spin: -0.9, headX: 0.5, headZ: -0.36, armX: [-1.4, -1.1], armZ: -0.1, legX: [-1.3, -1.3], squash: 0.86 + sin(t * 1.8) * 0.04, tailZ: sin(t * 1.8) * 0.16 });
    },
    win(p, { t }) { // 招き猫
      Object.assign(p, { lift: -5, lean: -0.06, headX: -0.06, headZ: 0.14, roll: 0, armX: [-2.6 + abs(sin(t * 5)) * 0.8, -0.3], armZ: [0.25, 0.1], legX: [-1.35, -1.35] });
    },
  },
};

// 固有犯則の見せ場。短い動きなので、出した後もしばらくこの姿勢を保つ（操作はもう利く）
export const FLAIR = { burrow: ['emerge', 0.5], decoy: ['decoy', 0.55], cloud: ['cloud', 0.6], bark: ['bark', 0.6], feint: ['feint', 0.3] };
