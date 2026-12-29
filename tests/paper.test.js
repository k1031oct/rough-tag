// 紙の動き（view/sheet.js の形と、view/paper.js の段取り）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, apply, bends, flight } from '../src/view/sheet.js';
import { createPapers } from '../src/view/paper.js';

const [w, h] = [400, 340];
const kinds = Object.keys(KINDS);
const LAND = kinds.filter((k) => KINDS[k].land);
const LEAVE = kinds.filter((k) => !KINDS[k].land);
const spread = (row) => Math.max(...row) - Math.min(...row);

test('紙の動き：どれも0.55秒以内で、途中では板のように平らにならず、たわむ', () => {
  for (const kind of kinds) {
    const rows = bends(kind, 14);
    assert.ok(KINDS[kind].time <= 550, kind);
    assert.ok(rows.flat().every(Number.isFinite), kind);
    assert.ok(Math.max(...rows.map(spread)) > 0.5, `${kind} のたわみ ${Math.max(...rows.map(spread))}`);
  }
});

test('紙の動き：取れていく紙は平らから始まり、来る紙は平らに終わる。帯を減らしても同じ', () => {
  for (const bits of [6, 9, 14]) {
    for (const kind of LEAVE) {
      const { strips } = flight(kind, { w, h, out: 700, bits });
      for (const s of strips) for (const q of s.shape) apply(s.at[0], q).forEach((v, i) => assert.ok(Math.abs(v - [...q, 0][i]) < 0.5, `${kind} の始まり`));
    }
    for (const kind of LAND) {
      const { strips, cast } = flight(kind, { w, h, out: 700, bits });
      for (const s of strips) for (const q of s.shape) apply(s.at.at(-1), q).forEach((v, i) => assert.ok(Math.abs(v - [...q, 0][i]) < 0.5, `${kind} の終わり`));
      assert.ok(cast.near.at(-1) < 0.02 && cast.far.at(-1) < 0.02, `${kind} の影が残らない`);
    }
  }
});

test('紙の動き：取れていく紙は、どちらの側でも画面の外へ出て終わる', () => {
  for (const kind of ['peel', 'pull']) {
    for (const side of [1, -1]) {
      const { strips } = flight(kind, { w, h, side, out: 700 });
      const xs = strips.flatMap((s) => s.shape.map((q) => apply(s.at.at(-1), q)[0]));
      assert.ok(side > 0 ? Math.min(...xs) > 700 - w * 0.25 : Math.max(...xs) < w - 700 + w * 0.25, `${kind} ${side}`);
    }
  }
  const { strips } = flight('turn', { w, h });
  assert.ok(Math.max(...strips.flatMap((s) => s.shape.map((q) => apply(s.at.at(-1), q)[0]))) < 0, 'めくったページは綴じ目の向こうへ');
});

test('紙の動き：帯のつなぎ目は、曲がっても離れない（紙は伸び縮みしない）', () => {
  for (const kind of kinds) {
    const { strips } = flight(kind, { w, h, out: 700 });
    for (let i = 1; i < strips.length; i++) {
      const edge = strips[i].shape.filter((q) => flightEdge(strips, i, q));
      for (const q of edge) for (let f = 0; f < strips[i].at.length; f += 5) {
        const [a, b] = [apply(strips[i - 1].at[f], q), apply(strips[i].at[f], q)];
        assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.01, `${kind} 帯${i} こま${f}`);
      }
    }
  }
});
// 帯 i の角のうち、前の帯との折り目の上にある2点（平らなときの動きの差がいちばん小さい2点）
function flightEdge(strips, i, q) {
  const gap = (p) => strips[i].at.reduce((s, m, f) => { const [a, b] = [apply(strips[i - 1].at[f], p), apply(m, p)]; return s + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }, 0);
  return [...strips[i].shape].sort((a, b) => gap(a) - gap(b)).slice(0, 2).includes(q);
}

test('付箋：のりの所でもたつき、はがれた後に勢いよく離れる。角が先に浮く', () => {
  const rows = bends('peel', 14);
  const lifted = (k) => rows[Math.round(k * (rows.length - 1))].filter((a) => a > 0.25).length; // 浮いている帯の数
  assert.ok(lifted(0.3) > 0 && lifted(0.3) < 14);
  assert.ok(lifted(0.58) - lifted(0.34) <= 3, 'もたつきの間は、ほとんど進まない');
  assert.ok(KINDS.peel.fly(0.58).out === 0 && KINDS.peel.fly(0.75).z > 40, 'はがれるまで離れず、はがれたら跳ねる');
  const early = rows[Math.round(0.15 * (rows.length - 1))];
  assert.ok(early.at(-1) > early[0] + 0.1, '角が先');
});

test('影：紙が浮くほど、くっきりした影が薄れて、ぼやけた影に替わる', () => {
  const { cast } = flight('peel', { w, h, out: 700 });
  const at = (layer, k) => cast[layer][Math.round(k * (cast[layer].length - 1))];
  assert.equal(at('near', 0), 0);
  assert.ok(at('near', 0.2) > at('near', 0.8) && at('far', 0.8) > at('far', 0.1));
});

test('紙の差し替え：「視差効果を減らす」設定では、写しを作らない', () => {
  const e = { offsetParent: {}, cloneNode: () => assert.fail('写しを作った') };
  const papers = createPapers({ calm: () => true });
  papers.swap(e, 'slip', 'a', 0);
  papers.swap(e, 'slip', 'b', 1);
  assert.deepEqual(papers.leave([e]), []);
  papers.enter([], [e]);
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const quiet = [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{(.*)\}/g)].map((m) => m[1]).join('');
  for (const part of ['nav .go', '.strip', '.say', '#pause > *', '#stars .on']) assert.ok(quiet.includes(part), part);
});

test('紙の差し替え：同じ物・閉じている画面・初めて書くときは動かさない', () => {
  let shots = 0;
  const e = { offsetParent: null, getBoundingClientRect: () => { shots++; throw new Error('写した'); } };
  const papers = createPapers({ calm: () => false });
  papers.swap(e, 'turn', 'a', 0);
  papers.swap(e, 'turn', 'b', 1);
  e.offsetParent = {};
  papers.swap(e, 'turn', 'b', 1);
  assert.equal(shots, 0);
  assert.throws(() => papers.swap(e, 'turn', 'c', 2), /写した/, '変わったときは動かす');
});
