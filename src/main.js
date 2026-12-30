import { LIMIT, TRIAL } from './edition.js';
import { FOULS, ONI_FOULS, RUNNER_KIT } from './logic/config.js';
import { CHARACTERS, CHARACTER_IDS } from './logic/characters.js';
import { STAGES, STAGE_IDS } from './logic/stages.js';
import { createWorld, getPlayer, step, STEP } from './logic/world.js';
import { createMatch, endRound, evaluate, isMatchOver, startRound } from './logic/match.js';
import { createRenderer } from './view/renderer.js';
import { SENSE, createInput } from './view/input.js';
import { FLIP, PAD, PLAY, beside, createPad } from './view/gamepad.js';
import { START, badgeOf, lastUsed, menuHints } from './view/hints.js';
import { device, foulState, keysOf, slotsOf } from './view/hud.js';
import { SFX, sceneSong, unlockAudio } from './view/audio.js';
import { PERSONA } from './view/persona.js';
import { createSlow } from './view/jelly.js';
import { canFullscreen, isFullscreen, isFullscreenKey, quitApp, requestAdBreak, toggleFullscreen } from './view/platform.js';
import { ACCESSORIES, SKINS, accessoryOf, cleanLook, randomLook, skinOf, unlocked } from './view/cosmetics.js';
import { REWARD, payout } from './meta/economy.js';
import { SHELVES, SKILL_SLOTS, buy, emoteOf, equip, equipped, gainsOf, itemOf, offer, perksOf } from './meta/shop.js';
import { FULL, SEASON, TRACK, advance, ahead, current, daysLeft, endOf, levelOf, rewardKey } from './meta/season.js';
import { record, remember, save } from './view/save.js';
import { createPapers } from './view/paper.js';
import { createShift, hand } from './view/shift.js';
import { isShift } from './view/stagehands.js';
import { createScenes } from './view/scenes.js';
import { logoSvg } from './view/logo.js';
import { MAP, drawStageMap, drawStagePhoto } from './view/stageMap.js';
import { LANG, T, foulName, foulNote } from './view/strings.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)].filter((e) => !e.closest('.flying, .away')); // 動いている紙の写し（view/paper.js、view/scenes.js）は数えない
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const touch = matchMedia('(pointer: coarse)').matches;
document.documentElement.lang = LANG;
document.title = `${T.title} / ${T.subtitle}`;
document.body.classList.toggle('touch', touch);
for (const e of $$('[data-t]')) e.textContent = T[e.dataset.t];
$('#logo').innerHTML = logoSvg(T.title.split(' '));
$('#logo').setAttribute('aria-label', T.title);

// 紙のボタンの反り（style.css の --up と --hov）。数として動かせる端末でだけ、そよぎを付ける
try {
  for (const name of ['--up', '--hov']) CSS.registerProperty({ name, syntax: '<number>', inherits: false, initialValue: '0' });
  document.body.classList.add('bendy');
} catch { /* 古いブラウザでは、反りの途中が出ないだけ */ }

// 体験版（edition.trial.js）：選べない物は、見せたまま押せなくして「製品版」と書く
const locked = (kind, id) => !LIMIT[kind].includes(id);
const PLAYABLE = TRIAL ? CHARACTER_IDS.filter((id) => !locked('characters', id)) : CHARACTER_IDS;
function lock(b) {
  b.disabled = true;
  b.append(el('em', { className: 'fullOnly', textContent: T.fullOnly }));
}
if (TRIAL) {
  document.title = `${T.title} - ${T.trial}`;
  $('#title .front').append(el('p', { id: 'trialMark', textContent: T.trial }));
  for (const b of $$('#toShop, #toSeason, #dress')) lock(b);
  for (const b of $$('.modes .card')) if (locked('modes', b.dataset.mode)) { b.querySelector('em').remove(); lock(b); }
  $('#points').hidden = true;
}

const params = new URLSearchParams(location.search);
const input = createInput($('#touch'), $('main'), () => { if (state === 'play') show('pause'); });
const pad = createPad();
const papers = createPapers({ calm: () => calm.matches || shift.busy, bits: () => (renderer.info().level > 1 ? 9 : 14) }); // 重い端末では、紙を分ける帯を減らす。札を運んでいる最中は、写しの位置がずれるので動かさない
let way = 0; // L2／R2 で移るときの、紙をめくる向き（端から反対の端へ回っても、押した向きにめくれる）
let world = createWorld({ seed: 5 }); // 最初のラウンドが始まるまでの仮の場
let renderer;
try {
  // ?quality=0|1|2 で画質を固定できる（0が最高。指定なしなら実測で自動調整）
  const quality = params.has('quality') ? Number(params.get('quality')) : undefined;
  renderer = createRenderer({ view: $('#game'), hud: $('#hud'), stage: world.stage, quality });
} catch (e) {
  $('#nogl').textContent = T.noWebgl;
  document.body.dataset.state = 'nogl';
  throw e;
}

const scenes = createScenes(renderer.shoot);

// 画面の流れ：title（⇄ shop / season / custom（互いにも行き来できる）/ settings / sure（終了の確認）→ bye）→ mode → stage → char → ready ⇄ play（⇄ pause）→ final
let state = 'title';
let mode = 'run';
let match = null;
let common = null;
let last = 0;
let owed = 0;

// 画面どうしの切り替え：小さな動物たちが、前の画面のセットを運び去り、次の画面のセットを運び込む
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const floorLine = () => innerHeight - (parseFloat(getComputedStyle(document.body).getPropertyValue('--foot')) || 0) - 2;
const shift = createShift({ section: (name) => $(`#${name}`), room: () => ({ w: innerWidth, h: innerHeight, floor: floorLine() }), calm: () => calm.matches || portrait.matches });
addEventListener('resize', () => shift.clear());

