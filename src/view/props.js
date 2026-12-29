// 犯則で地面に現れるもの：わな、雲、転がる玉、土の盛り上がり、声の波紋。
import * as THREE from 'three';
import { FOULS, TUNE } from '../logic/config.js';
import { ball, box, dome, merge, pill, ring, starGeometry, tube } from './shapes.js';
import { gloss, matte } from './materials.js';

// くさい雲の見た目。色や粒の形はここだけで差し替えられる（文化圏・レーティング対応）
export const CLOUD_LOOK = { color: '#9a5fd0', opacity: 0.62, star: '#ffe04a', puffs: 9, stars: 4 };

export function createProps() {
  const group = new THREE.Group();
  const pools = {};
  const mesh = (g, m) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = true;
    return o;
  };
  const shine = gloss();
  const dull = matte();

  const make = {
    trap() {
      const peel = [0, 90, 180, 270].map((r) => pill('#ffd93b', 3, 9, [Math.sin((r * Math.PI) / 180) * 7, 2.4, Math.cos((r * Math.PI) / 180) * 7], [78, r, 0], [1, 1, 0.55]));
      const g = new THREE.Group();
      g.add(mesh(merge([...peel, tube('#ffd93b', 1.6, 4, 9, [0, 6, 0]), ball('#7a5a20', [1.9, 1.6, 1.9], [0, 11, 0], undefined, 8)]), shine));
      const warn = new THREE.Mesh(new THREE.RingGeometry(FOULS.trap.range - 3, FOULS.trap.range, 28), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false }));
      warn.rotation.x = -Math.PI / 2;
      warn.position.y = 1;
      g.add(warn);
      return g;
    },
    cloud() {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: CLOUD_LOOK.color, roughness: 1, transparent: true, opacity: CLOUD_LOOK.opacity, depthWrite: false });
      const starMat = new THREE.MeshBasicMaterial({ color: CLOUD_LOOK.star });
      const puff = new THREE.IcosahedronGeometry(1, 3);
      for (let i = 0; i < CLOUD_LOOK.puffs; i++) g.add(new THREE.Mesh(puff, mat));
      const star = starGeometry(5);
      for (let i = 0; i < CLOUD_LOOK.stars; i++) g.add(new THREE.Mesh(star, starMat));
      return g;
    },
    ball: () => mesh(merge([
      ball('#ff7a3d', [TUNE.propRadius, TUNE.propRadius, TUNE.propRadius]),
      ...[0, 60, 120].map((r) => ring('#ffffff', TUNE.propRadius, 1.2, [0, 0, 0], [0, r, 0])),
    ]), shine),
    // 地中のドグ：盛り土の先に、ヘルメットとランプだけがのぞく
    mound: () => {
      const g = new THREE.Group();
      const beam = new THREE.Mesh(new THREE.CircleGeometry(74, 20, -0.42, 0.84), new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0.4, depthWrite: false }));
      beam.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
      beam.position.y = 1.4;
      const hat = new THREE.Group();
      hat.add(mesh(merge([dome('#ffc21f', 15, [0, 7, 0], [4, 0, 0], [1, 0.9, 1]), ring('#e09a10', 15.4, 2, [0, 7.4, 0], [94, 0, 0]), tube('#5b5568', 5, 6, 6, [0, 13, 13], [74, 0, 0]), ball('#fffbd6', [5, 5, 2.8], [0, 14, 16.4], [-16, 0, 0])]), shine), beam);
      g.add(heap(), hat);
      return g;
    },
    leaf: () => mesh(merge([ball('#5fae3f', [8, 1.4, 12], [0, 0, 6], [-18, 0, 0]), box('#3f7f2a', [1.4, 1.8, 24], [0, 0.9, 6], [-18, 0, 0])]), shine),
  };
  const heap = () => mesh(merge([ball('#9a6a3c', [21, 11, 21]), ball('#b9834e', [8, 7, 8], [11, 5, 7], undefined, 10), ball('#7d5530', [7, 6, 7], [-12, 4, 5], undefined, 10), ball('#b9834e', [6, 6, 6], [-3, 8, -10], undefined, 10)]), dull);

  // 種類ごとに使い回す。i 番目を取り出して表示する
  const use = (kind, i) => {
    const pool = (pools[kind] ??= []);
    if (!pool[i]) {
      pool[i] = make[kind]();
      group.add(pool[i]);
    }
    pool[i].visible = true;
    return pool[i];
  };

  let waves = [];
  const waveMat = () => new THREE.MeshBasicMaterial({ color: '#ffe14d', transparent: true, depthWrite: false });

  return {
    group,
    reset() {
      for (const w of waves) group.remove(w.m);
      waves = [];
      this.hide();
    },
    hide() { for (const k in pools) for (const o of pools[k]) o.visible = false; },
    leafOver(i, x, y, z) { use('leaf', i).position.set(x, y, z); },
    wave(x, z, range) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), waveMat());
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 2, z);
      group.add(m);
      waves.push({ m, range, age: 0 });
    },
    update(world, dt) {
      this.hide();
      const t = world.clock;
      world.traps.forEach((p, i) => {
        const g = use('trap', i);
        g.position.set(p.x, p.z ?? 0, p.y);
        g.children[1].visible = p.arm <= 0;
      });
      world.clouds.forEach((c, i) => {
        const g = use('cloud', i);
        const age = FOULS.cloud.time - c.left;
        const k = Math.min(1, age * 4) * Math.min(1, c.left * 3);
        g.position.set(c.x, c.z ?? 0, c.y);
        g.children.forEach((m, j) => {
          const a = j * 2.4 + t * 0.7;
          const star = j >= CLOUD_LOOK.puffs;
          const r = FOULS.cloud.range * (star ? 0.6 : 0.25 + (j % 3) * 0.2);
          m.position.set(Math.cos(a) * r, (star ? 46 : 14 + (j % 4) * 8) + Math.sin(t * 3 + j) * 4, Math.sin(a) * r);
          m.scale.setScalar(k * (star ? 1 : 15 + (j % 3) * 4));
          if (star) m.rotation.set(-0.6, 0, t * 3 + j);
        });
      });
      world.props.forEach((p, i) => {
        const o = use('ball', i);
        o.position.set(p.x, TUNE.propRadius, p.y);
        if (p.left > 0) o.rotateOnWorldAxis(new THREE.Vector3(p.dir.y, 0, -p.dir.x), (FOULS.kick.speed / TUNE.propRadius) * dt);
      });
      world.actors.filter((a) => a.motion?.kind === 'burrow').forEach((a, i) => {
        const o = use('mound', i);
        o.position.set(a.x, 0, a.y);
        o.children[0].rotation.y = t * 6;
        o.children[0].scale.y = 1 + Math.sin(t * 24) * 0.16;
        o.children[1].rotation.set(0, Math.atan2(a.face.x, a.face.y), Math.sin(t * 20) * 0.12);
        o.children[1].position.y = 2 + Math.sin(t * 15) * 2;
      });
      waves = waves.filter((w) => {
        w.age += dt;
        const k = w.age / 0.8;
        if (k >= 1) {
          group.remove(w.m);
          w.m.material.dispose();
          return false;
        }
        w.m.scale.setScalar(Math.max(0.01, k * w.range));
        w.m.material.opacity = 1 - k;
        return true;
      });
    },
  };
}
