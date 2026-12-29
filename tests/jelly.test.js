// ぐにゃぐにゃの動きと、当たった瞬間のスロー、メニューの場所
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SLOW, bump, createSlow, pull, sink, slump, spring, weight, windup } from '../src/view/jelly.js';

const run = (sec, step, dt = 1 / 60) => Array.from({ length: Math.round(sec / dt) }, () => step(dt));

test('ばね：行き過ぎてから目標に落ち着く。コマ落ちしても暴れず、時間が止まれば動かない', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 30, 0.1]) {
    const s = spring();
    const xs = run(3, (d) => pull(s, 1, 19, 0.4, d), dt);
    if (dt < 0.05) assert.ok(Math.max(...xs) > 1.1, `行き過ぎがない dt=${dt}`);
    assert.ok(Math.max(...xs) < 1.6 && Math.min(...xs) > -0.1);
    assert.ok(Math.abs(xs.at(-1) - 1) < 0.01);
    const was = { ...s };
    pull(s, 5, 19, 0.4, 0);
    assert.deepEqual(s, was);
  }
});

test('体重移動：走り出しは後ろへ残り、止まると前へつんのめり、どちらもやがて消える', () => {
  const s = spring();
  const start = run(1.5, (dt) => weight(s, 1, dt));
  assert.ok(start[0] < -0.4 && Math.abs(start.at(-1)) < 0.02);
  const stop = run(1.5, (dt) => weight(s, 0, dt));
  assert.ok(stop[0] > 0.4 && Math.abs(stop.at(-1)) < 0.02);
});

test('沈み込み：強い衝撃ほど深く沈み、つぶれすぎず、1.5秒以内に元へ戻る', () => {
  const deepest = [0.12, 0.3, 0.45, 3].map((power) => {
    const s = spring();
    bump(s, power);
    const xs = run(1.5, (dt) => sink(s, dt));
    assert.ok(Math.abs(xs.at(-1)) < 0.03, `${power}: ${xs.at(-1)}`);
    return Math.max(...xs);
  });
  assert.ok(deepest[0] > 0.05 && deepest[0] < deepest[1] && deepest[1] < deepest[2] && deepest[3] <= 0.42);
});

test('溜めは一瞬で消え、気絶は立った姿から座り込む', () => {
  assert.equal(windup(0), 1);
  assert.equal(windup(0.1), 0);
  assert.ok(slump(0) === 0 && slump(0.3) > 0.9 && slump(2) === 1);
});

test('スロー：当たった瞬間だけ遅くなって普通に戻る。続けて当てても、間を空ける', () => {
  const slow = createSlow();
  assert.equal(slow.scale(1 / 60), 1);
  slow.hit();
  const rates = run(0.6, (dt) => slow.scale(dt));
  assert.equal(rates[0], SLOW.rate);
  assert.equal(rates.at(-1), 1);
  assert.ok(rates.every((v, i) => v >= SLOW.rate && v <= 1 && (i === 0 || v >= rates[i - 1])));
  const lost = rates.reduce((n, v) => n + (1 - v) / 60, 0);
  assert.ok(lost > 0.1 && lost < 0.3, `遅れは合計${lost.toFixed(2)}秒`);
  slow.hit();
  assert.equal(slow.scale(1 / 60), 1, '間を空けずに当てても、遅くならない');
  run(SLOW.gap, (dt) => slow.scale(dt));
  slow.hit();
  assert.equal(slow.scale(0), SLOW.rate);
});

test('動きの表現は表示だけ：ロジックは jelly.js を使わない', () => {
  for (const f of ['world', 'fouls', 'seize', 'terrain', 'ai', 'grab']) assert.doesNotMatch(readFileSync(new URL(`../src/logic/${f}.js`, import.meta.url), 'utf8'), /view\//);
});

test('メニューの場所：3ページとキャラ選びに場所があり、看板の文字は日英の両方にある', async () => {
  const old = globalThis.location;
  try {
    for (const lang of ['ja', 'en']) {
      globalThis.location = { search: `?lang=${lang}` };
      const { T } = await import(`../src/view/strings.js?places-${lang}`);
      const { PLACES } = await import('../src/view/places.js');
      const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
      const used = [...main.match(/PLACE_OF = \{([^}]+)\}/)[1].matchAll(/(\w+): '(\w+)'/g)];
      assert.deepEqual(used.map((m) => m[1]), ['shop', 'season', 'custom']);
      for (const [, , place] of used) assert.ok(place in PLACES && T.signs[place], `${lang}/${place}`);
      assert.equal(new Set(used.map((m) => m[2])).size, 3, '3ページとも違う場所');
    }
  } finally {
    globalThis.location = old;
  }
});
