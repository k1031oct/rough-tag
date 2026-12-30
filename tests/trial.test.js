// 体験版：制限の中身、1ラウンドで終わること、星の基準、音量・言語・カメラの感度だけを保存すること、通常版に影響しないこと。
// 体験版だけの差し替え（tools/build.mjs）を通した物を、実際に動かして確かめる
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bundle, page } from '../tools/build.mjs';
import * as normal from '../src/edition.js';
import * as trial from '../src/edition.trial.js';
import { SCORE, SPEC } from '../src/logic/config.js';
import { CHARACTER_IDS } from '../src/logic/characters.js';
import { STAGES } from '../src/logic/stages.js';
import { createMatch, endRound, evaluate, isMatchOver, startRound } from '../src/logic/match.js';
import { STEP, step } from '../src/logic/world.js';
import { createRng } from '../src/logic/rng.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const load = async (entry, options) => import(`data:text/javascript,${encodeURIComponent(`${await bundle(entry, { format: 'esm', ...options })}\n// ${Math.random()}`)}`);
// 画面のない環境で、URL と保存先だけを用意して動かす
async function within(globals, run) {
  const had = Object.fromEntries(Object.keys(globals).map((k) => [k, globalThis[k]]));
  Object.assign(globalThis, globals);
  try { return await run(); } finally { Object.assign(globalThis, had); }
}
function shelf(data) {
  const calls = [];
  return { calls, getItem: (k) => { calls.push(['get', k]); return data; }, setItem: (k, v) => { calls.push(['set', k, v]); } };
}
function playAll(match) {
  let rounds = 0;
  while (!isMatchOver(match)) {
    const w = startRound(match);
    while (w.phase !== 'over') step(w, { x: 0, y: 0, dash: false, foul: null }, STEP);
    endRound(match, w.result);
    rounds++;
  }
  return rounds;
}

test('体験版：選べるのは、にげろ・3体・校庭だけで、1ラウンド', () => {
  assert.equal(trial.TRIAL, true);
  assert.deepEqual(trial.LIMIT, { modes: ['run'], characters: ['pyoko', 'dogu', 'wafuru'], stages: ['schoolyard'], rounds: 1, stars: { star2: 2, star3: 4 } });
  assert.ok(trial.LIMIT.characters.every((id) => CHARACTER_IDS.includes(id)));
  assert.ok(trial.LIMIT.stages.every((id) => STAGES[id]));
  assert.ok(read('../src/index.html').includes('data-mode="run"'));
  assert.deepEqual(Object.keys(normal).sort(), Object.keys(trial).sort(), '差し替えられるよう、2つの版の名前をそろえる');
});

test('体験版：1ラウンドで終わる。通常版は3ラウンドのまま。どちらも同じ展開で、相手は6体の中から出る', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const make = (rounds) => createMatch({ mode: 'run', playerId: 'pyoko', rounds, rng: createRng(seed) });
    const [one, three] = [make(trial.LIMIT.rounds), make(undefined)];
    assert.deepEqual(one.cast, three.cast);
    assert.equal(one.cast.length, 6);
    assert.deepEqual([startRound(make(1)).rounds, startRound(make(undefined)).rounds], [1, SPEC.rounds], '画面の「ラウンド 1 / n」');
    assert.equal(playAll(one), 1);
    assert.equal(playAll(three), SPEC.rounds);
    assert.deepEqual(one.results[0], three.results[0], '1ラウンド目の中身は、通常版とまったく同じ');
    assert.ok([1, 2, 3].includes(evaluate(one, trial.LIMIT.stars).stars));
  }
});

test('体験版：反則なしで逃げ切れば星2。つかまると星3には届かない。通常版の星の基準は変わらない', () => {
  const result = (o) => ({ outcome: 'escaped', fouls: 0, unseenFouls: 0, penalties: 0, caught: 0, survived: 90, timeLeft: 0, ...o });
  const stars = (marks, ...results) => evaluate({ mode: 'run', results: results.map(result) }, marks).stars;
  const demo = (o) => stars(trial.LIMIT.stars, o);
  const caught = { outcome: 'caught', survived: 30 };
  assert.equal(demo({}), 2);
  assert.equal(demo({ penalties: 1 }), 1);
  assert.equal(demo({ fouls: 3, unseenFouls: 3 }), 2);
  assert.equal(demo({ fouls: 4, unseenFouls: 4 }), 3);
  assert.equal(demo(caught), 1);
  assert.equal(demo({ ...caught, fouls: 3, unseenFouls: 3 }), 1);
  assert.equal(demo({ ...caught, fouls: 99, unseenFouls: 99 }), 2);
  assert.deepEqual([SCORE.star2, SCORE.star3], [3, 5.5]);
  assert.deepEqual([stars(undefined, {}), stars(undefined, {}, {}, caught), stars(undefined, {}, {}, {})], [1, 2, 3], '通常版');
  assert.match(read('../src/main.js'), /evaluate\(match, TRIAL \? LIMIT\.stars : undefined\)/);
});

