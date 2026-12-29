// 背景の書き割り。場所の景色を1枚の絵に写して大きな板に貼り、前の場所の板を押し出しながら、次の場所の板を運び込む。
// 板は3Dの画面の後ろに置く。手前には、舞台に残るキャラと運び手だけを3Dで描く
import { FLAT, pushed } from './stagehands.js';

const EDGE = 26; // 板と板の間に見える、木の枠の幅

export function createFlats(host, before) {
  const box = document.createElement('div');
  box.id = 'flats';
  host.insertBefore(box, before);
  let list = []; // { slot, key, el }。横に並べた板。slot の順に並ぶ
  const spare = []; // 片付けた板。絵の入れ物を使い回す
  let [from, to, at, t, dir] = [0, 0, 0, FLAT, 1];
  const drop = (f) => { f.el.remove(); spare.push(f.el); };
  function add(slot, key, picture) {
    const el = spare.pop() ?? Object.assign(document.createElement('div'), { className: 'flat' });
    if (!el.firstChild) el.append(document.createElement('canvas'));
    const c = el.firstChild;
    if (c.width !== picture.width || c.height !== picture.height) [c.width, c.height] = [picture.width, picture.height];
    c.getContext('2d').drawImage(picture, 0, 0);
    box.append(el);
    const f = { slot, key, el };
    list.push(f);
    return f;
  }
  const show = (p = pushed(t)) => {
    const w = box.clientWidth + EDGE;
    for (const f of list) f.el.style.transform = `translate(${((f.slot - at) * w).toFixed(2)}px, ${(-p.bob * 5).toFixed(2)}px) rotate(${(p.tilt * 0.35 * dir).toFixed(3)}deg)`;
  };
  function clear() {
    for (const f of list) drop(f);
    list = [];
    [from, to, at, t] = [0, 0, 0, FLAT];
  }
  return {
    clear, show,
    get moving() { return list.length > 0; },
    get k() { return t >= FLAT ? 1 : pushed(t).k; },
    get dir() { return dir; },
    // いま並んでいるなら、前の場所の絵は撮らなくてよい
    first(key, picture) { add(0, key, picture); },
    // 次の場所の板を、進む向きの側に足して、そこまで押し始める。まだ並んでいる場所へ戻るなら、その板へ引き返す
    push(key, way, picture) {
      const back = list.find((f) => f.key === key);
      const slots = list.map((f) => f.slot);
      const slot = back ? back.slot : way > 0 ? Math.max(...slots) + 1 : Math.min(...slots) - 1;
      if (back) { drop(back); list = list.filter((f) => f !== back); }
      add(slot, key, picture);
      [from, to, t] = [at, slot, 0];
      dir = Math.sign(to - from) || way;
      show();
    },
    // 板の継ぎ目の横位置（押す係の立つ所）。画面に継ぎ目がなければ null
    get seam() {
      const edge = dir > 0 ? Math.floor(at) + 1 : Math.ceil(at);
      const x = (edge - at) * (box.clientWidth + EDGE) - EDGE / 2;
      return x > -EDGE && x < box.clientWidth + EDGE ? x : null;
    },
    update(dt) {
      if (!list.length) return false;
      t += dt;
      const p = pushed(t);
      at = from + (to - from) * p.k;
      if (t >= FLAT) { clear(); return false; }
      show(p);
      return true;
    },
  };
}
