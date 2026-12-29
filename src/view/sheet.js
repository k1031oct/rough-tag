// 紙1枚の動き。紙を細い帯に分け、帯どうしをばねでつないで、たわみ・遅れ・行き過ぎを作る（画面の部品には依存しない）。
// 折り目はどれも直線なので、紙は伸び縮みせず、曲がるだけになる。
const { max, min, abs, sin, cos, exp, hypot, PI } = Math;
const clamp = (v) => min(1, max(0, v));
const span = (v, a, b) => clamp((v - a) / (b - a));
const smooth = (v, a = 0, b = 1) => { const k = span(v, a, b); return k * k * (3 - 2 * k); };

// ---- 紙の種類ごとの動き。k: 進みぐあい 0〜1 / s: 帯の位置（0が付け根、1がめくれる端）
// bend(k, s): 帯が向かう角度（ラジアン。0で平ら、πで裏返し） / stiff: こしの強さ（隣の帯とそろおうとする強さ） / quick・damp: 追いつく速さと、揺れの残り方
// fly(k): 紙全体の動き。out は画面の外までの距離に対する割合、ほか（x・y・z、傾き rz・ry）は px とラジアン
// axis: めくれる向き。cone は、綴じた左の辺を軸に、右下の角から持ち上がる形
// land: 平らな面に落ち着いて終わる
const pages = 2.96; // めくり切った角度
export const KINDS = {
  // 冊子のページをめくる：角をつまんで起こす → 中ほどが遅れて付いてくる → 越えると、先があおられて倒れる
  turn: {
    time: 460, axis: 'cone', bound: true, stiff: 420, quick: 44, damp: 0.6,
    bend: (k, s) => pages * smooth(k ** 0.85 * 1.24 - (1 - s) * 0.32) - 0.6 * s * sin(PI * span(k, 0.45, 1)),
    fly: (k) => ({ x: -90 * span(k, 0.72, 1) ** 2 }), // 裏返ったページは、綴じ目の向こうへ引かれて消える
  },
  // 前のページへ戻す：付け根から倒れてきて、先が最後に着き、小さくはね返る
  unturn: {
    time: 460, axis: 'cone', bound: true, land: true, stiff: 420, quick: 44, damp: 0.5, fly: () => ({}),
    bend: (k, s) => 1.95 * (1 - smooth(k * 1.32 - s * 0.16 + 0.16)) + 0.55 * s * sin(PI * span(k, 0.05, 0.78)),
  },
  // 付箋をはがす：下の角からめくれる → 上ののりで、もたつく → はがれて、はね上がり、手に付いていく
  peel: {
    time: 540, axis: [0.42, 0.9], stiff: 420, quick: 58, damp: 0.34,
    bend(k, s) {
      const tug = 0.035 * sin(k * 95) * span(k, 0.3, 0.36) * span(0.62, k, k + 0.06); // のりが、少しずつ切れる
      const front = 1 - 0.7 * smooth(k, 0, 0.32) - 0.16 * span(k, 0.32, 0.6) + tug;
      const held = 2.1 * clamp((s - front) / 0.62) * smooth(k, 0, 0.16);
      return held + (0.5 * s - held) * smooth(k, 0.6, 0.66);
    },
    fly(k) {
      const free = span(k, 0.6, 1);
      return { out: free * free * (0.25 + 0.75 * free), y: -46 * sin(PI * min(1, free * 1.25)) + 30 * free * free, z: 95 * sin(PI * 0.5 * min(1, free * 2.2)), rz: 0.3 * free * free, ry: -0.35 * free };
    },
  },
  // 付箋を貼り戻す：上の辺が先に付き、上から下へなでて、角が小さくはねる
  stick: {
    time: 440, axis: [0.3, 0.95], land: true, stiff: 420, quick: 52, damp: 0.42,
    bend: (k, s) => 1.05 * clamp((s - 1.15 * smooth(k, 0.4, 0.78)) / 0.55 + 0.1 * (1 - smooth(k, 0.4, 0.78))),
    fly(k) { const far = (1 - span(k, 0, 0.46)) ** 2.4; return { out: far, y: -34 * far, z: 80 * far, rz: 0.16 * far }; },
  },
  // 札を抜き取る：手前の端をつまんで反らせる → テープが少しこらえる → 尾を引いて抜ける
  pull: {
    time: 380, axis: [0.97, 0.24], stiff: 1500, quick: 62, damp: 0.42,
    bend: (k, s) => 1.5 * smooth(k, 0, 0.26) * s * s * (1 - 0.7 * smooth(k, 0.34, 0.6)) - 0.34 * (1 - s) * sin(PI * span(k, 0.3, 0.95)),
    fly(k) { const go = span(k, 0.24, 1); return { out: 0.018 * smooth(k, 0.06, 0.24) + 0.982 * go ** 2.1, y: 16 * go * go, z: 10 * smooth(k, 0.1, 0.3) + 46 * go, rz: 0.13 * go ** 1.5 }; },
  },
  // 札を差し入れる：滑り込んで、わずかに行き過ぎて戻る。後ろの端は遅れて寝る
  push: {
    time: 400, axis: [0.97, 0.24], land: true, stiff: 1500, quick: 50, damp: 0.42,
    bend: (k, s) => 1.05 * s ** 1.4 * (1 - smooth(k, 0.34, 0.72)),
    fly(k) { const far = (1 - span(k, 0, 0.62)) ** 2.6; const over = 0.022 * sin(PI * span(k, 0.45, 0.86)); return { out: far - over, y: 10 * far, z: 44 * far, rz: 0.09 * far - 0.16 * over }; },
  },
};

