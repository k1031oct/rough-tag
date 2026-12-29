// メニュー画面の舞台転換：段取り（stagehands.js）と、部品の受け渡し（shift.js）
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { CREW, FLAT, IN, LEAVE, ORDER, OUT, PIECES, PLACED, arriving, bearer, carry, castCrew, heading, isShift, leaving, pushed, turnBack, turnIn } from '../src/view/stagehands.js';
import { createShift } from '../src/view/shift.js';
import { CHARACTER_IDS } from '../src/logic/characters.js';

const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const DT = 1 / 120;
const times = (end) => Array.from({ length: Math.ceil(end / DT) + 1 }, (_, i) => Math.min(end, i * DT));

test('舞台転換：動きは定位置で始まり定位置で終わり、途中で飛ばない。全体で1秒以内', () => {
  const at = { side: -1, far: 400, down: -60, size: 110, wide: 300, alone: true };
  assert.deepEqual([leaving(0).k, leaving(0).g], [0, 0]);
  assert.equal(leaving(OUT).k, 1);
  assert.equal(arriving(0).k, 1);
  for (const [f, end] of [[leaving, OUT], [arriving, LEAVE]]) {
    let was = null;
    for (const t of times(end)) {
      const now = carry(f(t), { ...at, clock: t });
      for (const v of Object.values(now)) assert.ok(Number.isFinite(v));
      if (was) assert.ok(Math.abs(now.x - was.x) < 45 && Math.abs(now.y - was.y) < 25 && Math.abs(now.tilt - was.tilt) < 3, `t=${t}`);
      was = now;
    }
  }
  const done = carry(arriving(IN), { ...at, clock: 1.3 });
  for (const v of Object.values(done)) assert.ok(Math.abs(v) < 0.01, '据わった後にずれが残る');
  assert.ok(OUT + LEAVE < 1 && FLAT < 1);
});

test('舞台転換：重さが伝わる。持ち上げで踏んばり、行き過ぎて戻り、置いた瞬間に沈む', () => {
  assert.ok(times(0.12).some((t) => leaving(t).strain > 0.9));
  assert.ok(times(0.06).some((t) => leaving(t).g < -0.05), '持ち上げる前に、かがむ');
  assert.ok(times(PLACED).some((t) => arriving(t).k < -0.02));
  assert.equal(arriving(PLACED).drop, 1);
  const p = leaving(0.25);
  const pair = [0, 1].map((i) => bearer(p, i, 2, { phase: 'out', side: -1, wide: 300, size: 110, clock: 0.25, far: 400, t: 0.25 }));
  assert.equal(pair[0].stride, pair[1].stride, '2体の足並みがそろう');
  assert.ok(pair[0].x < pair[1].x && pair.every((b) => b.act === 'haul' && b.moving && b.face.x < 0));
});

test('舞台転換：背景は後戻りせず、よいしょと3回に分けて進む', () => {
  let was = 0;
  const speed = [];
  for (const t of times(FLAT)) { const { k } = pushed(t); assert.ok(k >= was - 1e-9); speed.push(k - was); was = k; }
  assert.equal(pushed(FLAT).k, 1);
  const tops = speed.filter((v, i) => i > 0 && i < speed.length - 1 && v > speed[i - 1] && v >= speed[i + 1]).length;
  assert.ok(tops >= 2, `${tops}`);
});

test('舞台転換：引き返すときは、同じ場所から向きを変える', () => {
  for (const k of [0.05, 0.3, 0.7, 0.95]) {
    assert.ok(Math.abs(leaving(turnBack(k)).k - k) < 0.01);
    assert.ok(Math.abs(arriving(turnIn(k)).k - k) < 0.04);
  }
});

test('舞台転換：運び手は主役以外の仲間で、持ち場は重ならず、場面ごとに替わる', () => {
  for (const hero of CHARACTER_IDS) {
    const lists = [0, 1, 2].map((n) => Object.values(castCrew(hero, n)).flat());
    for (const ids of lists) {
      assert.ok(!ids.includes(hero));
      assert.equal(new Set(ids).size, ids.length);
    }
    assert.notDeepEqual(lists[0], lists[1]);
  }
});

test('舞台転換：メニュー同士だけが対象で、部品はすべて画面にある', () => {
  assert.ok(isShift('shop', 'custom') && isShift('title', 'mode'));
  for (const s of ['play', 'pause', 'bye', 'nogl']) assert.ok(!isShift(s, 'title') && !isShift('ready', s), s);
  assert.deepEqual([...ORDER].sort(), Object.keys(PIECES).sort());
  assert.deepEqual([heading('shop', 'custom'), heading('custom', 'shop')], [1, -1]);
  for (const [name, slots] of Object.entries(PIECES)) {
    const body = html.split(`<section id="${name}"`)[1].split('</section>')[0];
    for (const s of Object.values(slots).flat()) {
      const key = s.startsWith('#') ? `id="${s.slice(1)}"` : s.startsWith('[') ? s.slice(1, -1).replace(/=(.*)/, '="$1"') : s.includes(':') ? 'class="card" disabled' : new RegExp(`class="[^"]*\\b${s.slice(1)}\\b`);
      assert.ok(typeof key === 'string' ? body.includes(key) : key.test(body), `${name} ${s}`);
    }
  }
});

