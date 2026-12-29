// メニュー画面の舞台転換。前の画面の部品を画面に残したまま、小さな動物たちに担がせて袖へ運び、次の画面の部品を運び込ませる。
// 次の画面は最初から本物なので、運んでいる途中でも選べて、押せる（操作は待たされない）
import { CREW, IN, LEAVE, OUT, PIECES, arriving, bearer, carry, castCrew, heading, isShift, leaving, turnBack, turnIn } from './stagehands.js';

const FIRST = 1 / 30; // 切り替えた直後のコマは、準備で長くなる。その分だけ動きが飛ばないようにする上限
const HURRY = 2.2; // 運んでいる途中に次の操作をしたら、急いで据える
const CATCH_UP = 16; // 途中で引き返したときの、姿勢のずれが消える速さ

// 大道具1つを動かす。もとの傾き（rotate）に関係なく、画面の上下左右へ動かし、下の縁を支点に傾ける
function move({ el, turned, h }, x, y, tilt) {
  const a = (tilt * Math.PI) / 180;
  const [px, py] = [(h / 2) * Math.sin(a), (h / 2) * (1 - Math.cos(a))];
  el.style.transform = `rotate(${-turned}deg) translate(${(x + px).toFixed(2)}px, ${(y + py).toFixed(2)}px) rotate(${(turned + tilt).toFixed(3)}deg)`;
}

