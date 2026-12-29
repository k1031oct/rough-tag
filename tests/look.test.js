// 見た目の部品（葉、足元の影の土台）と、キャラを中央に置く画面の収まり
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { box, leafy, merge, shade } from '../src/view/shapes.js';
import { createCamera } from '../src/view/camera.js';
import { STAGES, STAGE_IDS } from '../src/logic/stages.js';

globalThis.location ??= { search: '?lang=ja' }; // 文言は読み込み時に言語を決める
const { PLACES } = await import('../src/view/places.js');
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('葉のかたまり：値は有限で、三角形は1枚につき2つ。ほかの部品とまとめられる', () => {
  const [core, leaves] = leafy('#58a94c', [30, 25, 27], [0, 66, 0], 260, 9);
  assert.equal(leaves.index.count / 3, 520);
  for (const name of ['position', 'normal', 'uv', 'color']) assert.ok(leaves.attributes[name].array.every(Number.isFinite), name);
  leaves.computeBoundingBox();
  const { min, max } = leaves.boundingBox;
  assert.ok(max.x - min.x < 90 && max.y - min.y < 80, '見た目が元の大きさから離れすぎない');
  assert.ok(merge([core, leaves, box('#ffffff', [4, 4, 4])]).attributes.position.count > 0);
});

test('箱の模様：薄い板でも、縦横の細かさがそろう', () => {
  const g = box('#ffffff', [92, 2, 460]);
  const { uv, normal } = g.attributes;
  const top = [...Array(uv.count).keys()].filter((i) => normal.getY(i) > 0.9);
  const span = (get) => Math.max(...top.map(get)) - Math.min(...top.map(get));
  assert.ok(Math.abs(span((i) => uv.getY(i)) / span((i) => uv.getX(i)) - 5) < 0.01);
  shade(g, () => 0.5);
  assert.ok(Math.abs(g.attributes.color.getX(0) - 0.5) < 1e-6);
});

test('中央の窓：左右の面にはさまれても、表彰台の上でも、キャラの体が窓に収まる', () => {
  for (const aspect of [16 / 9, 740 / 360, 4 / 3]) {
    for (const [box2, lift] of [[{ x: 0.265, y: 0.08, w: 0.47, h: 0.8 }, 0], [{ x: 0.265, y: 0.07, w: 0.47, h: 0.82 }, PLACES.podium.lift]]) {
      const eye = createCamera(STAGES.schoolyard.bounds);
      eye.resize(aspect);
      eye.home(290, 480, box2, lift);
      for (const dx of [-42, 42]) for (const h of [0, 98]) {
        const p = new THREE.Vector3(290 + dx, lift + h, 480).project(eye.camera);
        const [x, y] = [(p.x + 1) / 2, (1 - p.y) / 2];
        assert.ok(x > box2.x && x < box2.x + box2.w && y > box2.y && y < box2.y + box2.h, `${aspect.toFixed(2)} (${x.toFixed(2)}, ${y.toFixed(2)})`);
      }
    }
  }
});

test('画質：3段階を保ち、最低では影・映り込み・細かい凹凸・草を切る。全ステージに地面の模様がある', () => {
  const [renderer, light, mesh] = [read('../src/view/renderer.js'), read('../src/view/lighting.js'), read('../src/view/stageMesh.js')];
  assert.match(renderer, /quality\.level >= 2/);
  assert.match(renderer, /setFine\(level < 2\)/);
  assert.match(light, /castShadow = level < 2/);
  assert.match(light, /scene\.environment = rich \? sky : null/);
  assert.match(mesh, /g\.visible = level < 2/);
  for (const id of STAGE_IDS) assert.match(mesh, new RegExp(`FLOOR = .*${id}: \\['`));
});
