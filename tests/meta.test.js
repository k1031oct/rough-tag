// あおり・スキル（ロジック）と、ポイント・ショップ・シーズン（src/meta）
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createWorld, getPlayer, step, STEP } from '../src/logic/world.js';
import { EMOTE_TIME, FOULS, NO_PERKS, SPEC, TUNE } from '../src/logic/config.js';
import { CHARACTER_IDS } from '../src/logic/characters.js';
import { canFoul, disable, useFoul } from '../src/logic/fouls.js';
import { evaluate } from '../src/logic/match.js';
import { SCHOOLYARD } from '../src/logic/stages.js';
import { REWARD, payout } from '../src/meta/economy.js';
import { EMOTES, SHELVES, SKILLS, SKILL_SLOTS, SKIN_GOODS, buy, cleanEquip, equip, equipped, gainsOf, keyOf, owns, perksOf } from '../src/meta/shop.js';
import { FULL, SEASON, TRACK, advance, current, daysLeft, levelOf, rewardKey, seasonAt, xpFor } from '../src/meta/season.js';
import { SKINS, skinOf, unlocked } from '../src/view/cosmetics.js';
import { EMOTE_POSES } from '../src/view/emotes.js';

const idle = { x: 0, y: 0 };
const T = FOULS.taunt;

// 障害物なし・AI停止・ホー先生はよそ見の場。プレイヤー(500,400)と相手(500+gap,400)
function arena({ mode = 'run', gap = 100, seen = false, perks, obstacles = [], zones = [] } = {}) {
  const w = createWorld({ seed: 1, mode, perks, stage: { ...SCHOOLYARD, obstacles, zones, patrol: [[500, 300], [501, 300]] } });
  w.phase = 'play';
  const me = getPlayer(w);
  const foe = w.actors.find((a) => (mode === 'oni' ? a.role === 'runner' : a.role === 'oni'));
  w.actors.forEach((a, i) => {
    a.x = 60 + i * 40;
    a.y = 90;
    if (a.brain) a.brain.think = Infinity;
  });
  Object.assign(me, { x: 500, y: 400, face: { x: -1, y: 0 } });
  Object.assign(foe, { x: 500 + gap, y: 400 });
  w.referee.view = seen ? Math.PI / 2 : -Math.PI / 2;
  return { w, me, foe };
}
function run(w, sec, input = idle) {
  const events = [];
  for (let t = 0; t < sec - 1e-9; t += STEP) {
    step(w, input);
    events.push(...w.events);
  }
  return events;
}
const paid = (events) => events.filter((e) => e.type === 'taunt' && e.paid).length;

test('あおり：相手の近くで見られずにやり切ると成功。星の材料とスコアには数えない', () => {
  for (const mode of ['run', 'oni']) {
    const { w, me } = arena({ mode });
    step(w, { ...idle, foul: 'taunt' });
    assert.equal(me.motion?.kind, 'taunt');
    assert.ok(me.face.x > 0.99, '相手の方を向く');
    const events = run(w, T.time - 0.1, { x: 1, y: 0 });
    assert.equal(paid(events), 0, '途中ではまだ入らない');
    assert.ok(Math.abs(me.x - 500) < 1, 'やり切るまで動けない');
    assert.equal(paid(run(w, 0.2)), 1);
    assert.deepEqual([me.stats.taunts, me.stats.fouls, me.stats.unseenFouls, me.infamy], [1, 0, 0, 0]);
    assert.ok(me.stamina < SPEC.staminaMax && me.cooldown.taunt > 0);
  }
});

test('あおり：見られると悪名だけが付き、ポイントにはならない', () => {
  const { w, me } = arena({ seen: true });
  step(w, { ...idle, foul: 'taunt' });
  assert.equal(paid(run(w, 1)), 0);
  assert.equal(me.infamy, T.infamy);
  assert.equal(me.stats.taunts, 0);
});

test('あおり：途中から見られても、ポイントにならない', () => {
  const { w, me } = arena();
  step(w, { ...idle, foul: 'taunt' });
  run(w, 0.3);
  w.referee.view = Math.PI / 2;
  assert.equal(paid(run(w, 1)), 0);
  assert.ok(me.infamy > 0);
});

