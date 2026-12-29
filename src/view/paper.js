// 紙の動きを画面に出す。動かすのは紙の写しだけ（形と陰影は view/sheet.js）。
// 写しは細い帯に分けて重ね、帯ごとに傾ける。本物はいつもその場にあり、動きの途中でも押せる（操作は待たされない）
import { css, flight } from './sheet.js';

const REACH = 1500; // 目から紙の面までの距離
const make = (className, style = {}) => { const e = Object.assign(document.createElement('div'), { className }); Object.assign(e.style, style); return e; };
const polygon = (shape) => `polygon(${shape.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`;

// 紙 e の、いまの姿を覚える。大きさと位置も、いま測る
export function snapshot(e) {
  const r = e.getBoundingClientRect();
  const [w, h] = [e.offsetWidth, e.offsetHeight];
  const look = getComputedStyle(e);
  const drawn = [...e.querySelectorAll('canvas')];
  const scroll = e.scrollTop;
  const gutter = e.offsetWidth - e.clientWidth; // 送りの棒の幅。写しには棒が出ないので、その分を空けて折り返しをそろえる
  const master = e.cloneNode(true);
  Object.assign(master.style, { left: 0, top: 0, width: `${w}px`, height: `${h}px`, paddingRight: `${parseFloat(look.paddingRight) + gutter}px` });
  master.classList.add('copy');
  master.querySelectorAll('canvas').forEach((c, i) => { const d = drawn[i]; if (d.width && d.height) c.getContext('2d').drawImage(d, 0, 0); });
  // 見た目の指定が親の名前で決まるので、親は枠だけを写して中に入れる
  const homes = [];
  for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) homes.push(p.cloneNode(false));
  return {
    w, h, scroll, x: r.left + r.width / 2 - w / 2, y: r.top + r.height / 2 - h / 2, tilt: look.rotate, color: look.getPropertyValue('--paper'), zone: r.left + r.width / 2 < innerWidth / 2 ? -1 : 1,
    // 写しを1枚作って into に入れる。画面につないだ後に呼ぶ（送りの位置が効くように）
    into(box) {
      const copy = master.cloneNode(true);
      const pics = master.querySelectorAll('canvas');
      copy.querySelectorAll('canvas').forEach((c, i) => { if (pics[i].width && pics[i].height) c.getContext('2d').drawImage(pics[i], 0, 0); });
      box.append(homes.reduce((inner, p) => { const shell = p.cloneNode(false); shell.removeAttribute('style'); shell.classList.add('shell'); shell.append(inner); return shell; }, copy));
      copy.scrollTop = scroll;
    },
  };
}

