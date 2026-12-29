// 画面の切り替え。前の画面の写し（3Dの絵と、その上の紙）を1枚の紙として新しい画面に重ね、それだけを動かして捨てる。
// 新しい画面は最初から本物なので、動きの途中でも押せる（操作は待たされない）
import { copyOf } from './paper.js';

const { abs, min, max, sin, PI, hypot, atan2 } = Math;
const clamp = (v) => min(1, max(0, v));
const smooth = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };

// turn: スケッチブックのページをめくる / tear: 紙を破って場内へ飛び出す / photo: 場内の景色が1枚の写真になって落ちる / raise: 一時停止の札を引き上げる
export const TIMES = { turn: 0.42, tear: 0.4, photo: 0.52, raise: 0.2 };
const DEEP = 3; // 重ねて動かす枚数の上限。連打したら、先に動き始めた物から捨てる

// 画面の並び。右へ行くほど先
const RANK = { title: 0, settings: 1, bye: 1, shop: 1, season: 2, custom: 3, mode: 4, stage: 5, char: 6, ready: 7, final: 8 };
// どの切り替えに、どの動きを使うか。way: 指定の向き（L1／R1 で端から反対の端へ回るとき）。なければ null
export function transitionOf(from, to, way = 0) {
  if (from === to || to === 'pause' || from === 'sure' || to === 'sure') return null; // 一時停止と終了の確認は、札が下りてくる（style.css）
  if (to === 'play') return { kind: from === 'pause' ? 'raise' : 'tear' };
  if (from === 'play' || from === 'pause') return { kind: 'photo' };
  if (!(from in RANK && to in RANK)) return null;
  const next = way || (from === 'final' && to === 'ready' ? 1 : Math.sign(RANK[to] - RANK[from]) || 1); // 「もう一度」は先へ進む
  const pad = [from, to].some((s) => s === 'settings' || s === 'bye'); // せっていと終了は、メモ帳のように上へめくる
  return { kind: 'turn', spine: pad ? (next > 0 ? 'top' : 'bottom') : next > 0 ? 'left' : 'right' };
}

// 多角形のうち、直線の片側（(p - o)・n <= 0）だけを残す
function cutBy(points, o, n) {
  const side = (p) => (p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1];
  return points.flatMap((p, i) => {
    const q = points[(i + 1) % points.length];
    const [a, b] = [side(p), side(q)];
    const cross = a * b < 0 ? [[p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]] : [];
    return a <= 0 ? [p, ...cross] : cross;
  });
}

// めくれる紙の形。角から持ち上がり、折り目が綴じた側（spine）へ走る。折り目の先は裏返って手前に重なる
// keep: まだ伏せている面 / flap: 裏返って見えている面 / fold: 折り目の1点 / n: 折り目から、めくれて空いた側への向き
export function curl(k, w, h, spine) {
  const tall = spine === 'top' || spine === 'bottom';
  const [W, H] = tall ? [h, w] : [w, h];
  const go = smooth(k * 0.94 + 0.06 * clamp(k * 8)); // 指でつまんだ角は、すぐ動き出す
  const lead = W * (1 - go);
  const late = (W + H * 0.5) * (1 - go ** 1.5); // 反対の角は遅れてついてくる
  const long = hypot(H, late - lead);
  const n = [H / long, (late - lead) / long];
  const o = [(lead + late) / 2, H / 2];
  const page = [[0, 0], [W, 0], [W, H], [0, H]];
  const lifted = cutBy(page, o, [-n[0], -n[1]]);
  const over = lifted.map((p) => {
    const d = 2 * ((p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1]);
    return [p[0] - d * n[0], p[1] - d * n[1]];
  });
  const flip = spine === 'right' || spine === 'bottom';
  const put = ([x, y]) => { const X = flip ? W - x : x; return tall ? [y, X] : [X, y]; };
  const aim = [flip ? -n[0] : n[0], n[1]];
  return { keep: cutBy(page, o, n).map(put), flap: over.map(put), fold: put(o), n: tall ? [aim[1], aim[0]] : aim };
}

// 破れ目：上から下へ、ぎざぎざの線。rim: 破れた縁に見える、紙の芯の幅
export function rip(w, h, rim = 0) {
  const steps = 26;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const rough = (k) => { const s = sin(i * k) * 43758.5; return s - Math.floor(s) - 0.5; };
    return [w * (0.5 + sin(i * 0.42) * 0.022) + rough(12.99) * w * 0.026 + rim * (1 + rough(7.23)), (h * i) / steps];
  });
}
// 破れた半分（side: -1 左、1 右）の動き。上から裂けて、左右へ落ちていく
export function torn(k, side) {
  const open = smooth(k * 1.5);
  const off = clamp(k) ** 2;
  return `translate(${(side * (open * 5 + off * 62)).toFixed(2)}%, ${(off * 26).toFixed(2)}%) rotate(${(side * (open * 5 + off * 13)).toFixed(2)}deg) rotateY(${(side * sin(PI * clamp(k * 0.8)) * 34).toFixed(2)}deg)`; // 裂けた縁が手前へ反る
}
// 写真：引いて1枚の写真になり、ひらりと揺れてから落ちる
export function dropped(k) {
  const back = 1 - (1 - clamp(k / 0.45)) ** 3;
  const fall = clamp((k - 0.3) / 0.7) ** 2;
  return `translate(${(sin(fall * PI) * 5 - fall * 9).toFixed(2)}%, ${(back * -2 + fall * 118).toFixed(2)}%) rotate(${(back * -4 - fall * 17).toFixed(2)}deg) rotateX(${(sin(fall * PI * 1.5) * -34).toFixed(2)}deg) rotateY(${(sin(clamp(k * 1.15) * PI * 2) * 20).toFixed(2)}deg) scale(${(1 - back * 0.4).toFixed(3)})`;
}