const FRAME = 1 / 120;
const memo = new Map();
// 帯ごとの角度の移り変わり。[こま][帯]
export function bends(kind, bits) {
  const id = `${kind}/${bits}`;
  if (memo.has(id)) return memo.get(id);
  const { time, bend, stiff, quick, damp, bound, land } = KINDS[kind];
  const T = time / 1000;
  const count = Math.ceil(T / FRAME);
  const at = (i) => (i + 0.5) / bits;
  const a = Array.from({ length: bits }, (_, i) => bend(0, at(i)));
  const v = a.map(() => 0);
  const link = stiff * (bits / 14) ** 2;
  const out = [[...a]];
  const STEPS = 16;
  const h = T / count / STEPS;
  for (let f = 1; f <= count; f++) {
    for (let n = 0; n < STEPS; n++) {
      const k = (f - 1 + (n + 1) / STEPS) / count;
      const was = [...a];
      for (let i = 0; i < bits; i++) {
        const before = i ? was[i - 1] : bound ? 0 : was[0];
        const after = i < bits - 1 ? was[i + 1] : was[i];
        const soft = i ? 1 : 0.12; // 綴じ目は、折り癖が付いていて曲がりやすい
        v[i] += (quick * quick * (bend(k, at(i)) - was[i]) - 2 * damp * quick * v[i] + link * (soft * (before - was[i]) + after - was[i])) * h;
        a[i] += v[i] * h;
        if (land && a[i] < 0) { a[i] = 0; v[i] *= -0.45; } // 下の紙に当たって、はね返る
      }
    }
    const calm = land ? 1 - smooth(f / count, 0.84, 1) : 1;
    out.push(a.map((x) => x * calm));
  }
  memo.set(id, out);
  return out;
}

// ---- 形。行列は列ごとに並べた16個（CSS の matrix3d と同じ）
const times = (a, b) => {
  const m = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) m[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return m;
};
const move = (x, y, z = 0) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
// 軸 (x, y, z) のまわりに a 回す
const spin = (x, y, z, a) => {
  const [c, s] = [cos(a), sin(a)];
  const t = 1 - c;
  return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0, t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0, t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0, 0, 0, 0, 1];
};
export const apply = (m, [x, y]) => [m[0] * x + m[4] * y + m[12], m[1] * x + m[5] * y + m[13], m[2] * x + m[6] * y + m[14]];

// 折り目：点 p を通り、n の側が先の帯になる直線
function creases({ axis }, w, h, bits) {
  const corners = [[0, 0], [w, 0], [w, h], [0, h]];
  if (axis === 'cone') { // 綴じた辺の延長（下）にある1点から、扇のように広がる
    const deep = h * 2.1;
    const wide = Math.atan2(w, deep - h);
    return Array.from({ length: bits + 1 }, (_, i) => { const a = (wide * i) / bits; return { p: [0, deep], n: [cos(a), sin(a)] }; });
  }
  const size = hypot(...axis);
  const n = axis.map((v) => v / size);
  const far = corners.map(([x, y]) => x * n[0] + y * n[1]);
  const [lo, hi] = [min(...far), max(...far)];
  return Array.from({ length: bits + 1 }, (_, i) => { const d = lo + ((hi - lo) * i) / bits; return { p: [n[0] * d, n[1] * d], n }; });
}
// 多角形から、直線の手前（side -1）か先（1）を切り出す。lap だけ余分に残し、つなぎ目にすき間を出さない
function cut(shape, { p, n }, side, lap) {
  const d = ([x, y]) => ((x - p[0]) * n[0] + (y - p[1]) * n[1]) * side + lap;
  return shape.flatMap((q, i) => {
    const r = shape[(i + 1) % shape.length];
    const [a, b] = [d(q), d(r)];
    const mid = a * b < 0 ? [[q[0] + ((r[0] - q[0]) * a) / (a - b), q[1] + ((r[1] - q[1]) * a) / (a - b)]] : [];
    return a >= 0 ? [q, ...mid] : mid;
  });
}
const rect = (w, h, m = 0) => [[-m, -m], [w + m, -m], [w + m, h + m], [-m, h + m]];

