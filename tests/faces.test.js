// 顔の造形：頭の曲面、目・眉・口の部品
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFace } from '../src/view/faces.js';
import { MOODS } from '../src/view/textures.js';
import { CHARACTER_IDS } from '../src/logic/characters.js';

const IDS = [...CHARACTER_IDS, 'hoo'];
const COLORS = { body: '#a08060', belly: '#ffffff', paw: '#604020', snout: '#eeddcc', tuft: '#304060', brow: '#6b452c' };
const made = Object.fromEntries(IDS.map((id) => { const face = createFace(id, COLORS); return [id, { ...face, sets: Object.fromEntries(MOODS.map((m) => [m, face.mood(m)])) }]; }));
const tris = (list) => list.reduce((n, g) => n + g.index.count / 3, 0);
const points = (list) => list.flatMap((g) => [...g.attributes.position.array]);

test('顔：9体すべてに6つの表情の形があり、値は有限。どの2つの表情も形が違う', () => {
  for (const id of IDS) {
    const { head, coat, shiny, sets } = made[id];
    for (const g of [head, ...coat, ...shiny, ...MOODS.flatMap((m) => [...sets[m].coat, ...sets[m].shiny])]) {
      for (const name of ['position', 'normal', 'uv', 'color']) assert.ok(g.attributes[name].array.every(Number.isFinite), `${id}/${name}`);
    }
    const shown = MOODS.filter((m) => m !== 'angry' || id === 'hoo').map((m) => points([...sets[m].coat, ...sets[m].shiny]).map((v) => v.toFixed(1)).join());
    assert.equal(new Set(shown).size, shown.length, id);
  }
});

test('顔：悪い顔は、9体とも眉・口の形が違う', () => {
  const list = IDS.map((id) => points([...made[id].sets.foul.coat, ...made[id].sets.foul.shiny]).map((v) => v.toFixed(1)).join());
  assert.equal(new Set(list).size, IDS.length);
});

test('目：どの表情でも、同じ黒い玉。白目はなく、悪い顔でも形を変えない。大きさの差は小さい', () => {
  const lum = (g, i) => Math.max(...[0, 1, 2].map((k) => g.attributes.color.array[i * 3 + k]));
  for (const id of IDS) {
    const bead = (m) => made[id].sets[m].shiny[0];
    for (const m of ['normal', 'foul', 'scared', 'dizzy', 'angry']) {
      const g = bead(m);
      for (let i = 0; i < g.attributes.color.count; i++) assert.ok(lum(g, i) < 0.12, `${id}/${m} 黒い`);
    }
    assert.deepEqual([...bead('foul').attributes.position.array], [...bead('normal').attributes.position.array], id);
    const whites = made[id].sets.normal.shiny.filter((g) => lum(g, 0) > 0.8 && g.boundingSphere === null && (g.computeBoundingSphere(), g.boundingSphere.radius > 1.6));
    assert.ok(whites.every((g) => g.boundingSphere.center.y < -4.5), `${id} 目の高さに大きな白がない`);
    const box = bead('normal');
    box.computeBoundingBox();
    const y = (box.boundingBox.min.y + box.boundingBox.max.y) / 2;
    assert.ok(y < 0 && y > -6, `${id} 目は頭の真ん中より下 ${y.toFixed(1)}`);
    const r = (box.boundingBox.max.y - box.boundingBox.min.y) / 2;
    assert.ok(r > 2 && r < 4.6, `${id} ${r.toFixed(1)}`);
  }
});

test('頭の曲面：左右対称で、面はすべて外を向く。後ろ頭は元の丸い形のまま', () => {
  for (const id of IDS) {
    const { position: p, normal: n } = made[id].head.attributes;
    const { index } = made[id].head;
    const row = 53;
    const V = (a, i) => new THREE.Vector3().fromBufferAttribute(a, i);
    for (let i = 0; i < p.count; i++) {
      const j = Math.floor(i / row) * row + (row - 1 - (i % row));
      assert.ok(Math.abs(p.getX(i) + p.getX(j)) < 0.05 && Math.abs(p.getY(i) - p.getY(j)) < 0.05 && Math.abs(p.getZ(i) - p.getZ(j)) < 0.05, `${id} ${i}`);
      if (p.getZ(i) < -6 && (id === 'hariki' || p.getY(i) < 8)) assert.ok(Math.abs(Math.hypot(p.getX(i) / 18, p.getY(i) / 16.4, p.getZ(i) / 16.4) - 1) < 0.05, `${id} 後ろ頭`); // ハリキの針の土台を動かさない
    }
    for (let t = 0; t < index.count; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index.getX(t + k));
      const face = V(p, b).sub(V(p, a)).cross(V(p, c).sub(V(p, a)));
      if (face.length() > 1e-4) assert.ok(face.dot(V(n, a).add(V(n, b)).add(V(n, c))) > 0, `${id} 面 ${t / 3}`);
    }
  }
});

test('顔の重さ：動かない部分は6,200、表情1つは3,700の三角形まで', () => {
  for (const id of IDS) {
    const { head, coat, shiny, sets } = made[id];
    const still = tris([head, ...coat, ...shiny]);
    assert.ok(still < 6200, `${id} ${still}`);
    for (const m of MOODS) { const n = tris([...sets[m].coat, ...sets[m].shiny]); assert.ok(n < 3700, `${id}/${m} ${n}`); }
  }
});