test('体験版：ポイント・記録・選んだキャラは端末に書かず、通常版の保存も読まない。通常版は今までどおり保存する', async () => {
  const mine = JSON.stringify({ format: 2, points: 900, lastChar: 'kuroe', lastStage: 'pool', cleared: { run: true } });
  for (const isTrial of [true, false]) {
    const localStorage = shelf(mine);
    await within({ localStorage }, async () => {
      const { save, remember, record } = await load('src/view/save.js', { trial: isTrial });
      assert.deepEqual([save.points, save.lastChar, save.lastStage], isTrial ? [0, 'pyoko', 'schoolyard'] : [900, 'kuroe', 'pool']);
      remember({ lastChar: 'dogu' });
      record('run', 'dogu', { score: 10, stars: 1, won: 1 }, { points: 5 });
      assert.equal(save.lastChar, 'dogu', '遊んでいる間は、選んだキャラを覚えている');
    });
    assert.deepEqual(localStorage.calls.map(([k]) => k), isTrial ? ['get'] : ['get', 'set', 'set']);
    assert.ok(localStorage.calls.every(([, k]) => k === (isTrial ? 'rough-tag/trial' : 'rough-tag/v1')), '保存の場所は版ごとに分ける');
  }
});

test('体験版：音量・言語・カメラの感度だけは残り、開き直すと戻る。壊れた値や、使えない保存先でも始められる', async () => {
  const open = (localStorage, run = (m) => m.save) => within({ localStorage }, async () => run(await load('src/view/save.js', { trial: true })));
  const first = shelf(null);
  await open(first, ({ save, remember, record }) => {
    assert.deepEqual([save.volume, save.lang, save.sense], [3, null, 2]);
    remember({ lastChar: 'dogu' });
    remember({ sense: 4 });
    record('run', 'dogu', { score: 10, stars: 2, won: 1 }, { points: 5 });
    remember({ volume: 0 });
    remember({ lang: 'en' });
  });
  const written = first.calls.filter(([k]) => k === 'set').map(([, , v]) => JSON.parse(v));
  assert.deepEqual(written, [{ volume: 3, lang: null, sense: 4 }, { volume: 0, lang: null, sense: 4 }, { volume: 0, lang: 'en', sense: 4 }], 'ほかの物は混ざらない');
  const again = await open(shelf(JSON.stringify({ ...written[2], points: 900, lastChar: 'kuroe', owned: { 'skill/medal': true } })));
  assert.deepEqual([again.volume, again.lang, again.sense, again.points, again.lastChar, again.owned], [0, 'en', 4, 0, 'pyoko', {}]);
  const before = await open(shelf('{"volume":1,"lang":"ja"}'));
  assert.deepEqual([before.volume, before.lang, before.sense], [1, 'ja', 2], '感度のない前の保存も、そのまま使える');
  for (const bad of ['{', 'null', '{"volume":9,"lang":"xx","sense":5}']) {
    const s = await open(shelf(bad));
    assert.deepEqual([s.volume, s.lang, s.sense], [3, null, 2], bad);
  }
  const shut = () => { throw new Error('denied'); };
  await open({ getItem: shut, setItem: shut }, ({ save, remember }) => { remember({ volume: 1 }); assert.equal(save.volume, 1); });
});

test('体験版：差し替える文言が日英ともそろい、「保存されています」とは書かない。通常版の文言は変わらない', async () => {
  assert.deepEqual(Object.keys(trial.WORDS.ja).sort(), Object.keys(trial.WORDS.en).sort());
  for (const lang of ['ja', 'en']) {
    await within({ location: { search: `?lang=${lang}` } }, async () => {
      const [t, n] = await Promise.all([true, false].map((v) => load('src/view/strings.js', { trial: v })));
      for (const [k, v] of Object.entries(trial.WORDS[lang])) assert.equal(t.T[k], v);
      assert.deepEqual(Object.keys(n.T).filter((k) => t.T[k] === undefined), []);
      assert.equal(n.T.trial, undefined);
      assert.match(n.T.runNote, /3/);
      assert.doesNotMatch(`${t.T.sureNote}${t.T.byeNote}`, /保存されています|is saved/);
      assert.match(t.T.trial, lang === 'ja' ? /^体験版$/ : /^Demo$/);
    });
  }
});

test('体験版：画面の部品。選べない物は押せなくし、ポイントとシーズンの計算を通らない', () => {
  const main = read('../src/main.js');
  assert.match(main, /if \(TRIAL\) \{[\s\S]*?id: 'trialMark', textContent: T\.trial[\s\S]*?\$\$\('#toShop, #toSeason, #dress'\)\) lock\(b\)[\s\S]*?locked\('modes', b\.dataset\.mode\)/);
  assert.match(main, /function lock\(b\) \{\s*b\.disabled = true;/);
  for (const kind of ['stages', 'characters']) assert.match(main, new RegExp(`if \\(TRIAL && locked\\('${kind}', \\w+\\)\\)`), kind);
  assert.match(main, /const lastChar = \(\) => \(PLAYABLE\.includes/);
  assert.match(main, /beside\(PLAYABLE, lastChar\(\), by\)/, 'LB・RB でも、選べないキャラへは移らない');
  assert.match(main, /!TRIAL && advance\(/);
  assert.match(main, /!TRIAL && record\(/);
  assert.ok(!main.includes('SPEC.rounds'), 'ラウンド数は、いま遊んでいるプレイの値を使う');
});

test('配布物：dist の2つは今のソースから作った物で、体験版の印は体験版だけに入る', async () => {
  const [full, demo] = await Promise.all([page(), page({ trial: true })]);
  assert.ok(read('../dist/index.html') === full, 'npm run build をやり直す');
  assert.ok(read('../dist/trial/index.html') === demo, 'npm run build:trial をやり直す');
  assert.ok(demo.includes('体験版') && demo.includes('製品版'));
  assert.ok(!full.includes('体験版') && !full.includes('製品版'));
  assert.ok(demo.startsWith(full.slice(0, full.indexOf('</style>'))), '通常版の見た目に、足すだけ');
});
