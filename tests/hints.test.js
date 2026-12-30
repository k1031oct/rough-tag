// 操作の案内：実際の割り当てと一致し、その画面で使える操作だけを、最後に使った物の言い方で出す
import test from 'node:test';
import assert from 'node:assert/strict';
import { FLIP, PAD, PAD_KEY, PLAY } from '../src/view/gamepad.js';
import { KEYS } from '../src/view/input.js';
import { PLAY_KEYS, START, badgeOf, lastUsed, menuHints, playHints } from '../src/view/hints.js';

const HOWS = ['keys', 'mouse', 'touch', 'pad'];
const names = (rows, what) => rows.find(([, w]) => w === what)?.[0];

test('案内：遊んでいる間のキーとボタンの名前が、実際の割り当てと一致する', () => {
  const code = { Shift: 'ShiftLeft', Space: 'Space', Enter: 'Enter' };
  for (const [act, key] of Object.entries(PLAY_KEYS)) {
    assert.equal(KEYS[code[key] ?? `Key${key}`], act, act);
    assert.ok(PLAY[PAD[badgeOf('pad', act).toUpperCase()]].includes(act), act);
    if (PAD_KEY[act]) assert.equal(badgeOf('pad', act), PAD_KEY[act]); // 画面下の札とも同じ名前
    assert.equal(badgeOf('touch', act), '');
  }
  assert.deepEqual([KEYS.KeyC, KEYS.KeyV, KEYS.KeyW, KEYS.ArrowUp], ['lookL', 'lookR', 'up', 'up']);
  assert.deepEqual(names(playHints('pad'), 'dash'), ['LT']);
  assert.deepEqual(names(playHints('pad'), 'pause'), ['Menu']);
  assert.deepEqual(names(playHints('keys'), 'camera'), ['C', 'V']);
  assert.deepEqual(names(playHints('mouse'), 'camera'), ['mouse']);
});

test('案内：場外では、使えないダッシュ・ジャンプ・エモートを出さず、「次へ」を出す', () => {
  for (const how of ['keys', 'mouse', 'pad']) {
    assert.deepEqual(playHints(how, true).map(([, w]) => w), ['move', 'aim', 'next', 'pause']);
    assert.ok(!names(playHints(how), 'next'));
  }
  assert.deepEqual(playHints('touch', true).map(([, w]) => w), ['aim']);
});

test('案内：メニューでは、その画面でできることだけを出す。画面と分類の切り替えはコントローラーだけ', () => {
  const all = { move: true, back: 'back', page: true, part: 'shelf', scroll: true, full: true };
  assert.deepEqual(menuHints('pad', all), [[['lstick'], 'pick'], [['A'], 'ok'], [['B'], 'back'], [['LB', 'RB'], 'page'], [['LT', 'RT'], 'shelf'], [['rstick'], 'scroll']]);
  assert.deepEqual(names(menuHints('pad', all), 'page').map((k) => FLIP[PAD[k]]), [['page', -1], ['page', 1]]);
  for (const how of ['keys', 'mouse', 'touch']) for (const what of ['page', 'shelf']) assert.ok(!names(menuHints(how, all), what), `${how}: ${what}`);
  assert.deepEqual(HOWS.map((how) => names(menuHints(how, all), 'full')?.[0]), ['F11', 'F11', undefined, undefined]);
  for (const how of HOWS) assert.deepEqual(menuHints(how, {}).map(([, w]) => w), ['ok']);
});

test('案内：キャラ選びでは、コントローラーのときだけ LB・RB でキャラが替わることを出す', () => {
  const can = { move: true, back: 'back', char: true };
  assert.deepEqual(menuHints('pad', can), [[['lstick'], 'pick'], [['A'], 'ok'], [['B'], 'back'], [['LB', 'RB'], 'char']]);
  for (const how of ['keys', 'mouse', 'touch']) assert.ok(!names(menuHints(how, can), 'char'), how);
});

test('案内：最後に使った物に切り替わり、遊んでいる間にキーとマウスを同時に使ってもちらつかない', () => {
  let now = START;
  const use = (...a) => { now = lastUsed(now, ...a); return [now.menu, now.play]; };
  assert.deepEqual(use('keys', false, 'Enter'), ['keys', 'mouse']); // Enter で始めても、遊ぶ案内はマウス併用から
  assert.equal(use('keys', true, 'KeyW')[1], 'mouse');
  assert.equal(use('mouse', true)[1], 'mouse');
  assert.equal(use('keys', true, 'ShiftLeft')[1], 'mouse');
  assert.equal(use('keys', true, 'KeyZ')[1], 'keys');
  assert.equal(use('keys', true, 'Space')[1], 'keys');
  assert.deepEqual(use('pad', true), ['pad', 'pad']);
  assert.deepEqual(use('keys', true, 'KeyW'), ['keys', 'mouse']);
  assert.deepEqual(use('touch', true), ['touch', 'touch']);
  assert.deepEqual(use('mouse'), ['mouse', 'mouse']);
});

test('案内：文言が日英ともそろっている', async () => {
  const old = globalThis.location;
  const caps = /^(lstick|rstick|click|tap|wheel|swipe|mouse|tapDash)$/;
  try {
    for (const lang of ['ja', 'en']) {
      globalThis.location = { search: `?lang=${lang}` };
      const { T } = await import(`../src/view/strings.js?hints-${lang}`);
      const menus = ['back', 'quit', 'resume'].flatMap((back) => ['shelf', 'level', 'group', 'guide'].flatMap((part) => HOWS.flatMap((how) => menuHints(how, { move: true, back, page: true, char: true, part, scroll: true, full: true }))));
      for (const [keys, what] of [...menus, ...HOWS.flatMap((how) => [...playHints(how), ...playHints(how, true)])]) {
        assert.ok(T.hints[what], `${lang}: ${what}`);
        for (const k of keys) assert.ok(T.hintKeys[k] || !caps.test(k) && /^[A-Z←]/.test(k), `${lang}: ${k}`);
      }
    }
  } finally {
    globalThis.location = old;
  }
});
