import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { FLIP, PAD, PAD_KEY, PLAY, beside, createPad } from '../src/view/gamepad.js';

// 標準配置のコントローラーのふりをする
function fake({ index = 0, mapping = 'standard' } = {}) {
  const g = { index, id: `fake${index}`, connected: true, mapping, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  g.set = (i, on, value = on ? 1 : 0) => { g.buttons[i] = { pressed: on, value }; };
  return g;
}
const DT = 1 / 60;

test('コントローラー：押した瞬間だけ1度伝わり、つながった時に押されていた分は数えない', () => {
  const g = fake();
  g.set(PAD.A, true);
  const pad = createPad(() => [null, g, null, null]);
  assert.equal(pad.poll(DT).hits.size, 0);
  g.set(PAD.A, false);
  pad.poll(DT);
  g.set(PAD.A, true);
  assert.deepEqual([...pad.poll(DT).hits], [PAD.A]);
  assert.equal(pad.poll(DT).hits.size, 0);
  g.set(PAD.RT, false, 0.6); // 引き金は、深さでも判定する
  assert.deepEqual([...pad.poll(DT).hits], [PAD.RT]);
});

test('コントローラー：接続・切断・未対応・禁止・壊れた値で、エラーにならず入力も残らない', () => {
  let list = [];
  const pad = createPad(() => list);
  const idle = (p) => assert.deepEqual([p.hits.size, p.move, p.turn, p.dash, p.dir], [0, { x: 0, y: 0 }, { x: 0, y: 0 }, false, null]);
  idle(pad.poll(DT));
  const g = fake();
  list = [g];
  assert.equal(pad.poll(DT).lost, false);
  g.axes[0] = 1;
  g.set(PAD.LT, true);
  const p = pad.poll(DT);
  assert.ok(p.dash && p.move.x === 1);
  list = [null];
  const gone = pad.poll(DT);
  idle(gone);
  assert.equal(gone.lost, true);
  assert.equal(pad.poll(DT).lost, false);
  list = [{ index: 0, id: 'x', mapping: 'standard', connected: true }, { ...fake({ index: 1 }), axes: [NaN, undefined], buttons: [null, undefined] }];
  idle(pad.poll(DT));
  const odd = fake({ mapping: '' }); // 標準配置でない物は、ボタンの意味が分からないので使わない
  odd.axes[0] = 1;
  list = [odd];
  idle(pad.poll(DT));
  idle(createPad().poll(DT)); // Gamepad API がない環境
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads() { throw new Error('SecurityError'); } } });
  try {
    idle(createPad().poll(DT));
  } finally {
    if (was) Object.defineProperty(globalThis, 'navigator', was); else delete globalThis.navigator;
  }
});

test('コントローラー：スティックは遊びを無視し、いっぱいに倒すとキーボードと同じ速さ。十字キーでも動ける', () => {
  const g = fake();
  const pad = createPad(() => [g]);
  g.axes = [0.2, 0.1, 0.2, 0];
  let p = pad.poll(DT);
  assert.deepEqual([p.move, p.turn, p.used], [{ x: 0, y: 0 }, { x: 0, y: 0 }, false]);
  g.axes = [0.65, -0.65, -1, 0]; // 斜めの端（長さ0.92）
  p = pad.poll(DT);
  assert.ok(Math.abs(Math.hypot(p.move.x, p.move.y) - 1) < 1e-9 && p.move.x > 0 && p.move.y < 0 && p.turn.x === -1);
  g.axes = [0.5, 0, 0, 0];
  assert.equal(pad.poll(DT).move.x, 0.5);
  g.axes = [0, 0, 0, 0];
  g.set(PAD.LEFT, true);
  assert.equal(pad.poll(DT).move.x, -1);
});

test('コントローラー：メニューの向きは1回、倒し続けると間を置いてくり返す。画面が変わったら離すまで待つ', () => {
  const g = fake();
  const pad = createPad(() => [g]);
  pad.poll(DT);
  g.axes[1] = 1;
  const count = (n) => { let k = 0; for (let i = 0; i < n; i++) if (pad.poll(DT).dir) k++; return k; };
  assert.deepEqual(pad.poll(DT).dir, [0, 1]);
  assert.equal(count(20), 0);
  assert.equal(count(45), 5); // 0.4秒後から、0.14秒ごと（コマの切れ目で前後する）
  pad.settle();
  assert.equal(count(60), 0);
  g.axes[1] = 0;
  pad.poll(DT);
  g.axes[1] = -1;
  assert.deepEqual(pad.poll(DT).dir, [0, -1]);
});

test('コントローラー：ほかのウィンドウを使っている間は何も伝えず、戻った瞬間にも暴発しない', () => {
  const g = fake();
  const pad = createPad(() => [g]);
  pad.poll(DT);
  g.set(PAD.A, true);
  g.axes[1] = 1;
  const p = pad.poll(DT, false);
  assert.ok(p.hits.size === 0 && p.dir === null && p.move.y === 0 && !p.used);
  const q = pad.poll(DT, true);
  assert.ok(q.hits.size === 0 && q.dir === null);
});