test('あおり：遠い・壁ごし・茂みごしの相手には効かない。高さの違いは問わない', () => {
  const wall = { kind: 'shed', x: 540, y: 340, w: 20, h: 120, tall: true };
  const bush = { kind: 'bush', x: 530, y: 350, w: 40, h: 100 };
  for (const o of [{ gap: T.range + 5 }, { obstacles: [wall] }, { zones: [bush] }]) {
    const { w, me } = arena(o);
    step(w, { ...idle, foul: 'taunt' });
    assert.equal(paid(run(w, 1)), 0);
    assert.equal(me.stats.taunts, 0);
    assert.ok(me.stamina < SPEC.staminaMax, '空振りでもスタミナは減る');
  }
  const { w, foe } = arena();
  foe.z = 60;
  step(w, { ...idle, foul: 'taunt' });
  foe.z = 60;
  assert.equal(paid(run(w, 1)), 1);
});

test('あおり：途中で殴られる・つかまると失敗する。無敵にはならない', () => {
  const a = arena({ gap: 50 });
  assert.ok(useFoul(a.w, a.me, 'taunt'));
  assert.ok(useFoul(a.w, a.foe, 'taunt'), 'ルール上はだれでも使える');
  disable(a.w, a.foe, 'stun', 0.1);
  assert.equal(a.foe.motion, null);
  assert.equal(a.foe.stats.taunts, 0);
  const b = arena({ gap: 60 });
  b.foe.stamina = 100;
  step(b.w, { ...idle, foul: 'taunt' });
  Object.assign(b.foe, { x: b.me.x + 20 });
  step(b.w, idle);
  assert.equal(b.w.grab?.preyId, b.me.id);
  assert.equal(b.me.motion, null);
  assert.equal(b.me.stats.taunts, 0);
  const c = arena({ gap: 50 });
  assert.ok(useFoul(c.w, c.me, 'taunt'));
  c.foe.role = 'runner';
  c.foe.face = { x: -1, y: 0 };
  assert.ok(useFoul(c.w, c.foe, 'punch'));
  assert.equal(c.me.lock?.kind, 'stun', 'あおっている間も殴られる');
});

test('あおり：1ラウンドでポイントになるのは上限まで', () => {
  const { w, me } = arena();
  let n = 0;
  for (let i = 0; i < T.max + 3; i++) {
    me.stamina = 100;
    me.cooldown = {};
    w.referee.view = -Math.PI / 2; // 先生は時間がたつと、こちらを向く
    step(w, { ...idle, foul: 'taunt' });
    n += paid(run(w, 0.8));
  }
  assert.equal(n, T.max);
  assert.equal(me.stats.taunts, T.max);
  assert.equal(w.result, null);
  w.timeLeft = 0.01;
  step(w, idle);
  assert.equal(w.result.taunts, T.max, 'ラウンドの結果に残る');
});

test('あおり：立ち止まった場所が水たまりや踏切板でも、滑ったり跳んだりしない', () => {
  for (const zone of [{ kind: 'puddle', x: 500, y: 400, rx: 60, ry: 60 }, { kind: 'spring', x: 460, y: 360, w: 80, h: 80 }]) {
    const { w, me } = arena({ zones: [zone] });
    step(w, idle);
    assert.equal(me.zone, zone.kind);
    step(w, { ...idle, foul: 'taunt' });
    assert.equal(paid(run(w, 1)), 1, zone.kind);
  }
});

test('エモート：反則ではなく、何も消費しない。動くとやめる', () => {
  const { w, me } = arena({ seen: true });
  step(w, { ...idle, emote: true });
  assert.ok(w.events.some((e) => e.type === 'emote' && e.id === me.id));
  assert.equal(me.emote, EMOTE_TIME);
  run(w, 0.5);
  assert.ok(me.emote > 0);
  assert.deepEqual([me.stamina, me.infamy, me.stats.taunts, me.lock, me.motion], [100, 0, 0, null, null]);
  step(w, { x: 1, y: 0 });
  assert.equal(me.emote, 0);
  step(w, { x: 1, y: 0, emote: true });
  assert.equal(me.emote, 0, '走りながらはできない');
});

