// ショップの品ぞろえ、購入、装備。画面や保存の仕組みには依存しない。値段と効果はすべて仮（REPORT.md に一覧あり）
//
// 状態 state は保存データの一部：{ points, owned: { 'skill/breath': true, … }, equip: { skills: [], taunt, express } }
// 関数は state を書き換えず、変わる部分だけを返す（できないときは null）。

// perks: 試合中の倍率（logic/config.js の NO_PERKS） / gains: ポイントの倍率（economy.js の payout）
export const SKILLS = [
  { id: 'breath', icon: '💨', price: 300, perks: { regen: 1.5 }, name: { ja: '深呼吸', en: 'Deep Breath' }, note: { ja: 'スタミナの回復が1.5倍になる。', en: 'Stamina recovers 1.5 times as fast.' } },
  { id: 'legs', icon: '👟', price: 400, perks: { dash: 0.7 }, name: { ja: '軽い足', en: 'Light Feet' }, note: { ja: 'ダッシュのスタミナ消費が3割減る。', en: 'Dashing costs 30% less stamina.' } },
  { id: 'sleeves', icon: '🧼', price: 500, perks: { zone: 1.4 }, name: { ja: 'つるつる', en: 'Slippery' }, note: { ja: 'つかまれたとき、緑の帯が1.4倍に広がる。', en: 'The green zone is 1.4 times as wide when you are grabbed.' } },
  { id: 'alibi', icon: '😇', price: 400, perks: { decay: 2 }, name: { ja: '知らん顔', en: 'Poker Face' }, note: { ja: '悪名の減る速さが2倍になる。', en: 'Infamy fades twice as fast.' } },
  { id: 'actor', icon: '🎭', price: 300, gains: { taunt: 1.5 }, name: { ja: 'あおり上手', en: 'Showoff' }, note: { ja: 'あおりのポイントが1.5倍になる。', en: 'Taunts pay 1.5 times the points.' } },
  { id: 'medal', icon: '🏅', price: 400, gains: { clear: 1.5 }, name: { ja: 'ごほうび上手', en: 'Teacher’s Pet' }, note: { ja: '星と、逃げ切り・全員捕獲のポイントが1.5倍になる。', en: 'Stars and cleared rounds pay 1.5 times the points.' } },
  { id: 'purse', icon: '💰', price: 600, gains: { all: 1.25 }, name: { ja: 'がまぐち', en: 'Fat Purse' }, note: { ja: '1プレイのポイントの合計が25%増える。', en: 'Earn 25% more points in total.' } },
];
export const SKILL_SLOTS = 2;

// kind: taunt（あおり。反則で、ポイントになる） / express（それ以外。ルールには影響しない）
// 値段0は最初から持っている。season: シーズン報酬だけで手に入る。姿勢は view/emotes.js
export const EMOTES = [
  { id: 'tongue', kind: 'taunt', icon: '😜', price: 0, name: { ja: 'あっかんべー', en: 'Nyah-nyah' }, line: { ja: 'べーっ！', en: 'Nyah!' } },
  { id: 'butt', kind: 'taunt', icon: '🍑', price: 150, name: { ja: 'おしりふりふり', en: 'Tail Wiggle' }, line: { ja: 'ほれほれ〜', en: 'Neener!' } },
  { id: 'clap', kind: 'taunt', icon: '👏', price: 200, name: { ja: '手の鳴る方へ', en: 'Slow Clap' }, line: { ja: '鬼さんこちら！', en: 'Over here!' } },
  { id: 'nap', kind: 'taunt', icon: '💤', price: 300, name: { ja: '余裕のうたた寝', en: 'Fake Nap' }, line: { ja: 'ふわぁ……', en: 'Yaaawn...' } },
  { id: 'spin', kind: 'taunt', icon: '🌀', price: null, season: true, name: { ja: 'くるくるポーズ', en: 'Victory Spin' }, line: { ja: '見て見て〜！', en: 'Look at me!' } },
  { id: 'wave', kind: 'express', icon: '👋', price: 0, name: { ja: '手をふる', en: 'Wave' }, line: { ja: 'おーい！', en: 'Hey!' } },
  { id: 'bow', kind: 'express', icon: '🙇', price: 100, name: { ja: 'おじぎ', en: 'Bow' }, line: { ja: 'どうも', en: 'Thank you' } },
  { id: 'dance', kind: 'express', icon: '🎵', price: 150, name: { ja: 'おどる', en: 'Dance' }, line: { ja: '♪', en: '♪' } },
  { id: 'cry', kind: 'express', icon: '😭', price: 200, name: { ja: 'うそ泣き', en: 'Fake Tears' }, line: { ja: 'えーん', en: 'Waaah' } },
  { id: 'cheer', kind: 'express', icon: '🎆', price: null, season: true, name: { ja: 'おまつりばんざい', en: 'Festival Cheer' }, line: { ja: 'わっしょい！', en: 'Hooray!' } },
];
// 棚：画面の並びと同じ
export const SHELVES = { skill: SKILLS, taunt: EMOTES.filter((e) => e.kind === 'taunt'), express: EMOTES.filter((e) => e.kind === 'express') };
const isEmote = (shelf) => shelf !== 'skill';
export const keyOf = (shelf, id) => `${isEmote(shelf) ? 'emote' : 'skill'}/${id}`;
export const emoteOf = (id) => EMOTES.find((e) => e.id === id);
export const itemOf = (shelf, id) => SHELVES[shelf].find((o) => o.id === id);

