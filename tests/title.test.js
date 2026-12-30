// タイトル画面の段取り（全員の位置と仕草）とロゴ
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCamera } from '../src/view/camera.js';
import { cut, drawable, logoSvg } from '../src/view/logo.js';
import { CHARACTER_IDS } from '../src/logic/characters.js';
import { SCHOOLYARD } from '../src/logic/stages.js';
import { CLEARED, HERO, LOOP, START, beat, titleCast } from '../src/view/titleScene.js';

const FPS = 60;
const frames = Array.from({ length: LOOP * FPS }, (_, i) => i / FPS);

test('タイトル：全員（9体）の値は有限で、1周しても位置が飛ばず、重ならない', () => {
  let was = titleCast(LOOP - 1 / FPS);
  for (const t of frames) {
    const now = titleCast(t);
    assert.equal(now.length, CHARACTER_IDS.length + 1);
    now.forEach((c, i) => {
      for (const n of [c.x, c.y, c.z, c.face.x, c.face.y, c.punch]) assert.ok(Number.isFinite(n), `${i} t=${t}`);
      assert.ok(Math.hypot(c.face.x, c.face.y) > 0.01, `向きがない ${i} t=${t}`);
      const step = Math.hypot(c.x - was[i].x, c.y - was[i].y, c.z - was[i].z);
      assert.ok(step < 7, `${i} が飛んだ t=${t.toFixed(2)} ${step.toFixed(1)}`);
      for (let j = 0; j < i; j++) assert.ok(Math.hypot(c.x - now[j].x, c.y - now[j].y, c.z - now[j].z) > 20, `${j} と ${i} が重なる t=${t.toFixed(2)}`);
    });
    was = now;
  }
});

test('タイトル：先生が背を向けている間だけ、全員が悪い顔でこちらを見る', () => {
  assert.ok(START < LOOP && beat(START).bad === 0);
  let seen = 0;
  for (const t of frames) {
    const { bad } = beat(t);
    const cast = titleCast(t);
    const hoo = cast.pop();
    if (bad > 0.5) {
      seen++;
      assert.ok(cast.every((c) => c.mood === 'foul' && c.face.y > Math.abs(c.face.x)), `t=${t}`);
      assert.ok(hoo.face.y < 0, `t=${t}`);
    }
    if (hoo.mood === 'angry' && !hoo.dashing) assert.ok(cast.every((c) => c.mood !== 'foul'), `t=${t}`);
  }
  assert.ok(seen > FPS);
});

test('タイトル：立ち位置は、片付けない部品の中に入らない', () => {
  const walls = SCHOOLYARD.obstacles.filter((o) => !CLEARED.has(o.kind) && o.kind !== 'gym' && o.kind !== 'chute');
  const gym = SCHOOLYARD.obstacles.find((o) => o.kind === 'gym');
  for (const t of frames) {
    titleCast(t).forEach((c, i) => {
      for (const o of walls) assert.ok(c.x < o.x || c.x > o.x + o.w || c.y < o.y || c.y > o.y + o.h, `${i} が ${o.kind} の中 t=${t}`);
      if (c.z === 0) assert.ok(c.y > gym.y + gym.h, `${i} がジムの中 t=${t}`);
    });
  }
});

test('タイトル：画面の形が変わっても、止まっている全員の体が収まる', () => {
  for (const aspect of [4 / 3, 1.5, 16 / 9, 740 / 360, 2.4]) {
    const eye = createCamera(SCHOOLYARD.bounds);
    eye.resize(aspect);
    for (const [push, drift, t] of [[0, -1, 1.5], [0, 1, 1.5], [1, -1, 10.5], [1, 1, 10.5]]) {
      eye.title(HERO.x, HERO.y - 24, { push, drift });
      titleCast(t).forEach((c, i) => {
        for (const h of [0, 66]) {
          const p = new THREE.Vector3(c.x, c.z + h, c.y).project(eye.camera);
          assert.ok(Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.98, `${i} 比率${aspect.toFixed(2)} push${push} (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
        }
      });
    }
  }
});

test('タイトル：「ゲームをおわる」は普通のボタンで、終了画面にはお礼と、もどるボタンがある', async () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  const section = (id) => html.split(`<section id="${id}"`)[1].split('</section>')[0];
  assert.match(section('title'), /<button id="leave" class="go" data-t="leave">/);
  assert.match(section('bye'), /data-t="bye"[\s\S]*data-t="byeNote"[\s\S]*<button class="go main back"/);
  const { quitApp } = await import('../src/view/platform.js');
  const old = globalThis.window;
  let closed = 0;
  globalThis.window = { close() { closed++; } };
  try {
    quitApp();
    // アプリ（exe）が用意した窓口があれば、それだけを呼ぶ。失敗したときは、終了画面を出して閉じてみる
    let quits = 0;
    let stayed = 0;
    globalThis.window.roughQuit = () => { quits++; };
    quitApp(() => { stayed++; });
    await null;
    assert.deepEqual([quits, stayed, closed], [1, 0, 1]);
    globalThis.window.roughQuit = () => { throw new Error('だめ'); };
    quitApp(() => { stayed++; });
    globalThis.window.roughQuit = () => Promise.reject(new Error('だめ'));
    quitApp(() => { stayed++; });
    await new Promise((done) => setTimeout(done));
    assert.deepEqual([stayed, closed], [2, 3]);
    delete globalThis.window.roughQuit;
    const order = [];
    globalThis.window.close = () => order.push('close');
    quitApp(() => order.push('stay'));
    assert.deepEqual(order, ['stay', 'close'], '終了画面を出してから閉じる');
  } finally {
    globalThis.window = old;
  }
  assert.equal(closed, 3);
});

test('ロゴ：日英の題名の文字がすべてそろい、座標は有限', async () => {
  const old = globalThis.location;
  for (const lang of ['ja', 'en']) {
    globalThis.location = { search: `?lang=${lang}` };
    const { T } = await import(`../src/view/strings.js?logo-${lang}`);
    const words = T.title.split(' ');
    assert.equal(words.length, 2);
    assert.ok(words.every(drawable), T.title);
    assert.doesNotMatch(logoSvg(words), /NaN|Infinity|undefined/);
  }
  globalThis.location = old;
  assert.match(cut([10, 0, 0, 50, 0, 50, 50]), /^M[-\d. ]+Z$/);
});

test('終了の確認：「おわる」を選んだときだけ終わり、最初に選んであるのは「もどる」', () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  const box = read('index.html').split('<section id="sure"')[1].split('</section>')[0];
  assert.match(box, /role="alertdialog"/);
  assert.deepEqual([...box.matchAll(/<button id="(\w+)"/g)].map((m) => m[1]), ['stay', 'reallyLeave'], '「もどる」が先');
  const main = read('main.js');
  assert.match(main, /\$\('#leave'\)\.onclick = \(\) => \{[^\n]*show\('sure', \$\('#stay'\)\)/);
  assert.equal(main.split('quitApp(').length - 1, 1, '終わらせる場所は1つだけ');
  assert.match(main, /\$\('#reallyLeave'\)\.onclick = \(\) => \{\s*quitApp\(/);
});