// section: 画面の名前から、その要素を返す / room: 画面の大きさと、床の高さ { w, h, floor }
export function createShift({ section, room, calm }) {
  const slots = {}; // 持ち場ごとに { old, now }。old: 運び去る組 / now: 運び込む組
  let crew = null; // 持ち場ごとの運び手
  let turn = 0;
  let clock = 0;
  let fresh = 0;
  let rate = 1;
  let passed = 0; // このコマで進めた時間
  const busy = () => crew !== null;
  const mine = (set) => set.items.map((o) => o.el);

  // いまの場所と大きさを測る。動かしている最中の物は、いったん戻して測る
  function gather(name, slot, dir) {
    const list = (PIECES[name][slot] ?? []).map((s) => section(name).querySelector(s)).filter(Boolean);
    if (!list.length) return null;
    const { w, h, floor } = room();
    const items = list.map((el) => {
      const { transform, transition } = el.style;
      Object.assign(el.style, { transition: 'none', transform: 'none' });
      const r = el.getBoundingClientRect();
      const turned = parseFloat(getComputedStyle(el).rotate) || 0;
      Object.assign(el.style, { transform, transition });
      return { el, r, turned, h: el.offsetHeight };
    });
    const box = { left: Math.min(...items.map(({ r }) => r.left)), right: Math.max(...items.map(({ r }) => r.right)), bottom: Math.max(...items.map(({ r }) => r.bottom)) };
    const side = slot === 'L' ? -1 : slot === 'R' || list.length > 1 ? 1 : -dir;
    const size = hand(h);
    return { name, items, side, box, size, floor, wide: Math.min(box.right, w) - Math.max(box.left, 0), mid: (Math.min(box.right, w) + Math.max(box.left, 0)) / 2, far: (side < 0 ? box.right : w - box.left) + size * 0.8, t: 0, rest: { x: 0, y: 0, tilt: 0 }, at: { x: 0, y: 0, tilt: 0 } };
  }
  function release(set, hidden = false) {
    for (const { el } of set?.items ?? []) Object.assign(el.style, { transform: '', transformOrigin: '', transition: '', willChange: '', visibility: hidden ? 'hidden' : '' });
  }
  const stow = (set) => release(set, true); // 袖にしまう。画面ごと片付ける（retire）まで、定位置には見せない
  const unpack = (name) => { for (const s of Object.values(PIECES[name]).flat()) { const e = section(name).querySelector(s); if (e) e.style.visibility = ''; } };
  const retire = (name) => { const s = section(name); s.classList.remove('leaving'); s.inert = false; unpack(name); };

  function clear() {
    for (const [slot, { old, now }] of Object.entries(slots)) {
      release(old);
      release(now);
      delete slots[slot];
    }
    for (const name of Object.keys(PIECES)) if (section(name).classList.contains('leaving')) retire(name);
    for (const name of Object.keys(PIECES)) section(name).classList.remove('shifting');
    crew = null;
    rate = 1;
  }

  // 画面の状態を替えた直後に呼ぶ。hero: 舞台に残るキャラ / way: 向きの指定（端から反対の端へ回るとき）。動かすなら、背景を運ぶ向きを返す
  function go(from, to, hero, way = 0) {
    if (!isShift(from, to) || calm()) { clear(); return 0; }
    const dir = way || heading(from, to);
    const chased = busy();
    if (!chased) {
      crew = castCrew(hero, turn++);
      clock = 0;
    }
    rate = chased ? 1.4 : 1;
    fresh = 3;
    const [a, b] = [section(from), section(to)];
    a.classList.add('leaving', 'shifting');
    a.inert = true;
    b.classList.add('shifting');
    b.classList.remove('leaving');
    b.inert = false;
    unpack(to);
    for (const slot of Object.keys(CREW)) {
      if (slot === 'F') continue;
      const was = slots[slot] ?? {};
      let { old = null, now = null } = was;
      let next = gather(to, slot, dir);
      if (next && old?.name === to) { // 運び去る途中の画面へ戻る：その場で向きを変える
        next.t = turnIn(leaving(old.t).k);
        next.from = old.at;
        next.side = old.side;
        next.far = old.far;
        stow(now);
        old = null;
        now = next;
        next = null;
      } else {
        if (!now && !chased) now = gather(from, slot, dir);
        if (now && now.name === from && !(chased && now.t <= 0)) { // 運び込む途中か、据わっている物を運び去る。前に運び去っていた物は、もう袖の近くなので片付ける
          stow(old);
          const k = chased ? arriving(now.t).k : 0;
          old = { ...now, t: turnBack(k), from: now.at };
        } else stow(now); // まだ袖にいた物は、出さずに替える
        now = next;
        if (now) now.t = old ? old.t - OUT : -OUT * 0.55;
      }
      if (old || now) slots[slot] = { old, now };
      else delete slots[slot];
      for (const set of [old, now]) if (set?.from) {
        const p = place(set, set === old, slot);
        set.rest = { x: set.from.x - p.x, y: set.from.y - p.y, tilt: set.from.tilt - p.tilt };
        set.from = null;
      }
    }
    tidy(to);
    paint(0);
    return dir;
  }
  // 運び去る物が残っていない画面は、もう映さない
  function tidy(to) {
    const alive = new Set(Object.values(slots).map((s) => s.old?.name));
    for (const name of Object.keys(PIECES)) if (name !== to && section(name).classList.contains('leaving') && !alive.has(name)) { retire(name); section(name).classList.remove('shifting'); }
  }

  const alone = (slot) => CREW[slot] === 1;
  function place(set, out, slot) {
    const p = out ? leaving(set.t) : arriving(Math.max(0, set.t));
    return { p, ...carry(p, { side: set.side, far: set.far, down: set.floor - set.size * 0.82 - set.box.bottom, size: set.size, wide: set.wide, clock, alone: alone(slot) }) };
  }
  // 部品を動かし、運び手の姿を集める
  function paint(dt) {
    const hands = [];
    for (const [slot, { old, now }] of Object.entries(slots)) {
      for (const [set, out] of [[old, true], [now, false]]) {
        if (!set) continue;
        const { p, ...to } = place(set, out, slot);
        const fade = Math.exp(-CATCH_UP * dt);
        for (const k of ['x', 'y', 'tilt']) { set.rest[k] *= fade; to[k] += set.rest[k]; }
        set.at = to;
        for (const o of set.items) {
          Object.assign(o.el.style, { transition: 'none', willChange: 'transform', transformOrigin: '50% 50%' });
          move(o, to.x, to.y, to.tilt);
        }
        if (out ? !old : old || set.t <= 0) continue; // 運び込む組が出てくるのは、前の物を片付けてから
        crew[slot].forEach((id, i) => {
          const b = bearer(p, i, CREW[slot], { phase: out ? 'out' : 'in', side: set.side, wide: set.wide, size: set.size, clock, far: set.far, t: set.t });
          hands.push({ id, ...b, x: set.mid + b.x + set.rest.x, z: b.z, size: set.size });
        });
      }
    }
    return hands;
  }

  // 毎コマ呼ぶ。返すのは、このコマの運び手の姿
  function update(real) {
    passed = 0;
    if (!busy()) return [];
    const dt = Math.min(real, fresh > 0 ? FIRST : 0.1) * rate;
    fresh--;
    clock += dt;
    passed = dt;
    for (const [slot, s] of Object.entries(slots)) {
      if (s.old && (s.old.t += dt) >= OUT) {
        stow(s.old);
        s.old = null;
      }
      if (s.now && (s.now.t += dt) >= Math.max(IN, LEAVE)) { release(s.now); s.now = null; }
      if (!s.old && !s.now) delete slots[slot];
    }
    const hands = paint(dt);
    tidy(null);
    if (!Object.keys(slots).length) clear();
    return hands;
  }

  return {
    go, clear, update,
    get busy() { return busy(); },
    get pusher() { return crew?.F ?? []; },
    get passed() { return passed; },
    hurry() { if (busy()) rate = HURRY; },
    // 据わったときの位置で測る。矢印キーの行き先は、運んでいる途中でも変わらない
    still(measure) {
      const moved = Object.values(slots).flatMap((s) => (s.now ? mine(s.now) : [])).map((el) => [el, el.style.transform]);
      for (const [el] of moved) el.style.transform = '';
      try { return measure(); } finally { for (const [el, transform] of moved) el.style.transform = transform; }
    },
  };
}
// 運び手の背丈（画面の縦の大きさから決める）
export const hand = (h) => Math.min(150, Math.max(58, h * 0.155));