test('スキル：回復・ダッシュ・悪名・あがきの倍率が、プレイヤーだけに効く', () => {
  const after = (perks, set, sec, input) => {
    const { w, me } = arena({ perks, gap: 300 });
    Object.assign(me, set);
    run(w, sec, input);
    return me;
  };
  const gain = (perks) => after(perks, { stamina: 20 }, 1).stamina - 20;
  assert.ok(Math.abs(gain({ regen: 1.25 }) / gain() - 1.25) < 1e-6);
  const cost = (perks) => 100 - after(perks, {}, 0.5, { x: -1, y: 0, dash: true }).stamina;
  assert.ok(Math.abs(cost({ dash: 0.85 }) / cost() - 0.85) < 1e-6);
  const fade = (perks) => 40 - after(perks, { infamy: 40 }, 1).infamy;
  assert.ok(Math.abs(fade({ decay: 1.5 }) / fade() - 1.5) < 1e-6);
  const width = (perks) => {
    const { w } = arena({ perks, gap: 20 });
    step(w, idle);
    return w.grab.width;
  };
  assert.ok(Math.abs(width({ zone: 1.2 }) / width() - 1.2) < 1e-6);
  const w = createWorld({ seed: 1, perks: { regen: 9 } });
  for (const a of w.actors) assert.equal(a.perks.regen, a.isPlayer ? 9 : 1);
});

test('スキルとエモート：定義がそろっている（倍率の名前、姿勢、日英の文言、最初から持つ物）', () => {
  const ids = [...SKILLS, ...EMOTES].map((o) => o.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of SKILLS) {
    assert.ok(s.price > 0 && s.name.ja && s.name.en && s.note.ja && s.note.en, s.id);
    assert.notEqual(Boolean(s.perks), Boolean(s.gains), s.id);
    for (const k of Object.keys(s.perks ?? {})) assert.ok(k in NO_PERKS, `${s.id}/${k}`);
    for (const k of Object.keys(s.gains ?? {})) assert.ok(['clear', 'score', 'taunt', 'trick', 'all'].includes(k), `${s.id}/${k}`);
  }
  assert.ok(SKILLS.some((s) => s.perks) && SKILLS.some((s) => s.gains), '両方の系統がある');
  assert.deepEqual(Object.keys(EMOTE_POSES).sort(), EMOTES.map((e) => e.id).sort());
  for (const e of EMOTES) {
    assert.ok(e.name.ja && e.name.en && e.line.ja && e.line.en, e.id);
    for (let t = 0; t < 4; t += 0.1) {
      const p = {};
      EMOTE_POSES[e.id].pose(p, { t });
      assert.ok(Object.values(p).flat().every(Number.isFinite), e.id);
    }
  }
  for (const shelf of ['taunt', 'express']) {
    assert.equal(SHELVES[shelf][0].price, 0, '最初の1つは無料');
    assert.ok(SHELVES[shelf].filter((e) => e.price > 0).length >= 2, '買える物がある');
  }
});

test('ポイント：クリア報酬・スコア換算・あおりの合計に、スキルの倍率がかかる', () => {
  const e = { stars: 3, won: 2, score: 437, taunts: 4 };
  const plain = payout(e);
  assert.deepEqual(plain, { clear: 140, score: 43, taunt: 40, trick: 0, bonus: 0, total: 223 });
  assert.equal(payout(e, { clear: 1.5 }).total, 293);
  assert.equal(payout(e, { taunt: 1.5 }).total, 243);
  assert.deepEqual([payout(e, { all: 1.25 }).total, payout(e, { all: 1.25 }).bonus], [279, 56]);
  const f = { ...e, tricks: 30 };
  assert.equal(payout(f, { trick: 1.5 }).trick, 45);
  assert.equal(payout(f, { score: 1.5 }).score, 65); // 43 × 1.5 = 64.5 の四捨五入
  assert.deepEqual([payout(f, { taunt: 1.25, trick: 1.25 }).taunt, payout(f, { taunt: 1.25, trick: 1.25 }).trick], [50, 38]);
  assert.ok(payout({ stars: 1, won: 0, score: 0, taunts: 0 }).total === REWARD.stars[0], '負けても0にはならない');
  const round = { outcome: 'escaped', caught: 0, runners: 5, survived: 90, timeLeft: 0, fouls: 0, unseenFouls: 0, penalties: 0 };
  const [a, b] = [0, 5].map((taunts) => evaluate({ mode: 'run', results: [{ ...round, taunts }, round, round] }));
  assert.deepEqual([a.stars, a.score, a.taunts, b.taunts], [b.stars, b.score, 0, 5]);
});

const fresh = (points = 0) => ({ points, owned: {}, equip: cleanEquip({ owned: {} }), season: null });