const poly = (points) => (points.length < 3 ? 'polygon(0 0)' : `polygon(${points.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`);
const part = (className, ...kids) => {
  const e = document.createElement('div');
  e.className = className;
  e.append(...kids);
  return e;
};

// 動きごとに、重ねる物を組み立てて、進み具合 k（0〜1）で動かす関数を返す
const BUILD = {
  turn(box, print, { spine }) {
    const [w, h] = [innerWidth, innerHeight];
    const [page, shade, shadow, flap] = [part('sheet-old', ...print()), part('fold-shade'), part('fold-shadow'), part('fold-back', part('fold-curve'))];
    box.append(page, shade, shadow, flap);
    return (k) => {
      const { keep, flap: back, fold, n } = curl(k, w, h, spine);
      const at = (dx, dy) => `translate(${fold[0].toFixed(1)}px, ${fold[1].toFixed(1)}px) rotate(${atan2(dy, dx).toFixed(4)}rad)`;
      const up = sin(PI * clamp(k)); // 紙が浮いている高さ。影の濃さと、丸まりの大きさに使う
      page.style.clipPath = poly(keep);
      flap.style.clipPath = poly(back);
      shadow.style.clipPath = poly(back.map(([x, y]) => [x - n[0] * 16 * up, y - n[1] * 16 * up + 8 * up]));
      flap.firstChild.style.transform = at(-n[0], -n[1]);
      shade.style.transform = `${at(n[0], n[1])} scaleX(${(0.25 + up).toFixed(3)})`;
      shade.style.opacity = up.toFixed(3);
    };
  },
  tear(box, print) {
    const [w, h] = [innerWidth, innerHeight];
    const halves = [-1, 1].map((side) => {
      const edge = side < 0 ? 0 : w;
      const shape = (rim) => poly([[edge, 0], ...rip(w, h, rim), [edge, h]]);
      const [core, face] = [part('torn-core'), part('sheet-old', ...print())];
      core.style.clipPath = shape(-side * 9);
      face.style.clipPath = shape(0);
      const half = part('torn', core, face);
      box.append(half);
      return [half, side];
    });
    return (k) => { for (const [half, side] of halves) { half.style.transform = torn(k, side); half.style.setProperty('--bend', sin(PI * clamp(k * 0.8)).toFixed(3)); } };
  },
  photo(box, print) {
    const photo = part('photo', ...print());
    box.append(photo);
    return (k) => { photo.style.transform = dropped(k); photo.style.setProperty('--bend', abs(sin(clamp(k * 1.15) * PI * 2)).toFixed(3)); };
  },
  raise(box, print) {
    const board = part('raised', print().at(-1));
    box.append(board);
    return (k) => { board.style.transform = `translateY(${(-110 * clamp(k) ** 2).toFixed(2)}%)`; };
  },
};

// shoot: いま映っている3Dの絵を、1枚の canvas にして返す
export function createScenes(shoot, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let live = [];
  const drop = (s) => s.box.remove();
  return {
    // 前の画面 screen を写して、動かし始める。画面を切り替える直前に呼ぶ
    change(from, to, screen, way = 0) {
      const plan = calm() ? null : transitionOf(from, to, way);
      if (!plan) return;
      const box = part('away');
      box.inert = true;
      box.ariaHidden = 'true';
      box.classList.toggle('sly', document.body.classList.contains('sly'));
      if (screen) box.style.setProperty('--paper', getComputedStyle(screen).getPropertyValue('--paper'));
      const shot = plan.kind === 'raise' ? null : shoot();
      const print = () => {
        const [picture, papers] = [shot && copyOf(shot), screen && copyOf(screen)];
        if (papers) papers.style.display = 'flex';
        return [picture, papers].filter(Boolean);
      };
      const pose = BUILD[plan.kind](box, print, plan);
      pose(0);
      while (live.length >= DEEP) drop(live.shift());
      // 先に動き始めた紙ほど上。いまの画面は、その下からめくれる
      if (live.length) live.at(-1).box.before(box); else document.body.append(box);
      live.push({ box, pose, age: null, time: TIMES[plan.kind] });
      for (const [from, to] of [...(screen?.querySelectorAll('.leaf, .side') ?? [])].map((e, i) => [e, box.querySelectorAll('.leaf, .side')[i]])) if (to) to.scrollTop = from.scrollTop;
    },
    // 最初の1コマは進めない（新しい場所を作る間の引っかかりで、動きが飛ばないように）
    update(dt) {
      for (const s of live) {
        s.age = s.age === null ? 0 : s.age + dt;
        if (s.age < s.time) s.pose(s.age / s.time);
        else drop(s);
      }
      live = live.filter((s) => s.age < s.time);
    },
    get busy() { return live.length; },
  };
}
