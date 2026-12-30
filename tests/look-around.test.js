// カメラの上下：入力（マウス・右スティック・タッチ）から、実際に映す角度まで
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCamera } from '../src/view/camera.js';
import { createPad } from '../src/view/gamepad.js';
import { STAGES } from '../src/logic/stages.js';

const DT = 1 / 60;
const elevation = (eye) => Math.asin(-eye.camera.matrixWorld.elements[9]); // 映している向きの仰角（上が正）
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

// ブラウザの部品のふりをして、入力だけを動かす
async function withInput(run) {
  const on = {};
  const listen = (t, f) => { (on[t] ??= []).push(f); };
  const node = () => ({ style: {}, addEventListener() {}, querySelector: node, querySelectorAll: () => [] });
  const view = { onView: {}, addEventListener(t, f) { (this.onView[t] ??= []).push(f); }, setPointerCapture() {}, requestPointerLock() {} };
  const stubs = { addEventListener: listen, document: { addEventListener() {}, pointerLockElement: null }, matchMedia: () => ({ matches: false }), innerWidth: 1000 };
  const old = Object.fromEntries(Object.keys(stubs).map((k) => [k, globalThis[k]]));
  Object.assign(globalThis, stubs);
  try {
    const { createInput } = await import('../src/view/input.js');
    const input = createInput(node(), view);
    await run(input, (t, e) => { for (const f of on[t]) f(e); }, (t, e) => { for (const f of view.onView[t]) f({ pointerId: 1, pointerType: 'touch', ...e }); });
  } finally {
    Object.assign(globalThis, old);
  }
}

test('見回す：マウス・右スティック・タッチのどれも、上へ動かすと上、下へ動かすと下を向く', () => withInput((input, fire, touch) => {
  const g = { index: 0, id: 'p', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [] };
  const pad = createPad(() => [g]);
  const stick = (y) => { g.axes = [0, 0, 0, y]; input.pad(pad.poll(DT), []); const r = input.look(DT); g.axes[3] = 0; input.pad(pad.poll(DT), []); return r; };
  const swipe = (dy) => { touch('pointerdown', { clientX: 500, clientY: 300 }); touch('pointermove', { clientX: 500, clientY: 300 + dy }); touch('pointerup', {}); return input.look(DT); };
  const mouse = (movementY) => { fire('mousemove', { movementX: 0, movementY }); return input.look(DT); };
  mouse(-50);
  near(input.look(DT).up, 0);
  input.enable(true);
  for (const [name, move] of Object.entries({ mouse: (d) => mouse(d * 40), stick, touch: (d) => swipe(d * 40) })) {
    const [up, down] = [move(-1), move(1)];
    assert.ok(up.up > 0.01 && down.up < -0.01, name);
    near(up.up, -down.up);
    near(up.side, 0);
  }
  stick(0);
  near(input.look(DT).up, 0); // 渡した分は残らない
  mouse(-50);
  input.enable(false);
  input.enable(true);
  near(input.look(DT).up, 0); // 一時停止をはさんでも残らない
}));

test('カメラの感度：5段階で、3がふつう。左右と上下、マウスとスティックに同じ倍率で効く', () => withInput(async (input, fire) => {
  const { SENSE } = await import('../src/view/input.js');
  assert.equal(SENSE.length, 5);
  assert.equal(SENSE[2], 1);
  assert.ok(SENSE.every((v, i) => v > (SENSE[i - 1] ?? 0)));
  input.enable(true);
  const mouse = (sense) => { fire('mousemove', { movementX: 30, movementY: -20 }); return input.look(DT, sense); };
  const stick = (sense) => { input.pad({ move: { x: 0, y: 0 }, turn: { x: 1, y: -1 }, dash: false }, []); const r = input.look(DT, sense); input.pad({ move: { x: 0, y: 0 }, turn: { x: 0, y: 0 }, dash: false }, []); return r; };
  for (const move of [mouse, stick]) {
    const base = move();
    assert.ok(base.side > 0 && base.up > 0);
    for (const k of SENSE) { const r = move(k); near(r.side, base.side * k); near(r.up, base.up * k); }
  }
}));