test('ショップ：足りない・持っている・売り物でない物は買えない。買うと残高が減る', () => {
  const s = fresh(350);
  assert.equal(buy(s, 'skill', 'legs'), null, '足りない');
  assert.equal(buy(s, 'taunt', 'spin'), null, 'シーズン報酬は買えない');
  assert.equal(buy(s, 'taunt', 'tongue'), null, '最初から持っている');
  assert.equal(buy(s, 'skill', 'なし'), null);
  const next = { ...s, ...buy(s, 'skill', 'breath') };
  assert.equal(next.points, 50);
  assert.ok(owns(next, 'skill', 'breath') && !owns(s, 'skill', 'breath'), '元の状態は変えない');
  assert.equal(buy({ ...next, points: 999 }, 'skill', 'breath'), null, '二重に買えない');
});

test('装備：スキルは2つまでで付け外しでき、エモートは種類ごとに1つ。持っていない物は付けられない', () => {
  let s = { ...fresh(), owned: Object.fromEntries([...SKILLS.map((o) => keyOf('skill', o.id)), 'emote/butt'].map((k) => [k, true])) };
  const put = (shelf, id) => { s = { ...s, ...equip(s, shelf, id) }; };
  put('skill', 'breath');
  put('skill', 'purse');
  assert.deepEqual([perksOf(s), gainsOf(s)], [{ regen: 1.5 }, { all: 1.25 }]);
  put('skill', 'legs');
  assert.deepEqual(s.equip.skills, ['purse', 'legs'], '先に付けた方と入れ替わる');
  assert.equal(s.equip.skills.length, SKILL_SLOTS);
  put('skill', 'legs');
  assert.deepEqual(s.equip.skills, ['purse']);
  put('taunt', 'butt');
  assert.ok(equipped(s, 'taunt', 'butt') && equipped(s, 'express', 'wave'));
  assert.equal(equip(s, 'taunt', 'nap'), null);
  assert.equal(equip(s, 'express', 'butt'), null, 'あおりは、エモートの枠に入らない');
});

test('保存データ：壊れた装備は直し、以前の保存は残高だけ0に戻して引き継ぐ', async () => {
  const none = { skills: [], taunt: 'tongue', express: 'wave' };
  for (const bad of [undefined, null, 7, { skills: 'x', taunt: 'gone' }, { skills: ['breath', 'constructor'], taunt: 'nap', express: 'butt' }]) {
    assert.deepEqual(cleanEquip({ owned: {}, equip: bad }), none);
  }
  assert.deepEqual(cleanEquip({ owned: { 'skill/legs': true }, equip: { skills: ['legs', 'legs', 'purse'] } }).skills, ['legs']);
  const had = globalThis.localStorage;
  const box = {};
  globalThis.localStorage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
  const open = async (data, n) => {
    box['rough-tag/v1'] = data;
    return import(`../src/view/save.js?${n}`);
  };
  try {
    const old = await open(JSON.stringify({ points: 1234, best: { 'run/pyoko': { points: 500, stars: 2 } }, looks: { pyoko: { skin: 'mint' } } }), 'old');
    assert.deepEqual([old.save.points, old.save.owned, old.save.equip, old.save.season], [0, {}, none, null], '旧換算の残高は0に戻す');
    assert.deepEqual([old.save.best['run/pyoko'].points, old.save.looks.pyoko.skin], [500, 'mint'], '記録と見た目は残る');
    assert.equal(old.record('run', 'pyoko', { score: 400, stars: 3, won: 1 }, { points: 1300 }), false);
    assert.equal(old.record('run', 'pyoko', { score: 600, stars: 3, won: 1 }, { points: 1400, owned: { 'skill/legs': true } }), true);
    const again = await open(box['rough-tag/v1'], 'again');
    assert.deepEqual([again.save.points, again.save.best['run/pyoko'].points, again.save.owned], [1400, 600, { 'skill/legs': true }], '移行は1回だけ');
    // 番号が付く前の版でショップを使った保存：旧換算の残高が混ざっているので0にし、持ち物とシーズンは残す
    const mixed = await open(JSON.stringify({ points: 5000, owned: { 'skill/legs': true }, equip: { ...none, skills: ['legs'] }, season: { no: 1, xp: 60 } }), 'mixed');
    assert.deepEqual([mixed.save.points, mixed.save.owned, mixed.save.equip.skills, mixed.save.season], [0, { 'skill/legs': true }, ['legs'], { no: 1, xp: 60 }]);
    mixed.remember({ volume: 1 });
    mixed.remember({ points: 80 });
    assert.equal((await open(box['rough-tag/v1'], 'mixed2')).save.points, 80, '直したあとに稼いだ分は消えない');
    const broken = await open(JSON.stringify({ format: 2, points: -5, owned: 3, equip: [], season: { no: 'x', xp: null } }), 'broken');
    assert.deepEqual([broken.save.points, broken.save.owned, broken.save.equip, broken.save.season], [0, {}, none, null]);
    assert.equal((await open('{', 'junk')).save.points, 0);
  } finally {
    globalThis.localStorage = had;
  }
});

