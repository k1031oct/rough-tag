import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createWorld } from '../src/logic/world.js';
import { STAGES } from '../src/logic/stages.js';
import { canSee } from '../src/logic/referee.js';
import { createRng } from '../src/logic/rng.js';
import { viewOutline } from '../src/view/cone.js';
import { ACCESSORIES, SKINS, accessoryParts, cleanLook, randomLook } from '../src/view/cosmetics.js';
import { PATTERNS } from '../src/view/textures.js';
import { CHARACTER_IDS } from '../src/logic/characters.js';
import { createCamera } from '../src/view/camera.js';

// 点が扇形 (中心 h, 外周 pts) の中にあるか
function inside(h, pts, p) {
  const side = (a, b) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  for (let i = 1; i < pts.length; i++) {
    const s = [side(h, pts[i - 1]), side(pts[i - 1], pts[i]), side(pts[i], h)];
    if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) return true;
  }
  return false;
}

for (const [id, gushing] of [['schoolyard', false], ['park', false], ['park', true], ['gym', false], ['rooftop', false], ['pool', false]]) test(`描画する視界の形は、ロジックの判定範囲と一致する（${id}${gushing ? '・噴水' : ''}）`, () => {
  const w = createWorld({ seed: 1, stage: STAGES[id] });
  w.stage.gushing = gushing;
  const rng = createRng(42);
  const b = w.stage.bounds;
  const free = (p, r) => w.stage.obstacles.every((o) => p.x < o.x - r || p.x > o.x + o.w + r || p.y < o.y - r || p.y > o.y + o.h + r);
  // ホー先生は茂みに入らない
  const outside = (p, r) => !r || w.stage.zones.every((o) => o.kind !== 'bush' || p.x < o.x - r || p.x > o.x + o.w + r || p.y < o.y - r || p.y > o.y + o.h + r);
  const spot = (r) => { for (;;) { const p = { x: b.x + r + rng() * (b.w - 2 * r), y: b.y + r + rng() * (b.h - 2 * r) }; if (free(p, r) && outside(p, r)) return p; } };
  let n = 0;
  let seen = 0;
  let wrong = 0;
  for (let k = 0; k < 150; k++) {
    Object.assign(w.referee, spot(13), { view: rng() * Math.PI * 2 });
    const pts = viewOutline(w);
    assert.ok(pts.length < 160);
    for (let i = 0; i < 200; i++) {
      const p = spot(0);
      const real = canSee(w, p);
      n++;
      seen += real;
      wrong += real !== inside(w.referee, pts, p);
    }
  }
  assert.ok(seen > n * 0.05);
  // 円弧を折れ線で近似するぶんの差だけを許す
  assert.ok(wrong / n < 0.001, `不一致 ${wrong}/${n}`);
});

test('着せ替え：各キャラに色違いが3種以上、アクセサリーは「なし」のほかに4種以上。IDは重複しない', () => {
  assert.deepEqual(Object.keys(SKINS).sort(), [...CHARACTER_IDS].sort());
  const unique = (list) => new Set(list.map((o) => o.id)).size === list.length;
  for (const id of CHARACTER_IDS) {
    assert.ok(SKINS[id].length >= 4 && unique(SKINS[id]), id);
    for (const s of SKINS[id]) assert.ok(s.name.ja && s.name.en && (!s.mark || PATTERNS.includes(s.mark)), `${id}/${s.id}`);
  }
  assert.ok(ACCESSORIES.length >= 5 && unique(ACCESSORIES) && ACCESSORIES[0].id === 'none');
  for (const id of CHARACTER_IDS) for (const a of ACCESSORIES) assert.equal(accessoryParts(id, { accessory: a.id }).length > 0, a.id !== 'none');
});

test('着せ替え：置き換え元の色が、実際にそのキャラで使われている', () => {
  const src = readFileSync(new URL('../src/view/characters.js', import.meta.url), 'utf8');
  for (const id of CHARACTER_IDS) {
    const own = id === 'hariki' ? src : src.slice(src.indexOf(`  ${id}: {`), src.indexOf('\n  },', src.indexOf(`  ${id}: {`)));
    for (const s of SKINS[id]) for (const c of Object.keys(s.colors)) assert.ok(own.includes(c), `${id}/${s.id} ${c}`);
  }
});

test('着せ替え：抽選は必ず実在する組み合わせで、壊れた保存値は既定に戻る', () => {
  const rng = createRng(4);
  const seen = new Set();
  for (let i = 0; i < 1200; i++) { // 組み合わせが56通りに増えたので、全部が出るだけ引く
    const look = randomLook('dogu', rng);
    assert.deepEqual(cleanLook('dogu', look), look);
    seen.add(`${look.skin}/${look.accessory}`);
  }
  assert.equal(seen.size, SKINS.dogu.length * ACCESSORIES.length);
  for (const bad of [null, undefined, {}, { skin: 'gone', accessory: 7 }]) assert.deepEqual(cleanLook('pyoko', bad), { skin: 'normal', accessory: 'none' });
});

test('着せ替えはロジックに影響しない：src/logic は表示層を一切参照しない', () => {
  const dir = new URL('../src/logic/', import.meta.url);
  for (const f of readdirSync(dir)) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /view\/|cosmetics|skin|accessory/i, f);
});

test('カメラ：移動では向きが変わらず、プレイヤーが回したときだけ変わる', () => {
  const eye = createCamera(createWorld({ seed: 1 }).stage.bounds);
  const me = { x: 480, y: 300, face: { x: 1, y: 0 } };
  eye.reset(me, { x: 480, y: 100 });
  const start = eye.heading();
  const way = () => { const e = eye.camera.matrixWorld.elements; return Math.atan2(-e[10], -e[8]); }; // 実際に映している向き
  for (let i = 0; i < 480; i++) { // 8方向へ走り回る
    const a = (Math.floor(i / 60) * Math.PI) / 4;
    me.face = { x: Math.cos(a), y: Math.sin(a) };
    me.x += me.face.x * 3;
    me.y += me.face.y * 3;
    eye.follow(me, 1 / 60);
    assert.equal(eye.heading(), start);
    assert.ok(Math.abs(way() - start) < 1e-6);
  }
  eye.turn(0.5);
  eye.follow(me, 1 / 60);
  assert.ok(Math.abs(way() - start - 0.5) < 1e-6);
});