test('カメラの感度：前の保存や壊れた値では「ふつう」になり、選んだ段階は残る', async () => {
  const old = globalThis.localStorage;
  try {
    for (const [i, [was, want]] of [[undefined, 2], [0, 0], [4, 4], [9, 2], ['x', 2]].entries()) {
      let kept = JSON.stringify({ format: 2, points: 5, sense: was });
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: { getItem: () => kept, setItem: (_, v) => { kept = v; } } });
      const { save, remember } = await import(`../src/view/save.js?sense-${i}`);
      assert.deepEqual([save.sense, save.points], [want, 5]);
      remember({ sense: 1 });
      assert.equal(JSON.parse(kept).sense, 1);
    }
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: old });
  }
});

test('カメラの上下：何もしなければ前と同じ画角。回すと映す角度が変わり、範囲の端で止まり、向きは変わらない', () => {
  const eye = createCamera(STAGES.schoolyard.bounds);
  const me = { x: 480, y: 300 };
  eye.reset(me, { x: 480, y: 100 });
  eye.follow(me, DT);
  const base = elevation(eye);
  near(base, -Math.atan2(122 - 38, 262 + 92));
  near(eye.camera.position.y, 122);
  near(eye.camera.position.z, 300 + 262);
  eye.turn(0, 0.3);
  eye.follow(me, DT);
  near(elevation(eye), base + 0.3);
  assert.ok(eye.camera.position.y < 122);
  eye.turn(0, 99);
  eye.follow(me, DT);
  const top = elevation(eye);
  assert.ok(top > 0.2 && top < 0.6);
  eye.turn(0, -0.2);
  eye.follow(me, DT);
  near(elevation(eye), top - 0.2); // 端で押し続けても、戻す操作はすぐ効く
  eye.turn(0, -99);
  eye.follow(me, DT);
  assert.ok(elevation(eye) < -0.9 && eye.camera.position.y > 122);
  near(eye.heading(), -Math.PI / 2);
  eye.reset(me, { x: 480, y: 100 });
  eye.follow(me, DT);
  near(elevation(eye), base); // 次のラウンドは、ふだんの角度から
});

test('カメラの上下：どのステージの壁際でも、キャラが画面に入り、地面にもぐらず、裏返らず、柵の外へ出すぎない', () => {
  for (const [name, stage] of Object.entries(STAGES)) {
    const b = stage.bounds;
    for (const x of [b.x + 12, b.x + b.w / 2, b.x + b.w - 12]) for (const y of [b.y + 12, b.y + b.h / 2, b.y + b.h - 12]) {
      for (let a = 0; a < 8; a++) for (const up of [-9, -0.4, 0, 0.3, 9]) {
        const eye = createCamera(b);
        const me = { x, y };
        const way = (a * Math.PI) / 4;
        eye.reset(me, { x: x + Math.cos(way) * 100, y: y + Math.sin(way) * 100 });
        eye.turn(0, up);
        eye.follow(me, DT);
        const at = `${name} ${x},${y} ${a} ${up}`;
        const { position: p, matrixWorld: { elements: m } } = eye.camera;
        assert.ok(p.y >= 16, at);
        assert.ok(p.x > b.x - 80 && p.x < b.x + b.w + 80 && p.z > b.y - 80 && p.z < b.y + b.h + 80, `${at} ${p.x},${p.z}`);
        near(Math.cos(Math.atan2(-m[10], -m[8]) - way), 1);
        const chest = new THREE.Vector3(x, 45, y).project(eye.camera);
        assert.ok(Math.abs(chest.x) < 0.01 && Math.abs(chest.y) < 0.95 && chest.z < 1, `${at} ${chest.y}`);
      }
    }
  }
});