const DAY = 864e5;
test('シーズン：56日ごとに切り替わり、残り日数が1〜56に収まる', () => {
  assert.deepEqual([0, 55.9, 56, 112].map((d) => seasonAt(SEASON.start + d * DAY)), [1, 1, 2, 3]);
  assert.equal(seasonAt(0), 1, '時計が古くても1より前にはならない');
  for (let d = 0; d < 120; d += 0.5) assert.ok(daysLeft(SEASON.start + d * DAY) >= 1 && daysLeft(SEASON.start + d * DAY) <= SEASON.days);
  assert.equal(daysLeft(SEASON.start), SEASON.days);
  assert.equal(daysLeft(SEASON.start + 55.5 * DAY), 1);
});

test('シーズン：遊ぶたびに進み、全段階の報酬が1回ずつ自動で届く。終わったら増えない', () => {
  const now = SEASON.start + DAY;
  let s = fresh();
  const got = [];
  let plays = 0;
  while (current(s, now).xp < FULL) {
    const r = advance(s, 1, now);
    s = { ...s, ...r.change };
    got.push(...r.gained);
    plays++;
  }
  assert.equal(plays, Math.ceil(FULL / xpFor(1)));
  assert.deepEqual(got.map((g) => g.level), TRACK.map((_, i) => i + 1));
  assert.equal(s.points, TRACK.reduce((n, r) => n + (r.points ?? 0), 0));
  for (const r of TRACK) if (rewardKey(r)) assert.equal(s.owned[rewardKey(r)], true);
  assert.ok(owns(s, 'taunt', 'spin') && owns(s, 'express', 'cheer'), 'エモートはすぐ使える');
  const more = advance(s, 3, now);
  assert.deepEqual([more.gained, more.xp, more.change.points], [[], 0, s.points]);
  assert.ok(xpFor(3) > xpFor(1) && xpFor(1) > 0);
});

test('シーズン：次のシーズンは0から。持ち物は残り、同じ報酬はポイントに替わる', () => {
  const s = { ...fresh(10), owned: { 'skin/pyoko/matsuri': true }, season: { no: 1, xp: SEASON.step * 2 - 1 } };
  const later = SEASON.start + SEASON.days * DAY;
  assert.deepEqual(current(s, later), { no: 2, xp: 0 });
  const next = advance(s, 1, later);
  assert.deepEqual([next.change.season.xp, next.change.owned], [xpFor(1), s.owned]);
  const same = advance(s, 1, SEASON.start);
  assert.deepEqual([same.gained[0].points, same.change.points], [SEASON.again, 10 + SEASON.again]);
  assert.equal(levelOf(FULL * 9), TRACK.length);
});

test('シーズン報酬：スキンは全キャラに2つずつあり、手に入れるまで選べない。売り物とは重ならない', () => {
  const skins = TRACK.filter((r) => r.skin).map((r) => r.skin);
  assert.deepEqual(skins.map((k) => k.split('/')[0]).sort(), [...CHARACTER_IDS, ...CHARACTER_IDS].sort());
  const locked = CHARACTER_IDS.flatMap((id) => SKINS[id].filter((s) => s.season).map((s) => `${id}/${s.id}`));
  assert.deepEqual([...skins].sort(), locked.sort());
  for (const k of skins) {
    const [id, skin] = k.split('/');
    const s = skinOf(id, { skin });
    assert.equal(s.id, skin);
    assert.ok(!unlocked(id, s, {}) && unlocked(id, s, { [`skin/${k}`]: true }) && unlocked(id, SKINS[id][0], {}));
  }
  assert.deepEqual(TRACK.filter((r) => r.emote).map((r) => r.emote).sort(), EMOTES.filter((e) => e.season).map((e) => e.id).sort());
});

