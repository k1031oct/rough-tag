// 画面の切り替え（view/scenes.js）と、キャラの入れ替わり（view/relay.js）
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACE, createRelay } from '../src/view/relay.js';
import { TIMES, createScenes, curl, dropped, rip, torn, transitionOf } from '../src/view/scenes.js';

const EDGE = { left: -240, right: 240 };
const F = 1 / 60;
const run = (relay, seconds, each = () => {}) => {
  let list = relay.step(0, EDGE);
  for (let t = 0; t < seconds - 1e-9; t += F) { list = relay.step(F, EDGE); each(list, t); }
  return list;
};
const start = (id = 'a') => { const r = createRelay(); r.stand(id); r.step(0, EDGE); return r; };

test('入れ替わり：次へなら全員が左へ、前へなら右へ走り、0.6秒以内に入れ替わる', () => {
  for (const way of [1, -1]) {
    const r = start();
    r.call('b', way);
    const first = r.step(0, EDGE);
    assert.equal(first.find((o) => o.id === 'b').x, way * 240, '画面の外から');
    const old = { a: 0, b: way * 240 };
    let seenOut = false;
    const end = run(r, 0.6, (list) => {
      for (const o of list) {
        assert.ok((o.x - old[o.id]) * -way >= -1e-9, `${o.id} が戻った`);
        assert.ok(Math.abs(o.x - old[o.id]) <= 240 * PACE.speed * F + 1e-6, '瞬間移動しない');
        if (o.run > 0.5) assert.equal(Math.sign(o.face.x), -way, '走る向きを見る');
        old[o.id] = o.x;
      }
      seenOut ||= !list.some((o) => o.id === 'a');
    });
    assert.ok(seenOut && Math.abs(old.a) > 200);
    assert.deepEqual(end.map((o) => [o.id, o.x, o.home]), [['b', 0, true]]);
  }
});

test('入れ替わり：画面の幅やコマの長さが違っても、かかる時間はほぼ同じ', () => {
  const time = (far, dt) => {
    const r = createRelay();
    r.stand('a');
    r.step(0, { left: -far, right: far });
    r.call('b', 1);
    for (let t = 0; t < 3; t += dt) { const l = r.step(dt, { left: -far, right: far }); if (l.length === 1 && l[0].home) return t; }
    return Infinity;
  };
  for (const [far, dt] of [[150, F], [240, F], [400, F], [240, 0.1], [240, 1 / 144]]) assert.ok(Math.abs(time(far, dt) - 0.48) < 0.13, `${far} ${dt} ${time(far, dt)}`);
});

test('入れ替わり：どう連打しても、最後に選んだ1体だけが立ち位置に残る', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  let seed = 7;
  const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  for (let k = 0; k < 200; k++) {
    const r = start();
    let now = 'a';
    const at = {};
    for (let i = 0; i < 12; i++) {
      const id = ids[rnd(6)];
      if (id !== now) r.call(id, rnd(2) ? 1 : -1);
      now = id;
      const before = Object.fromEntries(r.step(0, EDGE).map((o) => [o.id, o.x]));
      for (const [who, x] of Object.entries(at)) if (who in before) assert.ok(before[who] === x || Math.abs(before[who]) === 240, '切り替えた瞬間に、画面の中で飛ばない');
      const list = run(r, rnd(20) * F);
      assert.equal(new Set(list.map((o) => o.id)).size, list.length);
      assert.ok(list.some((o) => o.id === now && !o.leaving));
      for (const w of Object.keys(at)) delete at[w];
      for (const o of list) { assert.ok(Number.isFinite(o.x)); at[o.id] = o.x; }
    }
    assert.deepEqual(run(r, 1.4).map((o) => [o.id, o.x, o.home]), [[now, 0, true]]);
  }
});

test('画面の切り替え：流れの向きに合わせてめくり、プレイの前後と一時停止は別の動きになる', () => {
  const spine = (a, b, way) => transitionOf(a, b, way).spine;
  for (const [a, b] of [['title', 'mode'], ['mode', 'stage'], ['stage', 'char'], ['char', 'ready'], ['title', 'shop'], ['shop', 'season'], ['season', 'custom']]) {
    assert.equal(spine(a, b), 'left', `${a}→${b}`);
    assert.equal(spine(b, a), 'right', `${b}→${a}`);
  }
  assert.deepEqual([spine('custom', 'shop', 1), spine('shop', 'custom', -1)], ['left', 'right'], '端から反対の端へ回るとき');
  assert.equal(spine('final', 'ready'), 'left', 'もう一度');
  assert.deepEqual([spine('title', 'settings'), spine('settings', 'title')], ['top', 'bottom']);
  assert.deepEqual([['ready', 'play'], ['play', 'ready'], ['pause', 'mode'], ['pause', 'play']].map(([a, b]) => transitionOf(a, b).kind), ['tear', 'photo', 'photo', 'raise']);
  assert.equal(transitionOf('play', 'pause'), null);
  assert.equal(transitionOf('title', 'title'), null);
  for (const [k, t] of Object.entries(TIMES)) assert.ok(t > 0 && t <= 0.55, k);
});

