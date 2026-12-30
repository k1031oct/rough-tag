// ショップ・シーズン・カスタマイズの3ページ：画面に出す状態の計算、窓へのキャラの収まり、文言と骨組み
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { EMOTES, SHELVES, SKILLS, buy, cleanEquip, equip, offer } from '../src/meta/shop.js';
import { FULL, SEASON, TRACK, ahead, daysLeft, endOf, seasonAt, xpFor } from '../src/meta/season.js';
import { createCamera } from '../src/view/camera.js';
import { SCHOOLYARD } from '../src/logic/stages.js';
import { WORDS } from '../src/edition.trial.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const fresh = (points = 0, ids = [], skills = []) => {
  const s = { points, owned: Object.fromEntries(ids.map((id) => [id, true])) };
  return { ...s, equip: cleanEquip({ ...s, equip: { skills } }) };
};

test('ショップの表示：買える・足りない・入手済み・装備中・シーズン報酬を見分け、実際の購入と一致する', () => {
  const s = fresh(400, ['skill/breath', 'emote/butt'], ['breath']);
  const of = (shelf, id) => offer(s, shelf, id);
  assert.deepEqual(of('skill', 'breath'), { status: 'on', left: 100, swap: null });
  assert.deepEqual(of('skill', 'legs'), { status: 'buy', left: 0, swap: null }, 'ちょうどの残高でも買える');
  assert.deepEqual([of('skill', 'sleeves').status, of('skill', 'sleeves').left], ['short', -100]);
  assert.deepEqual([of('taunt', 'butt').status, of('taunt', 'tongue').status, of('taunt', 'spin').status], ['have', 'on', 'season']);
  for (const points of [0, 299, 300, 9999]) {
    const now = fresh(points, ['skill/legs']);
    for (const shelf of Object.keys(SHELVES)) {
      for (const o of SHELVES[shelf]) {
        const { status, left } = offer(now, shelf, o.id);
        const bought = buy(now, shelf, o.id);
        assert.equal(status === 'buy', bought !== null, `${shelf}/${o.id} ${points}`);
        if (bought) assert.equal(left, bought.points);
      }
    }
  }
});

test('ショップの表示：枠がいっぱいのときに「入れ替わる」と出すスキルは、実際に外れるスキル', () => {
  const s = fresh(9999, ['skill/breath', 'skill/legs', 'skill/purse'], ['breath', 'legs']);
  const { swap, status } = offer(s, 'skill', 'purse');
  assert.deepEqual([swap, status], ['breath', 'have']);
  assert.ok(!equip(s, 'skill', 'purse').equip.skills.includes(swap));
  assert.equal(offer(s, 'skill', 'legs').swap, null, '外すときは入れ替わらない');
  assert.equal(offer(s, 'taunt', 'tongue').swap, null);
});

test('シーズンの表示：次の報酬までのシールとプレイ回数、終わりの日時', () => {
  for (let xp = 0; xp < FULL; xp += 10) {
    const { left, plays: [few, many] } = ahead(xp);
    assert.ok(left > 0 && left <= SEASON.step && (xp + left) % SEASON.step === 0);
    assert.ok(few >= 1 && few <= many);
    assert.ok(few * xpFor(3) >= left && (few - 1) * xpFor(3) < left);
    assert.ok(many * xpFor(1) >= left && (many - 1) * xpFor(1) < left);
  }
  assert.equal(ahead(FULL), null);
  for (const day of [0, 20.5, 55.9, 56, 100]) {
    const now = SEASON.start + day * 864e5;
    assert.equal(seasonAt(endOf(now)), seasonAt(now) + 1);
    assert.equal(seasonAt(endOf(now) - 1), seasonAt(now));
    assert.equal(Math.ceil((endOf(now) - now) / 864e5), daysLeft(now));
  }
});

test('3ページの窓：画面の形が変わっても、キャラの全身が窓の中に収まる', () => {
  for (const [aspect, box] of [[16 / 9, { x: 0.61, y: 0.09, w: 0.39, h: 0.62 }], [740 / 360, { x: 0.61, y: 0.13, w: 0.39, h: 0.48 }], [4 / 3, { x: 0.61, y: 0.09, w: 0.39, h: 0.65 }], [2.4, { x: 0.61, y: 0.12, w: 0.39, h: 0.4 }]]) {
    const eye = createCamera(SCHOOLYARD.bounds);
    eye.resize(aspect);
    eye.home(290, 480, box);
    for (const dx of [-42, 42]) {
      for (const h of [0, 98]) {
        const p = new THREE.Vector3(290 + dx, h, 480).project(eye.camera);
        const [x, y] = [(p.x + 1) / 2, (1 - p.y) / 2];
        assert.ok(x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h, `比率${aspect.toFixed(2)} (${x.toFixed(2)}, ${y.toFixed(2)})`);
      }
    }
  }
});

test('3ページの骨組みがそろい、画面が使う文言は日英の両方にある', async () => {
  const html = read('../src/index.html');
  for (const id of ['shop', 'season', 'custom']) {
    const page = html.split(`<section id="${id}"`)[1].split('</section>')[0];
    for (const part of ['<header>', 'class="list"', 'class="look"', 'class="detail"', 'deal']) assert.ok(page.includes(part), `${id}: ${part}`);
  }
  const extra = ['trial', 'fullOnly', 'notSaved', 'trialEnd']; // 体験版だけに足す文言
  assert.ok(extra.every((k) => k in WORDS.ja && k in WORDS.en));
  const used = new Set([...read('../src/main.js').matchAll(/\bT\.(\w+)/g), ...html.matchAll(/data-t="(\w+)"/g)].map((m) => m[1]));
  const old = globalThis.location;
  try {
    for (const lang of ['ja', 'en']) {
      globalThis.location = { search: `?lang=${lang}` };
      const { T } = await import(`../src/view/strings.js?pages-${lang}`);
      for (const k of used) if (!extra.includes(k)) assert.ok(k in T, `${lang}: ${k}`);
      for (const k of ['perks', 'gains']) assert.ok(T.skillKinds[k] && SKILLS.some((s) => s[k]));
    }
  } finally {
    globalThis.location = old;
  }
  assert.ok(TRACK.filter((r) => r.emote).every((r) => EMOTES.find((e) => e.id === r.emote).season));
});

test('ステージ選び：指した札が反って左右へ広がっても、余白の中に収まる（横に送る帯が出ない）', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const pick = (re) => Number(css.match(re)[1]);
  const [side, eye, bow] = [pick(/#stages \{ --side: (\d+)px/), pick(/--eye: (\d+)vw/) / 100, (pick(/#stages \.card \{ --bow: (\d+)deg/) * Math.PI) / 180];
  assert.match(css, /#stage \.list > #stages \{[^}]*padding-inline: max\(var\(--side\), 1vw\); overflow-x: hidden;/);
  for (const [w, h] of [[960, 600], [1280, 720], [1366, 768], [1920, 1080], [2560, 1440], [3840, 2160]]) {
    const near = (h / 5) * Math.sin(bow * 1.25); // 札は5枚。反りは、勢いで1.25倍まで行き過ぎる
    const grow = ((w * 0.5) / 2) * (near / (w * eye - near)); // 一覧の幅は、画面の半分まで
    assert.ok(grow <= Math.max(side, w * 0.01), `${w}x${h}: ${grow}`);
  }
});