test('課金なし：ポイントを増やすのはプレイの結果とシーズン報酬だけで、通信や決済の呼び出しがない', () => {
  for (const dir of ['../src/meta/', '../src/view/', '../src/logic/']) {
    const at = new URL(dir, import.meta.url);
    for (const f of readdirSync(at)) assert.doesNotMatch(readFileSync(new URL(f, at), 'utf8'), /\bfetch\(|XMLHttpRequest|WebSocket|PaymentRequest|sendBeacon/, f);
  }
});

test('あおりの時間は、AIの鬼が歩いて来られる距離とつり合う（端なら逃げ切れ、近すぎるとつかまる）', () => {
  assert.ok(T.range - TUNE.oniSpeed * T.time > TUNE.tagRange, '射程の端なら、歩きの鬼には間に合わない');
  assert.ok(T.range * 0.8 - TUNE.oniSpeed * TUNE.dashMul * T.time < TUNE.tagRange, '近くでは、走ってくる鬼につかまる');
});

test('売っているスキン：各キャラに2つ。買うとそのキャラだけが着替え、アクセサリーと装備はそのまま', () => {
  const forSale = CHARACTER_IDS.flatMap((id) => SKINS[id].filter((s) => s.shop).map((s) => `${id}/${s.id}`));
  assert.deepEqual(SKIN_GOODS.map((o) => o.id).sort(), forSale.sort(), '着せ替えの定義と品ぞろえが一致する');
  for (const id of CHARACTER_IDS) assert.equal(SKIN_GOODS.filter((o) => o.id.startsWith(`${id}/`)).length, 2, id);
  for (const { id, price } of SKIN_GOODS) {
    assert.ok(price > 0 && !TRACK.some((r) => r.skin === id), 'シーズン報酬とは重ならない');
    const [who, skin] = id.split('/');
    const s = { ...fresh(price), looks: { [who]: { skin: 'normal', accessory: 'cap' }, other: { skin: 'x' } } };
    assert.ok(!unlocked(who, skinOf(who, { skin }), s.owned) && !owns(s, 'skin', id) && equip(s, 'skin', id) === null);
    const got = { ...s, ...buy(s, 'skin', id) };
    assert.deepEqual([got.points, got.owned], [0, { [`skin/${id}`]: true }]);
    assert.ok(unlocked(who, skinOf(who, { skin }), got.owned) && !equipped(got, 'skin', id));
    const on = { ...got, ...equip(got, 'skin', id) };
    assert.deepEqual(on.looks, { [who]: { skin, accessory: 'cap' }, other: { skin: 'x' } });
    assert.ok(equipped(on, 'skin', id));
    assert.deepEqual([on.equip, cleanEquip(on)], [s.equip, s.equip], 'スキルとエモートの枠は使わない');
  }
});

test('スキル：身軽・じたばた・受け身・長ぐつは、プレイヤーだけの倍率として効く', () => {
  const jumpCost = (perks) => { const { w, me } = arena({ perks, gap: 300 }); step(w, { ...idle, jump: true }); return 100 - me.stamina; };
  assert.ok(jumpCost({ hop: 0.5 }) < jumpCost() - 3);
  const free = (perks) => { // 掴まれて、毎秒5回の連打で抜けるまで
    const { w, me, foe } = arena({ perks, gap: 30 });
    w.noTagBack = 9; w.lastOniId = me.id;
    foe.face = { x: -1, y: 0 };
    assert.ok(useFoul(w, foe, 'seize'));
    let t = 0;
    for (; me.lock?.kind === 'seized' && t < 5; t += STEP) step(w, { ...idle, press: Math.round(t / STEP) % 12 === 0 });
    return t;
  };
  assert.ok(free({ mash: 1.5 }) < free() - 0.1);
  const down = (perks) => { const { w, me } = arena({ perks, gap: 300 }); disable(w, me, 'fall', 1.3); let t = 0; for (; me.lock; t += STEP) step(w, idle); return t; };
  assert.ok(Math.abs(down({ rise: 1.3 }) - 1) < 0.04 && Math.abs(down() - 1.3) < 0.04);
  const wade = (perks) => { const { w, me } = arena({ perks, gap: 300, zones: [{ kind: 'pond', x: 500, y: 400, rx: 300, ry: 100 }] }); step(w, idle); const x = me.x; run(w, 0.5, { x: 1, y: 0 }); return (me.x - x) / 0.5 / TUNE.runnerSpeed; };
  assert.ok(Math.abs(wade() - 0.55) < 0.02 && Math.abs(wade({ mire: 0.5 }) - 0.775) < 0.02);
});