export function createPapers({ calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, bits = () => 14 } = {}) {
  const written = new Map(); // 紙ごとに、いま書いてある物と並び順
  const moving = new Map(); // 動いている紙 → 片付け方
  let air = null; // 写しだけを入れる層。どの画面よりも手前
  const drop = (key) => { moving.get(key)?.(); moving.delete(key); };

  // 写しを置く。kind がなければ、動かない1枚
  function put(shot, kind = null, { delay = 0, fine = 1, fresh = false, onend } = {}) {
    if (!air) { air = make('flying'); air.ariaHidden = 'true'; document.body.append(air); }
    const { w, h, x, y } = shot;
    const box = make(`paper${fresh ? ' fresh' : ''}${kind ? '' : ' still'}`, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, rotate: shot.tilt, perspective: `${REACH}px`, perspectiveOrigin: `${innerWidth / 2 - x}px ${innerHeight / 2 - y}px` });
    if (shot.color) box.style.setProperty('--paper', shot.color);
    box.inert = true;
    air.append(box);
    if (!kind) { const bit = make('bit'); box.append(bit); shot.into(bit); return () => box.remove(); }

    const out = shot.zone > 0 ? innerWidth - x + w * 0.25 : x + w * 1.25;
    const { time, strips, cast } = flight(kind, { w, h, side: shot.zone, out, bits: Math.max(6, Math.round(bits() * fine)), view: { x: innerWidth / 2 - x, y: innerHeight / 2 - y, z: REACH } });
    const timing = { duration: time, delay, fill: 'both' };
    const at = (list) => list.map(css);
    let last;
    for (const layer of ['near', 'far']) {
      const e = make(`cast ${layer}`);
      box.append(e);
      e.animate({ transform: at(cast.at), opacity: cast[layer] }, timing);
    }
    for (const s of strips) {
      const transform = at(s.at);
      const front = make('bit', { clipPath: polygon(s.wide) });
      const back = make('bit back', { clipPath: polygon(s.shape) });
      const dim = make('bit dim', { clipPath: polygon(s.shape) });
      box.append(front, back, dim);
      shot.into(front);
      front.animate({ transform }, timing);
      if (s.back.some(Boolean)) back.animate({ transform, opacity: s.back }, timing); else back.remove();
      last = dim.animate({ transform, opacity: s.dark }, timing);
    }
    last.finished.then(() => onend?.(), () => {});
    return () => box.remove();
  }
  // 古い紙がどいて、下の新しい紙が出る
  function off(key, shot, kind, how) {
    drop(key);
    const mine = put(shot, kind, { ...how, onend: () => { if (moving.get(key) === mine) drop(key); } }); // もう次の動きに替わっていたら、手を出さない
    moving.set(key, mine);
  }
  // 新しい紙が来て、上に乗る。乗るまで本物は隠し、下には古い紙（under）を見せておく
  function on(e, kind, under, how) {
    drop(e);
    const below = under && put(under);
    const undo = [() => below?.()];
    const mine = () => { for (const f of undo.splice(0)) f(); };
    moving.set(e, mine);
    queueMicrotask(() => { // 新しい中身が書き終わってから写す
      if (!undo.length || !e.offsetParent) return;
      const cover = put(snapshot(e), kind, { ...how, fresh: true, onend: () => { if (moving.get(e) === mine) drop(e); } });
      const veil = e.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 5000 });
      undo.push(cover, () => veil.cancel());
    });
  }
  const GO = { turn: 'turn', lift: 'peel', slip: 'pull' };
  const COME = { turn: 'unturn', lift: 'stick', slip: 'push' };

  return {
    clear() { for (const key of [...moving.keys()]) drop(key); },
    // 紙 e を書き直す前に呼ぶ。kind: turn 冊子のページ / lift 付箋 / slip 札
    // key: これから書く物（同じ物なら動かさない） / order: 並び順。次へ進むと古い紙が取れ、前へ戻ると前の紙が戻ってくる
    // way: 向きの指定（端から反対の端へ回るとき） / delay: 何枚かを続けて動かすときの、ずらし（ミリ秒）
    swap(e, kind, key, order, { way = 0, delay = 0 } = {}) {
      const was = written.get(e);
      written.set(e, { key, order });
      if (!was || was.key === key || !e.offsetParent || calm()) return;
      if ((way || Math.sign(order - was.order) || 1) > 0) off(e, snapshot(e), GO[kind], { delay });
      else on(e, COME[kind], snapshot(e), { delay });
    },
    // 画面の切り替え。leave で前の画面の紙を覚え、画面を替えてから、その結果を enter に渡す
    // 前の紙は取れていき、下から次の紙が出る。前に紙がなかった側には、次の紙が差し入れられる
    leave: (list) => (calm() ? [] : list.filter((e) => e.offsetParent).map(snapshot)),
    enter(shots, list) {
      if (calm()) return;
      shots.forEach((shot, i) => off(`old${i}`, shot, 'pull', { fine: 0.6 }));
      const covered = new Set(shots.map((s) => s.zone));
      list.filter((e) => e.offsetParent).forEach((e, i) => {
        const r = e.getBoundingClientRect();
        if (!covered.has(r.left + r.width / 2 < innerWidth / 2 ? -1 : 1)) on(e, 'push', null, { fine: 0.6, delay: i * 30 });
      });
    },
  };
}