function show(next, focus) {
  papers.clear();
  const was = state;
  const carried = isShift(was, next) && !calm.matches && !portrait.matches;
  if (!carried) { // プレイ画面との行き来と終了画面は、紙や写真の動き（view/scenes.js）。運んでいる途中なら、すぐ片付けてから写す
    shift.clear();
    scenes.change(was, next, $(`#${was}`), way);
  }
  state = next;
  document.body.dataset.state = next;
  input.enable(next === 'play');
  pad.settle();
  sceneSong(next);
  freeze();
  const screen = $(`#${next}`);
  if (!screen) { showHints(); return; }
  for (const box of [screen, ...screen.querySelectorAll('.leaf')]) box.scrollTop = 0;
  if (carried) renderer.shift(shift.go(was, next, lastChar(), way));
  (focus ?? screen.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
  showHints();
}

function showModes() {
  match = null;
  dress(menuLooks());
  for (const b of $$('[data-mode]:enabled')) b.querySelector('em').textContent = save.cleared[b.dataset.mode] ? `★ ${T.clearMark}` : '';
  $('#points').textContent = T.balance(save.points);
  show('mode', $(`[data-mode=${mode}]`));
  stand(lastChar());
}

// 着せ替え。姿はキャラごとに保存し、そのキャラを自分で使うときに反映する
const ownLook = (id) => {
  const look = cleanLook(id, save.looks[id]);
  return unlocked(id, skinOf(id, look), save.owned) ? look : { ...look, skin: 'normal' };
};
const lastChar = () => (PLAYABLE.includes(save.lastChar) ? save.lastChar : 'pyoko');
let looks = {};
function dress(next) {
  looks = next;
  renderer.dress(looks);
}
const menuLooks = () => Object.fromEntries(CHARACTER_IDS.map((id) => [id, ownLook(id)]));
// AIのキャラは、プレイのたびにスキンとアクセサリーを抽選する
const matchLooks = (playerId) => Object.fromEntries(CHARACTER_IDS.map((id) => [id, id === playerId ? ownLook(id) : randomLook(id)]));

// ---- 独立した3ページ（ショップ・シーズン・カスタマイズ）。どれも同じ骨組み：
// 上にホームとほかのページへの導線と残高、左に一覧と、その下に説明とボタンを1つ。右は「場所」で、キャラが大きく立つ
const PAGES = {
  shop: () => { goodId = null; showShop(); },
  season: () => showSeason(),
  custom: () => { trial = null; showCustom(); },
};
// ページごとの場所（view/places.js）：校庭の売店・廊下の掲示板・更衣室
const PLACE_OF = { shop: 'stall', season: 'board', custom: 'locker' };
// 画面の右側、キャラを立たせる窓
const windowOf = (page) => {
  const r = $(`#${page} .look`)?.getBoundingClientRect();
  return r && { x: r.left / innerWidth, y: r.top / innerHeight, w: r.width / innerWidth, h: r.height / innerHeight };
};
// いま開いている画面の窓に、キャラを大きく立たせる。開いた後に呼ぶ（窓の大きさは、表示してから決まる）
const stand = (id, hero = {}) => renderer.showHero(id, { ...hero, window: windowOf(state) });
addEventListener('resize', () => { const at = windowOf(state); if (at) renderer.reframe(at); showHints(); });

// 一覧の中のボタン。黄色（aria-pressed）は選んでいる物
function choice(className, on, kids, choose) {
  const b = el('button', { className }, ...kids);
  b.setAttribute('aria-pressed', on);
  b.onclick = choose;
  return b;
}
const sign = (textContent) => el('span', { textContent, ariaHidden: 'true' });

// 一覧の下の欄。物が変わるときは、紙ごと差し替わる。key と order は papers.swap に渡す内容。good: 状態を緑で出す / deal: ボタンの文字と働き（働きがなければ押せない）
function fillDetail(page, { key, order, art = [], what, state: now = '', good: fine = false, note = '', news = '', deal: [label, act] }) {
  papers.swap($(`#${page} .detail`), page === 'season' ? 'lift' : 'slip', key, order, { way });
  const at = (s) => $(`#${page} .detail ${s}`);
  at('.art')?.replaceChildren(...art); // 選んだ物を大きく見せる
  at('.what').textContent = what;
  at('.state').textContent = now;
  at('.state').classList.toggle('got', fine);
  at('.note').textContent = note;
  at('.news').textContent = news;
  at('.deal').textContent = label;
  at('.deal').disabled = !act;
  at('.deal').onclick = act;
}
// 開いているページを描き直したときは、一覧の位置を保ったまま、選んだ物に戻る。hero: showHero に渡す内容
function openPage(page, focus, id, hero) {
  const purse = el('b', { className: 'purse', textContent: T.balance(save.points) });
  $(`#${page} header`).replaceChildren(
    el('button', { className: 'go', textContent: T.home, onclick: () => back[page]() }),
    ...[['shop', T.shop], ['season', T.season], ['custom', T.dress]].map(([name, textContent]) => {
      const b = el('button', { className: 'go', textContent, onclick: PAGES[name] });
      if (name === page) b.setAttribute('aria-current', 'page');
      return b;
    }), purse);
  if (state !== page) show(page, focus());
  else focus()?.focus();
  if (page === 'shop') focus()?.scrollIntoView({ block: 'nearest' }); // 長い棚の途中の品を、ほかのページから開いたとき
  showHints();
  stand(id, { ...hero, place: PLACE_OF[page] });
}

// カスタマイズ：対象は選択中のキャラ。キャラ選択画面の初期位置にもなる。選んだ見た目はその場で保存する。
// まだ手に入れていないシーズン報酬は、保存せずに試着だけできる（trial）
let trial = null;
let rack = 'skins'; // 開いているページ：からだの色か、アクセサリー
function showCustom(focus = 'skins') {
  const id = lastChar();
  if (focus !== 'who') rack = focus;
  papers.swap($('#custom .leaf'), 'turn', `${rack}/${id}`, CHARACTER_IDS.indexOf(id) * 2 + (rack === 'skins' ? 0 : 1), { way });
  const look = { ...ownLook(id), ...(trial && { skin: trial }) };
  dress({ ...menuLooks(), [id]: look });
  $('#who').replaceChildren(...CHARACTER_IDS.map((c) => {
    const b = choice('pick who', c === id, [face(c, ownLook(c)), T.names[c]], () => { trial = null; remember({ lastChar: c }); showCustom('who'); });
    b.dataset.who = c;
    b.style.setProperty('--own', PERSONA[c].color);
    return b;
  }));
  const tab = (name, title, worn) => {
    const b = choice('pick shelf', name === rack, [el('b', { textContent: title }), el('em', { textContent: worn })], () => { showCustom(name); $(`#racks [data-rack=${name}]`).focus(); });
    b.dataset.rack = name;
    return b;
  };
  $('#racks').replaceChildren(tab('skins', T.skin, skinOf(id, look).name[LANG]), tab('accessories', T.accessory, accessoryOf(look).name[LANG]));
  for (const name of ['skins', 'accessories']) $(`#${name}`).hidden = name !== rack;
  const wear = (change) => {
    remember({ looks: { ...save.looks, [id]: { ...ownLook(id), ...change } } });
    renderer.cheer();
  };
  $('#skins').replaceChildren(...SKINS[id].map((o) => {
    const open = unlocked(id, o, save.owned);
    const swatch = el('i');
    swatch.style.background = o.swatch;
    const lock = o.season ? T.locked(levelFor(`${id}/${o.id}`)) : T.inShop;
    const b = choice('pick', o.id === look.skin, [swatch, o.name[LANG], ...(open ? [] : [el('em', { textContent: lock })])], () => {
      trial = open ? null : o.id;
      if (open) wear({ skin: o.id });
      showCustom('skins');
    });
    b.dataset.skin = o.id;
    return b;
  }));
  $('#accessories').replaceChildren(...ACCESSORIES.map((o) => {
    const b = choice('pick', o.id === look.accessory, [sign(o.icon), o.name[LANG]], () => { wear({ accessory: o.id }); showCustom('accessories'); });
    b.dataset.accessory = o.id;
    return b;
  }));
  const extra = look.accessory === 'none' ? '' : ` ＋ ${accessoryOf(look).name[LANG]}`;
  const level = trial && levelFor(`${id}/${trial}`); // 0なら、シーズン報酬ではなくショップの品
  const good = trial && !level ? `${id}/${trial}` : null;
  fillDetail('custom', {
    key: `${id}/${look.skin}/${look.accessory}`, order: CHARACTER_IDS.indexOf(id) * 1000 + SKINS[id].findIndex((o) => o.id === look.skin) * 20 + ACCESSORIES.findIndex((o) => o.id === look.accessory),
    what: T.names[id], state: trial ? T.trying : '', note: `${skinOf(id, look).name[LANG]}${extra}\n${trial ? '' : T.dressNote}`, news: good ? T.balance(itemOf('skin', good).price) : trial ? T.locked(level) : '',
    deal: good ? [T.seeShop, () => { shelf = 'skin'; goodId = good; showShop(); }] : trial ? [T.seeSeason, () => showSeason(level - 1)] : [T.done, () => back.custom()],
  });
  openPage('custom', () => $(`#${focus} [aria-pressed=true]`), id, { turning: true });
}
const levelFor = (skin) => TRACK.findIndex((r) => r.skin === skin) + 1;

// ホームの名札。押すと次のキャラが手前に来て、キャラ選択の初期位置にもなる
function fillPlate() {
  const id = lastChar();
  $('#plate').style.setProperty('--own', PERSONA[id].color);
  $('#plate').title = T.nextChar;
  $('#plateRole').textContent = T.roles[id];
  $('#plateName').textContent = T.names[id];
  $('#plateTrait').textContent = T.traits[id];
  $('#plateFoul').textContent = foulName(CHARACTERS[id].signature);
}
$('#plate').onclick = () => {
  unlockAudio();
  remember({ lastChar: PLAYABLE[(PLAYABLE.indexOf(lastChar()) + 1) % PLAYABLE.length] });
  fillPlate();
  renderer.showHero(lastChar(), { title: true });
  renderer.cheer();
};
function showTitle(from = '#start') {
  dress(menuLooks());
  renderer.showHero(lastChar(), { title: true });
  fillPlate();
  show('title', $(from));
}

// ショップ：棚（スキル・あおり・エモート）→ 品物を選ぶ → 右下のボタンで買う・装備する
let shelf = 'skill';
let goodId = null;
function showShop(focus = 'goods', news = null) {
  const list = SHELVES[shelf];
  const mine = shelf === 'skin' ? list.filter((o) => o.id.startsWith(`${lastChar()}/`)) : list; // スキンの棚は、選択中のキャラの品から見せる
  const item = itemOf(shelf, goodId) ?? mine.find((o) => equipped(save, shelf, o.id)) ?? mine[0];
  goodId = item.id;
  const shelfNo = Object.keys(SHELVES).indexOf(shelf);
  papers.swap($('#shop .leaf'), 'turn', shelf, shelfNo, { way });
  // スキンの棚では、そのキャラが試着して出てくる
  const whose = (o) => o.id.split('/');
  const [wearer, trying] = shelf === 'skin' ? whose(item) : [lastChar(), null];
  const own = menuLooks();
  dress(trying ? { ...own, [wearer]: { ...own[wearer], skin: trying } } : own);
  const skinName = (o) => { const [id, skin] = whose(o); return skinOf(id, { skin }).name[LANG]; };
  const nameOf = (o) => (shelf === 'skin' ? skinName(o) : o.name[LANG]);
  const chip = (o) => { // 品物の絵。スキンは体の色
    const e = sign(shelf === 'skin' ? '' : o.icon);
    if (shelf === 'skin') { const [id, skin] = whose(o); e.className = 'swatch'; e.style.background = skinOf(id, { skin }).swatch; }
    return e;
  };
  // 棚のボタンに、いま装備している物も書いておく
  const worn = (s) => (s === 'skill'
    ? Array.from({ length: SKILL_SLOTS }, (_, i) => itemOf(s, save.equip.skills[i])?.name[LANG] ?? T.free).join('・')
    : s === 'skin' ? skinOf(lastChar(), own[lastChar()]).name[LANG] : itemOf(s, save.equip[s]).name[LANG]);
  $('#shelves').replaceChildren(...Object.keys(SHELVES).map((s) => {
    const b = choice('pick shelf', s === shelf, [el('b', { textContent: T.shelves[s] }), el('em', { textContent: worn(s) })], () => { shelf = s; goodId = null; showShop('shelves'); $('#shop .leaf').scrollTop = 0; });
    b.dataset.pick = s;
    return b;
  }));
  $('#shelfNote').textContent = T.shelfNote[shelf](SKILL_SLOTS);
  const words = { on: T.inUse, have: T.have, season: T.fromSeason };
  const noteOf = (o) => (shelf === 'skin' ? T.dressNote : null) ?? o.note?.[LANG] ?? (LANG === 'ja' ? `「${o.line.ja}」` : `“${o.line.en}”`);
  const card = (o) => {
    const { status } = offer(save, shelf, o.id);
    const b = choice('pick good', o === item, [chip(o), el('b', { textContent: nameOf(o) }), el('em', { textContent: words[status] ?? T.balance(o.price) })], () => { goodId = o.id; showShop(); });
    b.dataset.pick = o.id;
    b.dataset.status = status;
    return b;
  };
  const groups = shelf === 'skill' ? Object.entries(T.skillKinds).map(([k, name]) => [name, list.filter((o) => o[k])])
    : shelf === 'skin' ? CHARACTER_IDS.map((id) => [T.names[id], list.filter((o) => whose(o)[0] === id)]) : [[null, list]];
  $('#goods').replaceChildren(...groups.flatMap(([name, items]) => [...(name ? [el('h3', { textContent: name })] : []), el('div', { className: 'shelfful' }, ...items.map(card))]));

  const { status, left, swap } = offer(save, shelf, item.id);
  const put = () => remember(equip(save, shelf, item.id));
  const after = (text) => { renderer.cheer(); showShop('deal', text); };
  const deals = {
    buy: [T.buy(item.price), () => {
      const bought = buy(save, shelf, item.id);
      if (!bought) return;
      remember(bought);
      SFX.coin();
      if (!swap) put(); // 買った物はそのまま使えるようにする。スキルは、枠が空いているときだけ
      after(swap ? T.gotIt : T.gotOn);
    }],
    short: [T.short(-left), null],
    season: [T.seeSeason, () => showSeason(TRACK.findIndex((r) => r.emote === item.id))],
    have: [T.equip, () => { put(); after(''); }],
    on: shelf === 'skill' ? [T.unequip, () => { put(); after(''); }] : [T.inUse, null],
  };
  fillDetail('shop', {
    key: `${shelf}/${item.id}`, order: shelfNo * 1000 + list.indexOf(item),
    art: [trying ? face(wearer, looks[wearer]) : item.icon],
    what: trying ? T.skinOf(T.names[wearer], nameOf(item)) : nameOf(item), state: words[status] ?? T.balance(item.price), good: status === 'on' || status === 'have', note: `${noteOf(item)}${status === 'have' && swap ? `\n${T.swaps(itemOf('skill', swap).name[LANG])}` : ''}`,
    news: news ?? (status === 'buy' ? T.after(save.points, left) : ''),
    deal: deals[status],
  });
  openPage('shop', () => (focus === 'deal' && !$('#shop .deal').disabled ? $('#shop .deal') : $(`#${focus === 'shelves' ? focus : 'goods'} [aria-pressed=true]`)), wearer, trying ? { turning: true } : { emote: shelf === 'skill' ? null : item.id });
}

// シーズン：届いた報酬は自動で受け取り済み。押すと、右の窓で見られる
const rewardName = (r) => {
  if (r.points) return T.balance(r.points);
  if (r.emote) return emoteOf(r.emote).name[LANG];
  const [id, skin] = r.skin.split('/');
  return T.skinOf(T.names[id], skinOf(id, { skin }).name[LANG]);
};
let seenStep = 0; // 前に見ていた段階。キャラが入れ替わる向きに使う
function showSeason(at = null) {
  const now = Date.now();
  const { no, xp } = current(save, now);
  const level = levelOf(xp);
  const next = ahead(xp);
  const seen = at ?? Math.min(level, TRACK.length - 1);
  dress(menuLooks());
  $('#seasonNo').textContent = T.seasonNo(no);
  const end = new Date(endOf(now) - 1).toLocaleDateString(LANG, { month: 'short', day: 'numeric' });
  $('#facts').replaceChildren(...[
    [T.now, T.levelOf(level, TRACK.length), T.stamps(xp, FULL)],
    [T.nextReward, next ? T.stampsLeft(next.left) : T.seasonDone, next ? T.plays(...next.plays) : ''],
    [T.timeLeft, T.days(daysLeft(now)), T.until(end)],
  ].map(([k, v, more]) => el('div', {}, el('dt', { textContent: k }), el('dd', {}, v, el('small', { textContent: more })))));
  $('#track').replaceChildren(...TRACK.map((r, i) => {
    const got = i < level;
    const [id, skin] = r.skin?.split('/') ?? [];
    const bar = el('i', { className: 'bar' }, el('i'));
    bar.firstChild.style.width = `${Math.max(0, Math.min(1, xp / SEASON.step - i)) * 100}%`; // 段階ごとの棒が、つながって1本の道になる
    const b = choice('pick step', i === seen, [
      el('b', { textContent: T.level(i + 1) }), skin ? face(id, { skin, accessory: 'none' }) : sign(r.emote ? emoteOf(r.emote).icon : '🪙'),
      el('em', { textContent: got ? '✓' : i === level ? T.nextUp(next.left) : '' }), bar], () => showSeason(i));
    b.ariaLabel = `${T.level(i + 1)} ${rewardName(r)} ${got ? T.received : i === level ? T.stampsMore(next.left) : T.notYet}`;
    b.title = rewardName(r);
    b.dataset.status = got ? 'have' : i === level ? 'next' : 'later';
    return b;
  }));

  const r = TRACK[seen];
  const got = seen < level;
  const [id, skin] = r.skin?.split('/') ?? [lastChar()];
  const again = !got && save.owned[rewardKey(r)]; // 前のシーズンで手に入れた物は、届くとポイントに替わる
  const need = (seen + 1) * SEASON.step - xp;
  fillDetail('season', {
    key: seen, order: seen,
    art: [skin ? face(id, { skin, accessory: 'none' }) : r.emote ? emoteOf(r.emote).icon : '🪙'],
    what: rewardName(r), state: got ? T.received : T.notYet, good: got,
    note: r.emote ? T.shelves[emoteOf(r.emote).kind] : T.level(seen + 1), news: again ? `${T.have} → ${T.balance(SEASON.again)}` : '',
    deal: !got ? [T.stampsMore(need), null]
      : skin ? [T.wear, () => { trial = null; remember({ lastChar: id, looks: { ...save.looks, [id]: { ...ownLook(id), skin } } }); showCustom(); renderer.cheer(); }]
        : r.emote ? [T.seeShop, () => { shelf = emoteOf(r.emote).kind; goodId = r.emote; showShop(); }]
          : [T.received, null],
  });
  if (skin) dress({ ...menuLooks(), [id]: { skin, accessory: 'none' } });
  openPage('season', () => $('#track [aria-pressed=true]'), id, { turning: Boolean(skin), emote: r.emote ?? null, way: way || Math.sign(seen - seenStep) });
  seenStep = seen;
}

function showSettings() {
  renderer.showHero(lastChar(), { title: true, calm: true });
  const fill = (box, list, now, choose) => $(box).replaceChildren(...list.map(([value, name]) => {
    const b = el('button', { className: 'pick', textContent: name });
    b.setAttribute('aria-pressed', value === now);
    b.onclick = () => {
      choose(value);
      for (const c of $(box).children) c.setAttribute('aria-pressed', c === b);
    };
    return b;
  }));
  fill('#volumes', T.volumes.map((name, i) => [i, name]), save.volume, (volume) => { remember({ volume }); SFX.punch(); });
  fill('#senses', SENSE.map((_, i) => [i, `${i + 1}`]), save.sense, (sense) => remember({ sense }));
  // 文言は読み込み時に決まるので、言語を変えたら開き直す
  fill('#langs', [['ja', '日本語'], ['en', 'English']], LANG, (lang) => {
    if (lang === LANG) return;
    remember({ lang });
    const url = new URL(location.href);
    url.searchParams.set('lang', lang);
    location.replace(url);
  });
  const guides = ['guideKeys', 'guidePad', 'guideRules'];
  const guide = (id) => {
    papers.swap($('#guide'), 'turn', id, guides.indexOf(id), { way });
    for (const e of guides) $(`#${e}`).hidden = e !== id;
    showHints();
  };
  const first = device() === 'pad' ? 'guidePad' : 'guideKeys';
  guide(first);
  fill('#guides', [['guideKeys', T.controls], ['guidePad', T.gamepad], ['guideRules', T.rules]], first, guide);
  show('settings', $('#volumes [aria-pressed=true]'));
}

const faces = {};
const face = (id, look = looks[id]) => {
  const key = `${id}/${look?.skin}/${look?.accessory}`;
  if (!faces[key]) {
    const was = looks;
    dress({ ...looks, [id]: look });
    faces[key] = renderer.portrait(id);
    dress(was);
  }
  const c = el('canvas', { width: faces[key].width, height: faces[key].height, className: 'face' });
  c.getContext('2d').drawImage(faces[key], 0, 0);
  return c;
};

const lastStage = () => (Object.hasOwn(STAGES, save.lastStage) ? save.lastStage : 'schoolyard');
// 見取り図の写真。最初に開いたときに、画面を止めないよう1こまに1枚ずつ撮り、あとは使い回す
const photos = {};
function paintMap(id) {
  const c = $(`[data-stage=${id}] canvas`).getContext('2d');
  if (photos[id]) drawStagePhoto(c, STAGES[id], photos[id], MAP.w, MAP.h);
  else drawStageMap(c, STAGES[id], MAP.w, MAP.h);
}
let developing = false;
function developMaps() {
  const id = state === 'stage' && [lastStage(), ...STAGE_IDS].find((s) => !photos[s]);
  developing = Boolean(id);
  if (!id) return;
  photos[id] = renderer.stageShot(STAGES[id], MAP.w, MAP.h);
  paintMap(id);
  setTimeout(developMaps, 30);
}

function showStages() {
  $('#stages').replaceChildren(...STAGE_IDS.map((id) => {
    const map = el('canvas', { width: MAP.w, height: MAP.h });
    const card = el('button', { className: 'card stage' }, map, el('b', { textContent: T.stages[id][0] }), el('span', { textContent: T.stages[id][1] }));
    card.dataset.stage = id;
    if (TRIAL && locked('stages', id)) { lock(card); return card; }
    card.onfocus = card.onpointerenter = () => stand(lastChar(), { stage: STAGES[id] }); // 右側が、その場所に変わる
    card.onclick = () => {
      remember({ lastStage: id });
      showChars();
    };
    return card;
  }));
  show('stage', $(`[data-stage=${lastStage()}]`));
  $(`[data-stage=${lastStage()}]`).scrollIntoView({ block: 'nearest' }); // 低い画面では一覧がスクロールする
  stand(lastChar(), { stage: STAGES[lastStage()] });
  STAGE_IDS.forEach(paintMap);
  if (!developing) { developing = true; setTimeout(developMaps, 30); }
}

// キャラ選び：更衣室で、選んだキャラが右に立つ。もう一度押すか、下のボタンで始める
function showChars(focus = null) {
  const id = lastChar();
  $$('#char .hail > *').forEach((e, i) => papers.swap(e, 'slip', id, CHARACTER_IDS.indexOf(id), { delay: i * 35, way })); // 3枚の札を、上から順に
  $('#chars').replaceChildren(...CHARACTER_IDS.map((c) => {
    const b = choice('pick who', c === id, [face(c), T.names[c]], () => {
      if (c === id) { newMatch(id); return; }
      remember({ lastChar: c });
      showChars('chars');
      renderer.cheer();
    });
    b.dataset.id = c;
    if (TRIAL && locked('characters', c)) lock(b);
    b.style.setProperty('--own', PERSONA[c].color);
    return b;
  }));
  const sig = CHARACTERS[id].signature;
  const best = save.best[`${mode}/${id}`];
  $('#char').style.setProperty('--own', PERSONA[id].color);
  $('#charRole').textContent = T.roles[id];
  $('#charName').textContent = T.names[id];
  $('#charTrait').textContent = T.traits[id];
  fillDetail('char', {
    key: id, order: CHARACTER_IDS.indexOf(id),
    what: foulName(sig), note: foulNote(sig),
    news: best ? `${'★'.repeat(best.stars)} ${T.best(best.points)}` : '', deal: [T.goWith(T.names[id]), () => newMatch(id)],
  });
  const target = $(focus ? '#chars [aria-pressed=true]' : '#char .deal');
  if (state === 'char') target.focus();
  else show('char', target);
  stand(id, { place: 'locker' });
}

// キャラ選びの間だけ、LB・RB で隣のキャラへ移る。「このキャラで」を選んだままなら、続けて A で始められる
function nextChar(by) {
  const inStrip = $('#chars').contains(document.activeElement);
  remember({ lastChar: beside(PLAYABLE, lastChar(), by) });
  showChars(inStrip ? 'chars' : null);
  renderer.cheer();
}

function newMatch(playerId, firstOniId = null) {
  match = createMatch({ mode, playerId, stageId: lastStage(), firstOniId, rounds: TRIAL ? LIMIT.rounds : undefined });
  dress(matchLooks(playerId));
  showReady();
}

const good = (r) => r.outcome === 'escaped' || r.outcome === 'sweep';
const summary = (r) => [
  r.mode === 'oni' ? `${T.caughtN} ${r.caught} / ${r.runners}` : `${T.rank} ${T.rankOf(r.rank, r.runners)}`,
  `${T.survived} ${T.sec(Math.floor(r.survived))}`,
  `${T.fouls} ${r.fouls}`, `${T.unseenFouls} ${r.unseenFouls}`, `${T.penalties} ${r.penalties}`,
  r.tricks > 0 ? `${T.pays.trick} +${r.tricks}` : null,
].filter((s, i) => s && !(r.mode === 'oni' && i === 1));

const keyName = (keys) => keys.map((k) => T.mouse[k] ?? k).join(' / ');

// 始める前の案内。使っている操作の種類に合わせる（途中で持ち替えたら書き直す）
function fillHints() {
  $('#lookHint').textContent = match.results.length ? '' : T.lookHint[device()];
  for (const [i, k] of $$('#fouls kbd').entries()) {
    k.hidden = device() === 'touch';
    k.textContent = keyName(keysOf(i < RUNNER_KIT.length ? 'common' : 'special', i));
  }
}

// ラウンドの合間：前のラウンドの結果、次の鬼、共通犯則の選択
function showReady() {
  const prev = match.results.at(-1);
  const over = isMatchOver(match);
  $('#last').hidden = !prev;
  if (prev) {
    $('#outcome').textContent = T[prev.outcome];
    $('#outcome').dataset.good = good(prev);
    $('#lastStats').textContent = summary(prev).join('　');
  }
  const act = prev && (good(prev) ? 'win' : 'lose');
  $('#lastLine').textContent = act ? T[act === 'win' ? 'winLines' : 'caughtLines'][match.playerId] : '';
  const n = Math.min(match.rounds, match.results.length + 1);
  $('#roundNo').textContent = T.round(n, match.rounds);
  $('#marks').replaceChildren(...Array.from({ length: match.rounds }, (_, i) => {
    const r = match.results[i];
    return el('i', { textContent: r ? (good(r) ? '○' : '×') : '・', className: r ? (good(r) ? 'win' : 'lose') : '' });
  }));
  $('#pick').hidden = $('#oniNews').hidden = over;
  const foes = over ? [] : Object.entries(match.grudges).filter(([, to]) => to === match.playerId).map(([id]) => id);
  $('#grudge').textContent = foes.map((id) => T.grudge(T.names[id])).join(' ');
  $('#go').textContent = over ? T.toFinal : T.startRound;
  if (!over) {
    $('#oniFace').replaceChildren(face(match.nextOniId));
    $('#oniName').textContent = mode === 'oni' ? T.youOni : T.nextOni(T.names[match.nextOniId]);
    // 逃げる側は共通犯則を3つとも使えるので、一覧を見せるだけ。鬼は1つ選ぶ
    const pick = mode === 'oni';
    $('#pickHead').textContent = T.chooseFoul[mode];
    if (pick && !ONI_FOULS.includes(common)) common = ONI_FOULS.includes(save.lastCommon.oni) ? save.lastCommon.oni : ONI_FOULS[0];
    const list = pick ? ONI_FOULS : [...RUNNER_KIT, CHARACTERS[match.playerId].signature];
    $('#fouls').replaceChildren(...list.map((kind, i) => {
      const card = el(pick ? 'button' : 'div', { className: 'card foul' },
        el('b', {}, ...(pick ? [] : [el('kbd')]), foulName(kind)), el('span', { textContent: foulNote(kind) }),
        el('em', { textContent: T.cost(FOULS[kind].stamina, FOULS[kind].infamy) }));
      if (!pick) return card;
      card.dataset.foul = kind;
      card.setAttribute('aria-pressed', kind === common);
      card.onclick = () => {
        common = kind;
        for (const c of $('#fouls').children) c.setAttribute('aria-pressed', c === card);
      };
      return card;
    }));
  }
  fillHints();
  $('#ready .back').textContent = prev ? T.quit : T.back;
  show('ready', $('#go'));
  stand(match.playerId, { act, stage: STAGES[match.stageId] });
}

function go() {
  if (isMatchOver(match)) {
    showFinal();
    return;
  }
  if (mode === 'oni') remember({ lastCommon: { ...save.lastCommon, oni: common } });
  world = startRound(match, common, perksOf(save));
  renderer.useEmotes({ taunt: save.equip.taunt, express: save.equip.express, pay: Math.round(REWARD.taunt * (gainsOf(save).taunt ?? 1)), stunt: REWARD.trick * (gainsOf(save).trick ?? 1) });
  $('.act.emote').textContent = emoteOf(save.equip.express).icon;
  renderer.reset(world);
  owed = 0;
  overFor = 0;
  slow.reset();
  show('play');
}

function showFinal() {
  const e = evaluate(match, TRIAL ? LIMIT.stars : undefined);
  // ポイントを足してから、シーズンを進める（報酬のポイントも同じ残高に入る）
  const paid = payout(e, gainsOf(save));
  const pass = !TRIAL && advance({ ...save, points: save.points + paid.total }, e.stars, Date.now());
  const best = !TRIAL && record(mode, match.playerId, e, pass.change);
  const act = e.won > 0 || e.stars >= 2 ? 'win' : 'lose';
  $('#finalLine').textContent = T[act === 'win' ? 'winLines' : 'caughtLines'][match.playerId];
  $('#finalOutcome').textContent = `${T.names[match.playerId]}  ${T.stages[match.stageId][0]}`;
  $('#stars').replaceChildren(...[1, 2, 3].map((n) => el('span', { textContent: '★', className: n <= e.stars ? 'on' : '' })));
  $('#stars').setAttribute('aria-label', `${e.stars} / 3`);
  $('#stats').replaceChildren(...[
    [T.wins[mode], `${e.won} / ${match.rounds}`],
    ...(mode === 'oni' ? [[T.caughtN, `${e.caught} / ${match.rounds * 5}`]] : []),
    [T.fouls, e.fouls], [T.unseenFouls, e.unseenFouls], [T.penalties, e.penalties], [T.score, `${e.score}${best ? `  ${T.newBest}` : ''}`],
  ].map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
  $('#earned').replaceChildren(el('b', { textContent: T.earned(paid.total) }), '  ', el('span', { textContent: TRIAL ? T.notSaved : T.total(save.points) }),
    el('small', { textContent: Object.entries(T.pays).filter(([k]) => paid[k] > 0).map(([k, name]) => `${name} ${paid[k]}`).join(' + ') }));
  $('#seasonUp').textContent = TRIAL ? T.trialEnd : [pass.xp > 0 ? T.seasonUp(pass.xp) : T.seasonDone,
    ...pass.gained.map((g) => T.reward(rewardKey(g.reward) && g.points ? T.balance(g.points) : rewardName(g.reward)))].join('　');
  $('#nextOni').textContent = mode === 'run' ? T.nextOni(T.names[match.nextOniId]) : '';
  show('final', $('#again'));
  stand(match.playerId, { act, stage: STAGES[match.stageId], place: 'podium' }); // 表彰台の上
}

const back = {
  mode: () => showTitle(), stage: showModes, char: showStages, ready: () => (match.results.length ? showModes() : (dress(menuLooks()), showChars())), final: showModes, shop: () => showTitle('#toShop'), season: () => showTitle('#toSeason'), custom: () => showTitle('#dress'), settings: () => showTitle('#config'), sure: () => show('title', $('#leave')), bye: () => showTitle('#leave'),
};
$('#start').onclick = () => { unlockAudio(); showModes(); };
$('#toShop').onclick = () => { unlockAudio(); PAGES.shop(); };
$('#toSeason').onclick = () => { unlockAudio(); PAGES.season(); };
$('#dress').onclick = () => { unlockAudio(); PAGES.custom(); };
$('#config').onclick = () => { unlockAudio(); showSettings(); };
$('#leave').onclick = () => { unlockAudio(); show('sure', $('#stay')); }; // いきなり終わらず、確かめる。最初に選んであるのは「もどる」
$('#reallyLeave').onclick = () => {
  quitApp(() => {
    renderer.showHero(lastChar(), { title: true, calm: true });
    show('bye');
  }); // 閉じられなかったときは、終了画面が残る
};
for (const b of $$('[data-mode]')) b.onclick = () => { mode = b.dataset.mode; common = null; showStages(); };
for (const b of $$('.back')) b.onclick = () => back[state]();
$('#go').onclick = go;
$('#again').onclick = async () => {
  $('#again').disabled = true; // 広告待ちの間の二度押しを防ぐ
  await requestAdBreak();
  $('#again').disabled = false;
  newMatch(match.playerId, match.nextOniId);
};
$('#home').onclick = $('#quit').onclick = showModes;
$('#resume').onclick = () => show('play');
$('#pauseBtn').onclick = () => show('pause');

// メニューを矢印キー（WASD）だけで動けるようにする：押した向きで一番近いボタンへ
const ARROWS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
function moveFocus([dx, dy]) {
  const list = $$(`#${state} button:not(:disabled)`).filter((b) => b.offsetParent);
  const from = list.includes(document.activeElement) ? document.activeElement : null;
  if (!from) return list[0]?.focus();
  const mids = shift.still(() => new Map([...list, from].map((e) => { const r = e.getBoundingClientRect(); return [e, [r.left + r.width / 2, r.top + r.height / 2]]; })));
  const mid = (e) => mids.get(e);
  const [x, y] = mid(from);
  const area = (b) => b.closest('.sheet > *'); // 3ページの中の区画（導線・一覧・説明）
  let best = null;
  let cost = Infinity;
  for (const b of list) {
    const [bx, by] = mid(b);
    const along = (bx - x) * dx + (by - y) * dy;
    const side = Math.abs((bx - x) * dy) + Math.abs((by - y) * dx);
    if (b === from || along < 14) continue; // 漂うボタンの上下のずれは、別の段とみなさない
    // 3ページの左右キーは、同じ段の隣か、一覧と説明の間だけを動く。導線へは上キーで移る
    if (dx && area(from) && (area(b) === area(from) ? side > 30 : area(b).matches('header') || area(from).matches('header'))) continue;
    const far = along + side * 0.6 + (dx && side > 30 ? 5000 : 0); // 左右は同じ段を優先し、なければ別の段へ
    if (far < cost) {
      cost = far;
      best = b;
    }
  }
  best?.focus();
}
addEventListener('keydown', (e) => {
  if (portrait.matches) return;
  if (state === 'sure' && e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter')) { e.preventDefault(); return; } // 押しっぱなしの Enter で、確認に答えさせない
  shift.hurry();
  if (state !== 'play' && ARROWS[e.code]) {
    e.preventDefault();
    moveFocus(ARROWS[e.code]);
  }
  if (e.code === 'Escape' || (e.code === 'KeyP' && (state === 'play' || state === 'pause'))) cancel();
});
function cancel() {
  if (state === 'play') show('pause');
  else if (state === 'pause') show('play');
  else back[state]?.();
}

// コントローラー。併用できるよう、画面の案内だけを最後に使った物に合わせる
function setPad(on) {
  if (document.body.classList.contains('pad') === on) return;
  document.body.classList.toggle('pad', on);
  if (state === 'ready') fillHints();
}
// 操作の案内（画面の端）。最後に使った物の言い方で、いまの画面でできることだけを出す
let used = START;
function using(by, code) {
  const now = lastUsed(used, by, state === 'play', code);
  if (now.menu === used.menu && now.play === used.play) return;
  used = now;
  showHints();
}
function showHints() {
  document.body.dataset.play = used.play;
  for (const b of $$('#touch [data-act]')) b.dataset.key = badgeOf(used.play, b.dataset.act);
  const shown = $$(`#${state} button:not(:disabled)`).filter((b) => b.offsetParent);
  $('#hints').replaceChildren(...(state === 'play' ? [] : menuHints(used.menu, {
    move: shown.length > 1,
    back: state === 'pause' ? 'resume' : state === 'ready' && match.results.length ? 'quit' : state in back && 'back',
    page: state in PAGES,
    char: state === 'char',
    part: state in PARTS && { shop: 'shelf', season: 'level', custom: 'group', settings: 'guide' }[state],
    scroll: $$(`#${state} :is(.side, .leaf)`).some((box) => box.scrollHeight > box.clientHeight + 1 && getComputedStyle(box).overflowY !== 'visible'),
    full: state === 'settings' && canFullscreen(),
  })).map(([keys, what]) => el('span', {}, ...keys.map((k) => el('kbd', { textContent: T.hintKeys[k] ?? k })), T.hints[what])));
}
addEventListener('keydown', (e) => { setPad(false); using('keys', e.code); }, true);
addEventListener('pointerdown', (e) => { setPad(false); using(e.pointerType === 'mouse' ? 'mouse' : 'touch'); }, true);
// 画面の中の分類を隣へ移す。分類のない画面では何も起きない
const PARTS = {
  shop(by) { // 棚。移った先の品物をすぐ選べるよう、一覧の中を選んでおく
    shelf = beside(Object.keys(SHELVES), shelf, by);
    goodId = null;
    showShop();
    $('#shop .leaf').scrollTop = 0;
    $('#goods [aria-pressed=true]').scrollIntoView({ block: 'nearest' });
  },
  season: (by) => beside($$('#track button'), $('#track [aria-pressed=true]'), by).click(), // 報酬の段階
  custom(by) { // 色・アクセサリー・キャラ
    const groups = ['skins', 'accessories', 'who'];
    const next = beside(groups, $('#racks').contains(document.activeElement) ? rack : groups.find((g) => $(`#${g}`).contains(document.activeElement)), by);
    if (next === 'who' || next === rack) $(`#${next} [aria-pressed=true]`).focus();
    else showCustom(next);
  },
  settings(by) { // あそびかたの、操作・コントローラー・ルール
    const tab = beside($$('#guides button'), $('#guides [aria-pressed=true]'), by);
    tab.click();
    tab.focus();
  },
};
function flip([what, by]) {
  way = by;
  if (what === 'part') PARTS[state]?.(by);
  else if (state === 'char') nextChar(by);
  else if (state in PAGES) PAGES[beside(Object.keys(PAGES), state, by)]();
  way = 0;
}
function readPad(dt) {
  const p = pad.poll(dt, document.hasFocus());
  if (p.used) { setPad(true); using('pad'); }
  const { hits } = p;
  if (state === 'play') {
    // 使っている最中に切れたら（電池切れなど）、ウィンドウを離れたときと同じく一時停止する
    if (hits.has(PAD.MENU) || (p.lost && device() === 'pad')) show('pause');
    else input.pad(p, [...hits].flatMap((i) => PLAY[i] ?? []));
    return;
  }
  if (portrait.matches) return;
  if (hits.size) unlockAudio();
  if (hits.size || p.dir) shift.hurry();
  const turn = [...hits].find((i) => i in FLIP);
  if (hits.has(PAD.A)) {
    const b = document.activeElement;
    if (b?.closest(`#${state}`)) b.click();
    else moveFocus([0, 1]); // どこも選んでいなければ、最初のボタンを選ぶ
  } else if (hits.has(PAD.B) || (hits.has(PAD.MENU) && state === 'pause')) cancel();
  else if (turn !== undefined) flip(FLIP[turn]);
  else if (p.dir) moveFocus(p.dir);
  if (p.turn.y) for (const box of $$(`#${state} :is(.side, .leaf)`)) box.scrollTop += p.turn.y * 700 * dt; // 右スティックで一覧を送る
}
// 曲は、どこを押しても（キーでも）最初の操作から始める
for (const type of ['pointerup', 'keydown']) addEventListener(type, unlockAudio, true);
// 全画面の切り替え：せっていのボタンと、F11・Alt+Enter（どの画面でも、遊んでいる最中でも）
$('#full').onclick = toggleFullscreen;
addEventListener('keydown', (e) => {
  if (!isFullscreenKey(e) || !canFullscreen()) return; // 使えないときの F11 は、ブラウザに任せる
  e.preventDefault();
  e.stopPropagation(); // Enter を「決定」や「次へ」として扱わせない
  if (!e.repeat) toggleFullscreen();
}, true);
const syncFull = () => $('#full').setAttribute('aria-pressed', isFullscreen());
document.addEventListener('fullscreenchange', syncFull);
syncFull();
addEventListener('blur', () => { if (state === 'play') show('pause'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') show('pause'); });

// 縦向きでは遊べない：案内（#rotate）を出し、遊んでいる途中なら一時停止する。
// 横向きに戻すと一時停止の画面になり、「つづける」で再開できる
const portrait = matchMedia('(orientation: portrait)');
$('#rotateMsg').textContent = touch ? T.rotate : T.widen;
let focusBefore = null;
// いま触れない物：縦向きの間はすべて。終了を確かめている間は、後ろに見えているタイトルも
function freeze() {
  for (const e of $$('body > :not(#rotate, script)')) e.inert = portrait.matches || (state === 'sure' && e.id === 'title');
}
function checkOrientation() {
  const tall = portrait.matches;
  if (tall) {
    if (state === 'play') show('pause');
    focusBefore = document.activeElement;
  }
  freeze();
  if (!tall) focusBefore?.focus({ preventScroll: true });
}
portrait.addEventListener('change', checkOrientation);

// 状況に応じて変わる表示：タッチボタンの名前と待ち時間、砂で目がくらんだときのぼかし
const foulButtons = [0, 1, 2].map((i) => $(`.act.foul${i}`));
function syncControls() {
  const me = getPlayer(world);
  $('#game').classList.toggle('blind', me.blind > 0);
  if (!touch) return;
  const outside = me.role === 'out'; // 場外では、投げ込むボタンと「次へ」だけになる
  document.body.classList.toggle('outside', outside);
  const slots = outside ? ['lob'] : [...slotsOf(me), 'taunt', 'seize'];
  const commons = outside ? 1 : slots.length - 3;
  foulButtons.forEach((b, i) => { b.hidden = i >= commons; });
  for (const [i, slot] of slots.entries()) {
    const f = foulState(world, me, slot);
    const b = i >= commons ? $(`.act.${slot}`) : foulButtons[i];
    const name = foulName(f.kind);
    if (b.textContent !== name) b.textContent = name;
    b.classList.toggle('wait', !f.ready);
    b.style.setProperty('--wait', `${Math.round(f.wait * 100)}%`);
  }
}

// 入力をロジックの形に直す：上下左右はカメラから見た前後左右、ボタンは今の立場で使える犯則
function steer(i) {
  const a = renderer.heading();
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const me = getPlayer(world);
  if (me.role === 'out') return { x: -i.y * c - i.x * s, y: 0, aim: { x: c, y: s }, skip: i.skip, foul: i.act === 'foul0' || i.act === 'seize' ? 'lob' : null };
  const foul = i.act?.startsWith('foul') ? me.loadout[me.role]?.[Number(i.act[4])] ?? null : i.act;
  return { x: -i.y * c - i.x * s, y: -i.y * s + i.x * c, dash: i.dash, jump: i.jump, press: i.press, emote: i.emote, foul };
}

let overFor = 0;
const slow = createSlow(); // 自分が殴った・殴られた瞬間だけ、時間をゆっくり進める（ロジックの1歩は変えない）
function frame(now) {
  if (!window.__rough?.hold) draw(now); // hold: 確認用に、時間を止めて1コマずつ進める（?debug のときだけ）
  requestAnimationFrame(frame);
}
function draw(now) {
  const raw = (now - last) / 1000;
  const real = Math.min(0.1, raw);
  last = now;
  readPad(real);
  const dt = state === 'play' ? real * slow.scale(real) : real;
  if (state === 'play') {
    const { side, up } = input.look(real, SENSE[save.sense]);
    renderer.turn(side, up);
    owed += dt;
    while (owed >= STEP) {
      owed -= STEP;
      step(world, steer(input.read()));
      renderer.react(world);
      const me = getPlayer(world);
      if (world.events.some((e) => e.type === 'hit' && e.kind === 'punch' && (e.id === me.id || e.targetId === me.id))) slow.hit();
    }
    overFor = world.phase === 'over' ? overFor + dt : 0;
    if (overFor > 1.3) {
      endRound(match, world.result);
      showReady();
    }
  }
  const inField = state === 'play' || state === 'pause';
  if (inField) syncControls();
  else $('#game').classList.remove('blind');
  scenes.update(real);
  const hands = shift.update(real);
  renderer.render(world, state === 'pause' ? 0 : dt, inField, raw, shift.busy || hands.length || renderer.shifting ? { hands, pusher: shift.pusher, size: hand(innerHeight), floor: floorLine(), dt: shift.busy ? shift.passed : real } : null);
  document.body.classList.toggle('sly', state === 'title' && renderer.sly);
}
if (touch) used = lastUsed(used, 'touch');
dress(menuLooks());
showTitle();
checkOrientation();
requestAnimationFrame(frame);
// 運び手は、最初の画面を出した後の手の空いたときに、1体ずつ用意する
const hire = () => { if (!calm.matches && renderer.prepare()) setTimeout(hire, 160); };
setTimeout(hire, 600);

// 動作確認用（?debug のときだけ）
if (params.has('debug')) window.__rough = { get world() { return world; }, get match() { return match; }, getPlayer, renderer, get looks() { return looks; }, shift, hold: false, step(dt) { last = performance.now() - dt * 1000; draw(last + dt * 1000); } };
