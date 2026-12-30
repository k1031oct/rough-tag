// 画面の端に小さく出す、操作の案内。いまの画面で本当に使える操作だけを、最後に使った物（キーボード / マウス / タッチ / コントローラー）の言い方で並べる。
// ここは「何を出すか」を決めるだけ。メニューは main.js（#hints）、遊んでいる間は hud.js が描く。
import { FLIP, PAD, PLAY } from './gamepad.js';

// コントローラーのボタンは Xbox の名前にそろえる（REPORT.md の Q61）。割り当て表から引くので、案内だけがずれることはない
const PAD_NAMES = Object.fromEntries(Object.entries(PAD).map(([name, i]) => [i, { VIEW: 'View', MENU: 'Menu' }[name] ?? name]));
const padFor = (act) => PAD_NAMES[Object.keys(PLAY).find((i) => PLAY[i].includes(act))];
const flipFor = (what) => Object.keys(FLIP).filter((i) => FLIP[i][0] === what).sort((a, b) => FLIP[a][1] - FLIP[b][1]).map((i) => PAD_NAMES[i]);

// 遊んでいる間のキー。[マウス併用, キーボードだけ] で違う物は2つ書く
export const PLAY_KEYS = { foul0: 'Z', foul1: 'X', foul2: 'Q', special: 'E', taunt: 'F', seize: 'G', emote: 'R', dash: 'Shift', jump: 'Space', skip: 'Enter' };
const ARROWS = '← ↑ ↓ →';

// 最後に使った物。menu: メニューの案内 / play: 遊んでいる間の案内。
// 遊んでいる間はキーボードとマウスを同時に使うので、どのキーでも切り替えると案内がちらつく。
// マウスの代わりになるキー（Z・X・C・V・矢印）を使ったときだけ、キーボードだけの案内にする
export const START = { menu: 'keys', play: 'mouse' };
const SOLO = /^(Key[ZXCV]|Arrow\w+)$/;
export function lastUsed(now, by, playing = false, code = '') {
  if (by === 'pad' || by === 'touch') return { menu: by, play: by };
  const both = now.play === 'mouse' || now.play === 'keys' ? now.play : 'mouse';
  return { menu: by, play: !playing ? both : by === 'mouse' ? 'mouse' : SOLO.test(code) ? 'keys' : both };
}

// メニュー。can: その画面でできること（main.js が、実際の処理と同じ物から調べて渡す）
// 戻り値は [[キーの名前…], 働き] の並び。名前と働きの文言は strings.js の hintKeys / hints
export function menuHints(how, can) {
  const at = (o) => o[how] ?? [];
  const rows = [
    [can.move && at({ keys: [ARROWS], pad: ['lstick'] }), 'pick'],
    [at({ keys: ['Enter'], mouse: ['click'], touch: ['tap'], pad: ['A'] }), 'ok'],
    [can.back && at({ keys: ['Esc'], mouse: ['Esc'], pad: ['B'] }), can.back],
    [can.page && at({ pad: flipFor('page') }), 'page'],
    [can.char && at({ pad: flipFor('page') }), 'char'],
    [can.part && at({ pad: flipFor('part') }), can.part],
    [can.scroll && at({ mouse: ['wheel'], touch: ['swipe'], pad: ['rstick'] }), 'scroll'],
    [can.full && at({ keys: ['F11'], mouse: ['F11'] }), 'full'],
  ];
  return rows.filter(([keys]) => keys && keys.length);
}

// 遊んでいる間。犯則・あおり・掴むは、画面下の札（タッチではボタン）に出ているので、残りの操作だけを出す
export function playHints(how, outside = false) {
  if (how === 'touch') return outside ? [[['swipe'], 'aim']] : [[['swipe'], 'camera'], [['tapDash'], 'jump']];
  const pad = how === 'pad';
  const key = (act) => [pad ? padFor(act) : PLAY_KEYS[act]];
  return [
    [[pad ? 'lstick' : how === 'keys' ? ARROWS : 'W A S D'], 'move'],
    [pad ? ['rstick'] : how === 'keys' ? ['C', 'V'] : ['mouse'], outside ? 'aim' : 'camera'],
    ...(outside ? [[key('skip'), 'next']] : [[key('dash'), 'dash'], [key('jump'), 'jump'], [key('emote'), 'emote']]),
    [[pad ? PAD_NAMES[PAD.MENU] : 'Esc'], 'pause'],
  ];
}

// タッチのボタンに小さく添える名前。タッチの端末で、コントローラーやキーボードを使っているときだけ
export const badgeOf = (how, act) => (how === 'touch' ? '' : how === 'pad' ? padFor(act) : PLAY_KEYS[act]);