export const owns = (state, shelf, id) => {
  const item = itemOf(shelf, id);
  return Boolean(item) && (item.price === 0 || state.owned[keyOf(shelf, id)] === true);
};
export const equipped = (state, shelf, id) => (isEmote(shelf) ? state.equip[shelf] === id : state.equip.skills.includes(id));

export function buy(state, shelf, id) {
  const item = itemOf(shelf, id);
  if (!item || !(item.price > 0) || owns(state, shelf, id) || state.points < item.price) return null;
  return { points: state.points - item.price, owned: { ...state.owned, [keyOf(shelf, id)]: true } };
}

// 品物1つの、いまの扱い。status: on 装備中 / have 入手済み / season シーズン報酬 / buy 買える / short 足りない
// left: 買ったあとの残高（足りないときは負） / swap: 装備すると外れるスキル
export function offer(state, shelf, id) {
  const { price, season } = itemOf(shelf, id);
  const left = state.points - (price ?? 0);
  const status = equipped(state, shelf, id) ? 'on' : owns(state, shelf, id) ? 'have' : season ? 'season' : left < 0 ? 'short' : 'buy';
  const full = !isEmote(shelf) && status !== 'on' && state.equip.skills.length >= SKILL_SLOTS;
  return { status, left, swap: full ? state.equip.skills[0] : null };
}

// スキルは付け外し。枠がいっぱいなら、先に付けた方と入れ替える。エモートは種類ごとに必ず1つ
export function equip(state, shelf, id) {
  if (!owns(state, shelf, id)) return null;
  if (isEmote(shelf)) return { equip: { ...state.equip, [shelf]: id } };
  const { skills } = state.equip;
  return { equip: { ...state.equip, skills: skills.includes(id) ? skills.filter((s) => s !== id) : [...skills, id].slice(-SKILL_SLOTS) } };
}

// 保存データを使える形に直す。持っていない物や、なくなった物の装備は外す
export function cleanEquip(state) {
  const e = state.equip ?? {};
  const list = Array.isArray(e.skills) ? [...new Set(e.skills)] : [];
  const emote = (shelf) => (owns(state, shelf, e[shelf]) ? e[shelf] : SHELVES[shelf][0].id);
  return { skills: list.filter((id) => owns(state, 'skill', id)).slice(-SKILL_SLOTS), taunt: emote('taunt'), express: emote('express') };
}

// 装備中のスキルの倍率をまとめる
const collect = (state, field) => state.equip.skills.reduce((all, id) => {
  for (const [k, v] of Object.entries(itemOf('skill', id)?.[field] ?? {})) all[k] = (all[k] ?? 1) * v;
  return all;
}, {});
export const perksOf = (state) => collect(state, 'perks');
export const gainsOf = (state) => collect(state, 'gains');