// ---- 画面の代わり
function fakeStage(calm = false) {
  const sections = Object.fromEntries(Object.entries(PIECES).map(([name, slots]) => {
    const parts = {};
    for (const [slot, list] of Object.entries(slots)) for (const s of list) {
      const box = slot === 'L' ? [20, 60, 280, 400] : slot === 'R' ? [660, 200, 280, 300] : [0, 440, 960, 74];
      parts[s] = { style: {}, offsetHeight: box[3], getBoundingClientRect: () => ({ left: box[0], right: box[0] + box[2], bottom: box[1] + box[3] }) };
    }
    const names = new Set();
    return [name, { parts, inert: false, querySelector: (s) => parts[s], classList: { add: (...n) => n.forEach((x) => names.add(x)), remove: (...n) => n.forEach((x) => names.delete(x)), contains: (n) => names.has(n) } }];
  }));
  globalThis.getComputedStyle = () => ({ rotate: 'none' });
  const shift = createShift({ section: (n) => sections[n], room: () => ({ w: 960, h: 540, floor: 512 }), calm: () => calm });
  const tidy = (now) => {
    assert.ok(!shift.busy);
    for (const [name, s] of Object.entries(sections)) {
      assert.ok(!s.inert && !s.classList.contains('leaving') && !s.classList.contains('shifting'), name);
      for (const [k, e] of Object.entries(s.parts)) assert.ok(!e.style.transform && !e.style.visibility && !e.style.transition, `${now}: ${name} ${k}`);
    }
  };
  return { shift, sections, tidy, xOf: (e) => Number(/translate\(([-\d.]+)px/.exec(e.style.transform)?.[1] ?? 0) };
}

test('舞台転換：次の画面はすぐ操作でき、前の画面は押せない。終わると跡が残らない', () => {
  const { shift, sections, tidy, xOf } = fakeStage();
  assert.equal(shift.go('shop', 'season', 'pyoko'), 1);
  assert.ok(sections.shop.inert && sections.shop.classList.contains('leaving') && !sections.season.inert);
  assert.ok(Math.abs(xOf(sections.season.parts['.list'])) > 280, '次の物は袖にいる');
  shift.still(() => assert.equal(sections.season.parts['.list'].style.transform, '', '測る間は、据わったときの位置'));
  let spent = 0;
  let most = 0;
  while (shift.busy) {
    most = Math.max(most, new Set(shift.update(1 / 60).map((h) => h.id)).size);
    assert.ok((spent += 1 / 60) < 1.1, '長すぎる');
  }
  assert.equal(most, CREW.L + CREW.R + CREW.B);
  tidy('season');
});

test('舞台転換：続けて切り替えても、すばやく往復しても、物が飛ばず、最後は片付く', () => {
  const names = Object.keys(PIECES);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 150; run++) {
    const { shift, sections, tidy, xOf } = fakeStage();
    let before = null;
    let now = names[Math.floor(rnd() * names.length)];
    for (let n = 0; n < 6; n++) {
      const next = before && rnd() < 0.5 ? before : names[Math.floor(rnd() * names.length)];
      if (next === now) continue;
      const e = sections[now].parts[Object.values(PIECES[now])[0][0]];
      const shown = !e.style.visibility;
      const x = xOf(e);
      shift.go(now, next, 'pyoko');
      if (shown && sections[now].classList.contains('leaving') && !e.style.visibility) assert.ok(Math.abs(xOf(e) - x) < 1, `切り替えた瞬間に飛んだ ${now}→${next} ${x} ${xOf(e)}`);
      assert.ok(!sections[next].inert && !sections[next].classList.contains('leaving'));
      before = now;
      now = next;
      for (let i = Math.floor(rnd() * 40); i > 0; i--) shift.update(1 / 60);
      if (rnd() < 0.3) shift.hurry();
    }
    for (let i = 0; i < 90; i++) shift.update(1 / 60);
    tidy(now);
  }
});

test('舞台転換：「視差効果を減らす」設定と、プレイ画面との行き来では動かさない', () => {
  const quiet = fakeStage(true);
  assert.equal(quiet.shift.go('shop', 'season', 'pyoko'), 0);
  quiet.tidy('season');
  const { shift, tidy } = fakeStage();
  shift.go('char', 'ready', 'pyoko');
  shift.update(1 / 60);
  assert.equal(shift.go('ready', 'play', 'pyoko'), 0, '運んでいる途中で始めたら、すぐ片付ける');
  tidy('play');
});
