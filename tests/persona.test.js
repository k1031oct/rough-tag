// キャラの個性（動き・せりふ）と、ステージの表示の抜けがないこと
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHARACTERS, CHARACTER_IDS } from '../src/logic/characters.js';
import { STAGES, STAGE_IDS } from '../src/logic/stages.js';
import { MAP, flowMarks, mapFrame } from '../src/view/stageMap.js';
import { FLAIR, PERSONA } from '../src/view/persona.js';
import { randomLook } from '../src/view/cosmetics.js';
import { createRng } from '../src/logic/rng.js';

const base = () => ({ tip: 0, lift: 0, shift: 0, lean: 0.1, roll: 0, bob: 0, squash: 1, headX: 0, headZ: 0, armX: [0, 0], armZ: 0.24, legX: [0, 0] });
const SCENES = ['walk', 'idle', 'held', 'lose', 'win'];
// 1つの場面を通しで動かし、姿勢の並びを返す
function record(id, scene) {
  const out = [];
  for (let i = 0; i < 240; i++) {
    const t = i / 30;
    const p = base();
    PERSONA[id][scene](p, { t, s: 1, fast: i % 60 > 30, swing: Math.sin(t * 14), step: t * 14 });
    out.push(p);
  }
  return out;
}

test('動きの癖：全員に5つの場面があり、値は必ず有限の数', () => {
  assert.deepEqual(Object.keys(PERSONA).sort(), [...CHARACTER_IDS].sort());
  for (const id of CHARACTER_IDS) {
    for (const scene of SCENES) {
      for (const p of record(id, scene)) for (const [k, v] of Object.entries(p)) for (const n of [v].flat()) assert.ok(Number.isFinite(n), `${id}/${scene}/${k}`);
    }
  }
});

test('動きの癖：同じ場面でも、どの2体も姿勢がはっきり違う', () => {
  const flat = (p) => ['tip', 'lift', 'lean', 'roll', 'bob', 'headX', 'headY', 'headZ', 'armX', 'armZ', 'legX', 'spin']
    .flatMap((k) => { const v = p[k] ?? 0; const w = k === 'lift' || k === 'bob' ? 0.06 : 1; return Array.isArray(v) ? v.map((n) => n * w) : [v * w, v * w]; });
  for (const scene of SCENES) {
    const all = CHARACTER_IDS.map((id) => record(id, scene).map(flat));
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const gap = all[i].reduce((n, p, k) => n + Math.hypot(...p.map((v, q) => v - all[j][k][q])), 0) / all[i].length;
        assert.ok(gap > 0.35, `${scene}: ${CHARACTER_IDS[i]} と ${CHARACTER_IDS[j]} の差 ${gap.toFixed(2)}`);
      }
    }
  }
  assert.equal(new Set(CHARACTER_IDS.map((id) => PERSONA[id].color)).size, CHARACTER_IDS.length);
  for (const kind of Object.keys(FLAIR)) assert.ok(Object.values(CHARACTERS).some((c) => c.signature === kind));
});

test('文言：日英とも、全キャラの性格・せりふと全ステージの説明がそろい、使い回しがない', async () => {
  const old = globalThis.location;
  for (const lang of ['ja', 'en']) {
    globalThis.location = { search: `?lang=${lang}` };
    const { T, LANG, foulName } = await import(`../src/view/strings.js?${lang}`);
    assert.equal(LANG, lang);
    for (const k of ['names', 'roles', 'traits', 'lines', 'caughtLines', 'winLines']) {
      const list = CHARACTER_IDS.map((id) => T[k][id]);
      assert.ok(list.every(Boolean), `${lang}/${k}`);
      assert.equal(new Set(list).size, CHARACTER_IDS.length, `${lang}/${k}`);
    }
    for (const id of CHARACTER_IDS) assert.ok(foulName(CHARACTERS[id].signature));
    for (const id of STAGE_IDS) assert.ok(T.stages[id]?.[0] && T.stages[id][1], `${lang}/${id}`);
  }
  globalThis.location = old;
});

test('ステージの部品は、すべて3D表示と見取り図に定義がある', () => {
  const read = (f) => readFileSync(new URL(`../src/view/${f}`, import.meta.url), 'utf8');
  const [mesh, map] = [read('stageMesh.js'), read('stageMap.js')];
  for (const id of STAGE_IDS) {
    for (const o of STAGES[id].obstacles) {
      assert.match(mesh, new RegExp(`^  ${o.kind}(\\(|:)`, 'm'), `${id}/${o.kind}`);
      assert.match(map, new RegExp(`\\b${o.kind}: '#`), `${id}/${o.kind}`);
    }
    for (const z of STAGES[id].zones) {
      if (z.kind !== 'bush') assert.match(mesh, new RegExp(`^  ${z.kind}(\\(|:)|'${z.kind}'`, 'm'), `${id}/${z.kind}`);
      if (z.kind !== 'canopy') assert.match(map, new RegExp(`\\b${z.look ?? z.kind}: '#`), `${id}/${z.kind}`);
    }
  }
});

test('見取り図：場内がすべて写り、流れと風の矢印はどの通り道にも出て、物に重ならない', () => {
  for (const id of STAGE_IDS) {
    const { bounds: b, obstacles, zones } = STAGES[id];
    const f = mapFrame(b);
    assert.ok(Math.abs(f.w / f.h - MAP.w / MAP.h) < 1e-9, id); // 縦横の比が変わると、配置がゆがむ
    assert.ok(f.x < b.x && f.y < b.y && f.x + f.w > b.x + b.w && f.y + f.h > b.y + b.h, id);
    for (const z of zones.filter((q) => q.flow)) {
      const marks = flowMarks(STAGES[id], z);
      assert.ok(marks.length >= 2, `${id}/${z.kind}`);
      for (const k of marks) {
        const [x, y] = [z.x + z.w * (z.flow.x ? k : 0.5), z.y + z.h * (z.flow.y ? k : 0.5)];
        assert.ok(!obstacles.some((o) => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h), `${id}/${z.kind}`);
      }
    }
  }
});

test('見取り図：札の枠がどんな形でも、図の全体を見せる（枠に合わせて切らない）', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const rules = [...css.matchAll(/([^{}]*\.stage canvas[^{}]*)\{([^}]*)\}/g)].map((m) => m[2]);
  assert.ok(rules.some((r) => /object-fit:\s*contain/.test(r)));
  assert.ok(!rules.some((r) => /object-fit:\s*(cover|fill|none)/.test(r)));
  assert.match(css, /#stages \.card \{[^}]*grid-template-rows: minmax\(0, 2fr\) minmax\(0, 3fr\)/); // 説明文が長くても、枠が札の外へのびない
});

test('AIの色違い：約半分は「いつもの」色で出てくる', () => {
  const rng = createRng(9);
  const n = Array.from({ length: 1000 }, () => randomLook('puko', rng).skin).filter((s) => s === 'normal').length;
  assert.ok(n > 550 && n < 700, `${n}`);
});