// 光は左上の手前から
const LIGHT = [-0.36, -0.48, 0.8];
const shadeOf = (m) => {
  const face = m[10] >= 0 ? 1 : -1; // 裏を向いたら、裏の面で受ける
  const lit = max(0, (m[8] * LIGHT[0] + m[9] * LIGHT[1] + m[10] * LIGHT[2]) * face) / LIGHT[2];
  return clamp((1 - lit) * (face > 0 ? 0.44 : 0.3)); // 裏は、光が透ける分だけ明るい
};
// 点の移り先を、1枚の影の形（平面の変形）に直す
function flatten(from, to) {
  const solve = (k) => {
    const n = from.length;
    const [mx, my, mk] = [0, 1].map((i) => from.reduce((s, q) => s + q[i], 0) / n).concat(to.reduce((s, q) => s + q[k], 0) / n);
    let [xx, xy, yy, xk, yk] = [0, 0, 0, 0, 0];
    from.forEach(([x, y], i) => { const [a, b, c] = [x - mx, y - my, to[i][k] - mk]; xx += a * a; xy += a * b; yy += b * b; xk += a * c; yk += b * c; });
    const det = xx * yy - xy * xy;
    const [p, q] = [(xk * yy - yk * xy) / det, (yk * xx - xk * xy) / det];
    return [p, q, mk - p * mx - q * my];
  };
  const [[a, c, e], [b, d, f]] = [solve(0), solve(1)];
  return [a, b, 0, 0, c, d, 0, 0, 0, 0, 1, 0, e, f, 0, 1];
}

// w×h の紙の動き。side: 1なら右へ、-1なら左へ出入りする（綴じたページは、いつも左が付け根） / out: 画面の外までの距離
// view: 見る人の位置（紙の左上から測った x, y と、面からの距離）。裏と表のどちらが見えるかを決める
export function flight(kind, { w, h, side = 1, out = w, bits = 14, view = { x: w / 2, y: h / 2, z: 1500 } }) {
  const K = KINDS[kind];
  const flip = side < 0 && !K.bound;
  const mirror = (m) => (flip ? times(times([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, w, 0, 0, 1], m), [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, w, 0, 0, 1]) : m);
  const swap = (shape) => (flip ? shape.map(([x, y]) => [w - x, y]) : shape);
  const lines = creases(K, w, h, bits);
  const strips = lines.slice(1).map((next, i) => {
    const slice = (shape) => { const s = i ? cut(shape, lines[i], 1, 0) : shape; return i < bits - 1 ? cut(s, next, -1, 2) : s; };
    return { shape: swap(slice(rect(w, h))), wide: swap(slice(rect(w, h, 14))), at: [], back: [], dark: [] };
  });
  const cast = { at: [], near: [], far: [] };
  const table = bends(kind, bits);
  table.forEach((row, f) => {
    const { out: gone = 0, x: aside = 0, y = 0, z = 0, rz = 0, ry = 0 } = K.fly(f / (table.length - 1));
    let m = times(times(times(move(w / 2 + gone * out + aside, h / 2 + y, z), spin(0, 0, 1, rz)), spin(0, 1, 0, ry)), move(-w / 2, -h / 2));
    const [from, to] = [[], []];
    let high = 0;
    strips.forEach((s, i) => {
      const { p, n } = lines[i];
      m = times(times(times(m, move(...p)), spin(n[1], -n[0], 0, row[i] - (i ? row[i - 1] : 0))), move(-p[0], -p[1]));
      const seen = mirror(m);
      s.at.push(seen);
      const o = apply(seen, s.shape[0]);
      const back = seen[8] * (view.x - o[0]) + seen[9] * (view.y - o[1]) + seen[10] * (view.z - o[2]) < 0;
      s.back.push(back ? 0.9 : 0);
      s.dark.push(shadeOf(seen));
      for (const q of s.shape) {
        const [x, y2, up] = apply(seen, q);
        from.push(q);
        to.push([x + max(0, up) * 0.1, y2 + max(0, up) * 0.2]); // 高いほど、影は光の反対へ離れる
        high += max(0, up) / s.shape.length;
      }
    });
    high /= bits;
    const shape = flatten(from, to);
    const thin = min(1, abs(shape[0] * shape[5] - shape[1] * shape[4]) * 5); // 真横を向いた紙は、影も線になって消える
    cast.at.push(shape);
    cast.near.push(thin * min(1, high / 5) * 0.5 * exp(-high / 34));
    cast.far.push(thin * 0.4 * (1 - exp(-high / 26)) * exp(-high / 420));
  });
  return { time: K.time, strips, cast };
}
export const css = (m) => `matrix3d(${m.map((v) => (abs(v) < 1e-6 ? 0 : +v.toFixed(6))).join(',')})`;
