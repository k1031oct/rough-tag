// 体の造形：骨と、ひと続きの皮。幼児の体つき
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CHARACTER_IDS } from '../src/logic/characters.js';
import { assemble, carveBody, dressBody } from '../src/view/flesh.js';
import { LOOKS, figure } from '../src/view/characters.js';

const IDS = [...CHARACTER_IDS, 'hoo'];
const made = Object.fromEntries(IDS.map((id) => [id, carveBody(id, figure(LOOKS[id]))]));

test('体：骨は左右そろい、皮の頂点は必ずどれかの骨に引かれる。値は有限で、重さは7,000の三角形まで', () => {
  for (const id of IDS) {
    const m = made[id];
    for (const b of ['hips', 'chest', 'armR', 'armL', 'handR', 'handL', 'legR', 'legL', 'footR', 'footL']) assert.ok(m.names.includes(b), `${id}/${b}`);
    const g = dressBody(m, LOOKS[id].body, LOOKS[id].patch);
    for (const [name, a] of Object.entries(g.attributes)) assert.ok(a.array.every(Number.isFinite), `${id}/${name}`);
    const { skinIndex: j, skinWeight: w } = g.attributes;
    for (let i = 0; i < w.count; i++) {
      const sum = w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i);
      assert.ok(Math.abs(sum - 1) < 1e-3, `${id} ${sum}`);
      assert.ok(Math.max(j.getX(i), j.getY(i), j.getZ(i), j.getW(i)) < m.names.length);
    }
    assert.ok(g.index.count / 3 < 7000, `${id} ${g.index.count / 3}`);
  }
});

test('体：胴・手足・しっぽが、穴のないひと続きの皮になっている', () => {
  for (const id of IDS) {
    const { faces, points } = made[id];
    const edges = new Map();
    for (let t = 0; t < faces.length; t += 3) for (let k = 0; k < 3; k++) {
      const [a, b] = [faces[t + k], faces[t + ((k + 1) % 3)]];
      edges.set(`${a}/${b}`, (edges.get(`${a}/${b}`) ?? 0) + 1);
    }
    for (const [k, n] of edges) { const [a, b] = k.split('/'); assert.equal(edges.get(`${b}/${a}`), n, `${id} 穴 ${k}`); } // どの辺にも、向かいの面がある
    const root = points.map((_, i) => i);
    const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
    for (const k of edges.keys()) { const [a, b] = k.split('/').map(Number); root[find(a)] = find(b); }
    assert.equal(new Set(points.map((_, i) => find(i))).size, 1, `${id} ばらばらの部品がある`);
  }
});

test('体：面はすべて外を向く', () => {
  for (const id of IDS) {
    const { faces, points, normals } = made[id];
    const V = (a) => new THREE.Vector3(...a);
    let bad = 0;
    for (let t = 0; t < faces.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => faces[t + k]);
      const n = V(points[b]).sub(V(points[a])).cross(V(points[c]).sub(V(points[a])));
      if (n.length() > 0.05 && n.normalize().dot(V(normals[a]).add(V(normals[b])).add(V(normals[c])).normalize()) < 0) bad++;
    }
    assert.ok(bad / (faces.length / 3) < 0.004, `${id} ${bad}`); // 股の下など、深い折り目のわずかな面だけを許す
  }
});

test('幼児の体つき：頭は体より幅が広く、腰は胸より太く、手足は短い', () => {
  for (const id of IDS) {
    const { points, near, set, world } = made[id];
    const trunk = points.filter((_, i) => { const own = Math.min(...near[i]); return set.some((p, q) => (p.bone === 'hips' || p.bone === 'chest') && near[i][q] - own < 0.6); });
    const wide = (lo, hi) => Math.max(...trunk.filter((p) => p[1] > lo && p[1] < hi).map((p) => Math.abs(p[0])));
    assert.ok(wide(6, 10) > wide(17, 20) * 1.2, `${id} 下半身が重い`);
    assert.ok(18 * 1.24 > wide(6, 10) * 1.25, `${id} 頭が大きい`);
    const long = (a, b) => new THREE.Vector3().setFromMatrixPosition(world[a]).distanceTo(new THREE.Vector3().setFromMatrixPosition(world[b]));
    assert.ok(long('arm', 'hand') < 10 && long('leg', 'foot') < 6, `${id} 手足が短い`);
  }
});

test('骨：関節を回すと、その先の皮だけが動き、胴の真ん中は動かない', () => {
  const m = made.pyoko;
  const parent = new THREE.Group();
  const { bones, cover } = assemble(m, parent);
  const mesh = cover(dressBody(m, '#ffffff'), new THREE.MeshBasicMaterial());
  const at = (i) => mesh.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, i));
  const before = Array.from({ length: mesh.geometry.attributes.position.count }, (_, i) => at(i));
  before.forEach((p, i) => assert.ok(p.distanceTo(new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, i)) < 1e-3)); // 組んだ直後は、作ったままの形
  bones.armR.rotation.x = -1.5;
  parent.updateMatrixWorld(true);
  mesh.skeleton.update();
  const moved = before.map((p, i) => at(i).distanceTo(p));
  assert.ok(Math.max(...moved) > 6);
  before.forEach((p, i) => { if (p.x < 0 || p.y < 6) assert.ok(moved[i] < 0.8, `${p.toArray()} ${moved[i]}`); });
});