test('コントローラー：すべての操作に、重ならないボタンがある。画面の札と実際の割り当ても一致する', () => {
  const acts = Object.values(PLAY).flat();
  assert.deepEqual([...acts].sort(), ['dash', 'emote', 'foul0', 'foul1', 'foul2', 'jump', 'seize', 'skip', 'special', 'taunt']);
  assert.ok(!(PAD.MENU in PLAY)); // 一時停止
  for (const [act, name] of Object.entries(PAD_KEY)) assert.ok(PLAY[PAD[name]].includes(act === 'lob' ? 'foul0' : act), act);
  const table = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8').match(/<div id="guidePad"[\s\S]*?<\/table>/)[0];
  const row = (key) => [...table.match(new RegExp(`<tr><th data-t="${key}"></th><td>(.*?)</td>`))[1].matchAll(/<kbd>(.*?)<\/kbd>/g)].map((m) => PLAY[PAD[m[1].toUpperCase()]]?.[0]);
  assert.deepEqual(['punchKey', 'slideKey', 'dash', 'jump', 'sandSpecial', 'seizeKey', 'tauntKey'].map(row),
    [['foul0'], ['foul1'], ['dash'], ['jump'], ['foul2', 'special'], ['seize'], ['taunt', 'emote']]);
});

test('コントローラー：メニューでは LB・RB で画面、LT・RT で分類が切り替わり、遊ぶ間の割り当ては変わらない', () => {
  const four = [PAD.LB, PAD.RB, PAD.LT, PAD.RT];
  assert.deepEqual(four.map((i) => FLIP[i]), [['page', -1], ['page', 1], ['part', -1], ['part', 1]]);
  assert.equal(Object.keys(FLIP).length, 4); // 決定・もどると重ならない
  assert.deepEqual(four.map((i) => PLAY[i]), [['taunt'], ['special'], ['dash'], ['seize']]);
  const table = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8').match(/<div id="guidePad"[\s\S]*?<\/table>/)[0];
  for (const [key, what, sony] of [['padPage', 'page', ['L1', 'R1']], ['padPart', 'part', ['L2', 'R2']]]) {
    const row = table.match(new RegExp(`data-t="${key}"></th>(.*?)</tr>`))[1];
    const keys = [...row.matchAll(/<kbd>(.*?)<\/kbd>/g)].map((m) => m[1]);
    assert.deepEqual(keys.slice(0, 2).map((k) => FLIP[PAD[k]]), [[what, -1], [what, 1]]);
    assert.deepEqual(keys.slice(2), sony);
  }
});

test('コントローラー：切り替えは隣へ1つずつで、端まで行くと反対の端へ回る', () => {
  const list = ['a', 'b', 'c'];
  assert.deepEqual(list.map((x) => beside(list, x, 1)), ['b', 'c', 'a']);
  assert.deepEqual(list.map((x) => beside(list, x, -1)), ['c', 'a', 'b']);
  assert.deepEqual([beside(list, undefined, 1), beside(list, undefined, -1)], ['a', 'c']);
});

test('コントローラー：案内の文言が日英ともそろっている', async () => {
  const old = globalThis.location;
  try {
    for (const lang of ['ja', 'en']) {
      globalThis.location = { search: `?lang=${lang}` };
      const { T } = await import(`../src/view/strings.js?pad-${lang}`);
      for (const k of ['gamepad', 'padMove', 'padLook', 'padMenu', 'padPage', 'padPart']) assert.ok(T[k], `${lang}: ${k}`);
      for (const k of ['struggleHow', 'mashHow', 'lookHint', 'sideHow']) for (const d of ['keys', 'pad']) assert.ok(T[k][d], `${lang}: ${k}.${d}`);
    }
  } finally {
    globalThis.location = old;
  }
});

test('入力：コントローラーはキーボードと併用でき、画面が変わると残らない', async () => {
  const listeners = {};
  const node = () => ({ style: {}, addEventListener() {}, querySelector: node, querySelectorAll: () => [], requestPointerLock() {} });
  const stubs = { addEventListener: (t, f) => { listeners[t] = f; }, document: { addEventListener() {}, pointerLockElement: null }, matchMedia: () => ({ matches: false }) };
  const old = Object.fromEntries(Object.keys(stubs).map((k) => [k, globalThis[k]]));
  Object.assign(globalThis, stubs);
  try {
    const { createInput } = await import('../src/view/input.js');
    const input = createInput(node(), node());
    const still = { move: { x: 0, y: 0 }, turn: { x: 0, y: 0 }, dash: false };
    const run = { move: { x: 1, y: 0 }, turn: { x: 1, y: 0 }, dash: true };
    input.pad(run, ['dash', 'jump']); // 遊んでいない間は届かない
    input.enable(true);
    assert.deepEqual(input.read(), { x: 0, y: 0, act: null, dash: false, jump: false, emote: false, skip: false, press: false });
    input.pad(run, []); // 前の画面から押したままのダッシュは効かない
    assert.equal(input.read().dash, false);
    input.pad(run, ['dash', 'foul0']);
    assert.deepEqual(input.read(), { x: 1, y: 0, act: 'foul0', dash: true, jump: false, emote: false, skip: false, press: true });
    input.pad(run, []);
    assert.deepEqual([input.read().act, input.read().dash], [null, true]);
    assert.ok(Math.abs(input.look(0.5).side - 1.2) < 1e-9);
    const key = (code) => ({ code, preventDefault() {} });
    listeners.keydown(key('KeyA')); // キーを押している間は、キーが優先
    listeners.keydown(key('ShiftLeft'));
    assert.equal(input.read().x, -1);
    input.pad(still, []);
    assert.equal(input.read().dash, true); // コントローラーを離しても、キーのダッシュは続く
    listeners.keyup(key('ShiftLeft'));
    listeners.keyup(key('KeyA'));
    assert.deepEqual([input.read().x, input.read().dash], [0, false]);
    input.pad(run, ['dash']);
    input.enable(false);
    input.enable(true);
    assert.deepEqual([input.read().x, input.read().dash, input.look(1)], [0, false, { side: 0, up: 0 }]);
  } finally {
    Object.assign(globalThis, old);
  }
});