const area = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * y; }, 0)) / 2;
test('めくれる紙：始めは全面が残り、折り目は綴じた側へ進むだけで、終わりには何も残らない', () => {
  for (const [w, h] of [[1280, 720], [568, 320], [2560, 1080]]) {
    for (const spine of ['left', 'right', 'top', 'bottom']) {
      let last = Infinity;
      for (let i = 0; i <= 50; i++) {
        const { keep, flap, n } = curl(i / 50, w, h, spine);
        const left = area(keep);
        assert.ok(Math.abs(left + area(flap) - w * h) < 1, '紙の広さは変わらない');
        assert.ok(left <= last + 1e-6);
        assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-9);
        for (const p of [...keep, ...flap]) assert.ok(p.every(Number.isFinite));
        last = left;
      }
      assert.ok(Math.abs(area(curl(0, w, h, spine).keep) - w * h) < 1 && last < 1);
      // 裏返った紙は、綴じた側の画面の外へ出きる
      const at = { left: (p) => p[0] <= 1, right: (p) => p[0] >= w - 1, top: (p) => p[1] <= 1, bottom: (p) => p[1] >= h - 1 }[spine];
      assert.ok(curl(1, w, h, spine).flap.every(at), spine);
    }
  }
});

test('破れ目と写真：始まりは元の位置で、破れ目は画面の中ほどを上から下まで通る', () => {
  assert.doesNotMatch(torn(0, 1) + torn(0, -1), /[1-9]/);
  assert.equal(dropped(0).replace(/-0\.00/g, '0.00'), 'translate(0.00%, 0.00%) rotate(0.00deg) rotateX(0.00deg) rotateY(0.00deg) scale(1.000)');
  const line = rip(1000, 500);
  assert.deepEqual([line[0][1], line.at(-1)[1]], [0, 500]);
  for (const [x] of line) assert.ok(x > 450 && x < 550);
  assert.ok(Number(dropped(1).match(/, ([\d.]+)%/)[1]) > 100, '下へ出きる');
});

// 画面の代わり：足した物と消した物だけを数える、最小の部品
function fakeDom() {
  const body = [];
  const make = () => {
    const e = { style: { setProperty() {} }, classList: { toggle() {}, contains: () => false }, kids: [], append(...k) { e.kids.push(...k); }, get firstChild() { return e.kids[0]; }, querySelectorAll: () => [], remove() { body.splice(body.indexOf(e), 1); }, before(o) { body.splice(body.indexOf(e), 0, o); } };
    e.cloneNode = make;
    return e;
  };
  Object.assign(globalThis, { document: { createElement: make, body: { append: (e) => body.push(e), classList: { contains: () => false } } }, getComputedStyle: () => ({ getPropertyValue: () => '' }), innerWidth: 1280, innerHeight: 720 });
  return { body, make };
}

test('画面の切り替え：連打しても重なるのは3枚まで。新しい写しは下に入り、時間が来たら全部消える', () => {
  const old = Object.fromEntries(['document', 'getComputedStyle', 'innerWidth', 'innerHeight'].map((k) => [k, globalThis[k]]));
  try {
    const { body, make } = fakeDom();
    let shots = 0;
    const scenes = createScenes(() => { shots++; return make(); }, () => false);
    const pages = ['title', 'mode', 'stage', 'char', 'ready', 'play'];
    let first;
    for (let i = 1; i < pages.length; i++) {
      scenes.change(pages[i - 1], pages[i], make());
      if (i === 1) [first] = body;
      if (i === 2) assert.equal(body.at(-1), first, '先に動き始めた紙が上');
      assert.ok(body.length <= 3 && scenes.busy === body.length);
      assert.ok(body.every((e) => e.inert), '写しは押せない');
      scenes.update(F);
    }
    assert.equal(shots, 5);
    for (let i = 0; i < 40; i++) scenes.update(F);
    assert.deepEqual([body.length, scenes.busy], [0, 0]);
    const still = createScenes(() => assert.fail('写さない'), () => true);
    still.change('title', 'mode', make());
    assert.deepEqual([body.length, still.busy], [0, 0], '「視差効果を減らす」設定');
  } finally {
    for (const [k, v] of Object.entries(old)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v;
  }
});
