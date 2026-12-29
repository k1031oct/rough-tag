import { FOULS, ONI_FOULS, RUNNER_KIT, SPEC } from './logic/config.js';
import { CHARACTERS, CHARACTER_IDS } from './logic/characters.js';
import { STAGES, STAGE_IDS } from './logic/stages.js';
import { createWorld, getPlayer, step, STEP } from './logic/world.js';
import { createMatch, endRound, evaluate, isMatchOver, startRound } from './logic/match.js';
import { createRenderer } from './view/renderer.js';
import { createInput } from './view/input.js';
import { KEYS, SPECIAL_KEY, foulState, slotsOf } from './view/hud.js';
import { SFX, unlockAudio } from './view/audio.js';
import { PERSONA } from './view/persona.js';
import { requestAdBreak } from './view/platform.js';
import { ACCESSORIES, SKINS, cleanLook, randomLook, skinOf, unlocked } from './view/cosmetics.js';
import { REWARD, payout } from './meta/economy.js';
import { SHELVES, SKILL_SLOTS, buy, emoteOf, equip, equipped, gainsOf, itemOf, owns, perksOf } from './meta/shop.js';
import { FULL, SEASON, TRACK, advance, current, daysLeft, levelOf, rewardKey } from './meta/season.js';
import { record, remember, save } from './view/save.js';
import { logoSvg } from './view/logo.js';
import { drawStageMap } from './view/stageMap.js';
import { LANG, T, foulName, foulNote } from './view/strings.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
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

const params = new URLSearchParams(location.search);
const input = createInput($('#touch'), $('main'), () => { if (state === 'play') show('pause'); });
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

// 画面の流れ：title（⇄ shop / season / custom / settings）→ mode → stage → char → ready ⇄ play（⇄ pause）→ final
let state = 'title';
let mode = 'run';
let match = null;
let common = null;
let last = 0;
let owed = 0;

function show(next, focus) {
  state = next;
  document.body.dataset.state = next;
  input.enable(next === 'play');
  const screen = $(`#${next}`);
  if (!screen) return;
  screen.scrollTop = 0;
  (focus ?? screen.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
}

function showModes() {
  match = null;
  renderer.showHero(lastChar());
  dress(menuLooks());
  for (const b of $$('[data-mode]')) b.querySelector('em').textContent = save.cleared[b.dataset.mode] ? `★ ${T.clearMark}` : '';
  $('#points').textContent = `${T.points}  ${save.points}`;
  show('mode', $(`[data-mode=${mode}]`));
}

// 着せ替え。姿はキャラごとに保存し、そのキャラを自分で使うときに反映する
const ownLook = (id) => {
  const look = cleanLook(id, save.looks[id]);
  return unlocked(id, skinOf(id, look), save.owned) ? look : { ...look, skin: 'normal' };
};
const lastChar = () => (CHARACTER_IDS.includes(save.lastChar) ? save.lastChar : 'pyoko');
let looks = {};
function dress(next) {
  looks = next;
  renderer.dress(looks);
}
const menuLooks = () => Object.fromEntries(CHARACTER_IDS.map((id) => [id, ownLook(id)]));
// AIのキャラは、プレイのたびにスキンとアクセサリーを抽選する
const matchLooks = (playerId) => Object.fromEntries(CHARACTER_IDS.map((id) => [id, id === playerId ? ownLook(id) : randomLook(id)]));

// 対象は選択中のキャラ。右下の顔で切り替えられ、キャラ選択画面の初期位置にもなる
function showCustom(focusTab = false) {
  const id = lastChar();
  $('#who').replaceChildren(...CHARACTER_IDS.map((c) => {
    const b = el('button', { className: 'who', ariaLabel: T.names[c] }, face(c));
    b.dataset.who = c;
    b.setAttribute('aria-pressed', c === id);
    b.onclick = () => { remember({ lastChar: c }); showCustom(true); };
    return b;
  }));
  $('#dressWho').textContent = T.dressWho(T.names[id]);
  const fill = (box, list, slot, mark) => $(box).replaceChildren(...list.map((o) => {
    const b = el('button', { className: 'pick' }, mark(o), o.name[LANG]);
    b.dataset[slot] = o.id;
    if (slot === 'skin' && !unlocked(id, o, save.owned)) { // シーズン報酬。届く段階を書いておく
      b.disabled = true;
      b.append(el('em', { textContent: T.locked(TRACK.findIndex((r) => r.skin === `${id}/${o.id}`) + 1) }));
    }
    b.setAttribute('aria-pressed', ownLook(id)[slot] === o.id);
    b.onclick = () => {
      remember({ looks: { ...save.looks, [id]: { ...ownLook(id), [slot]: o.id } } });
      for (const c of $(box).children) c.setAttribute('aria-pressed', c === b);
      dress(menuLooks());
      renderer.cheer();
    };
    return b;
  }));
  fill('#skins', SKINS[id], 'skin', (o) => { const i = el('i'); i.style.background = o.swatch; return i; });
  fill('#accessories', ACCESSORIES, 'accessory', (o) => el('span', { textContent: o.icon, ariaHidden: 'true' }));
  renderer.showHero(id, { turning: true });
  show('custom', $(`${focusTab ? '#who' : '#skins'} [aria-pressed=true]`));
}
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
  remember({ lastChar: CHARACTER_IDS[(CHARACTER_IDS.indexOf(lastChar()) + 1) % CHARACTER_IDS.length] });
  fillPlate();
  renderer.showHero(lastChar(), { title: true });
  renderer.cheer();
};
function showTitle(from = '#start') {
  renderer.showHero(lastChar(), { title: true });
  fillPlate();
  show('title', $(from));
}

// ショップ：棚（スキル・あおり・エモート）→ 品物を選ぶ → 下のボタンで買う・装備する
let shelf = 'skill';
let goodId = null;
function showShop(focus = 'goods') {
  const list = SHELVES[shelf];
  const item = itemOf(shelf, goodId) ?? list.find((o) => equipped(save, shelf, o.id)) ?? list[0];
  goodId = item.id;
  const pick = (id, now, kids, choose) => {
    const b = el('button', { className: 'pick' }, ...kids);
    b.dataset.pick = id;
    b.setAttribute('aria-pressed', now);
    b.onclick = choose;
    return b;
  };
  $('#purse').textContent = T.balance(save.points);
  $('#shelves').replaceChildren(...Object.keys(SHELVES).map((s) => pick(s, s === shelf, [T.shelves[s]], () => { shelf = s; goodId = null; showShop('shelves'); })));
  $('#shelfNote').textContent = T.shelfNote[shelf](SKILL_SLOTS);
  $('#goods').replaceChildren(...list.map((o) => {
    const got = owns(save, shelf, o.id);
    const state = equipped(save, shelf, o.id) ? T.inUse : got ? T.have : o.season ? T.fromSeason : T.balance(o.price);
    const b = pick(o.id, o === item, [el('span', { textContent: o.icon, ariaHidden: 'true' }), o.name[LANG], el('em', { textContent: state })], () => { goodId = o.id; showShop(); });
    b.classList.add('good');
    b.classList.toggle('got', got);
    return b;
  }));
  const got = owns(save, shelf, item.id);
  const on = equipped(save, shelf, item.id);
  const lack = item.season ? 0 : item.price - save.points;
  $('#goodNote').textContent = item.note?.[LANG] ?? `「${item.line[LANG]}」`;
  $('#deal').textContent = got ? (on ? (shelf === 'skill' ? T.unequip : T.inUse) : T.equip) : item.season ? T.fromSeason : lack > 0 ? T.short(lack) : T.buy(item.price);
  $('#deal').disabled = got ? on && shelf !== 'skill' : item.season || lack > 0;
  $('#deal').onclick = () => {
    const bought = got ? null : buy(save, shelf, item.id);
    if (!got && !bought) return;
    if (bought) {
      remember(bought);
      SFX.coin();
    }
    // 買った物はそのまま使えるようにする。スキルは、枠が空いているときだけ
    if (got || shelf !== 'skill' || save.equip.skills.length < SKILL_SLOTS) remember(equip(save, shelf, item.id));
    renderer.cheer();
    showShop('deal');
  };
  renderer.showHero(lastChar(), { emote: shelf === 'skill' ? null : item.id });
  const to = focus === 'deal' && !$('#deal').disabled ? $('#deal') : $(`#${focus === 'shelves' ? focus : 'goods'} [aria-pressed=true]`);
  if (state === 'shop') to.focus({ preventScroll: true });
  else show('shop', to);
}

// シーズン：届いた報酬は自動で受け取り済み。押すと、右のキャラで見られる
const rewardName = (r) => {
  if (r.points) return T.balance(r.points);
  if (r.emote) return emoteOf(r.emote).name[LANG];
  const [id, skin] = r.skin.split('/');
  return T.skinOf(T.names[id], skinOf(id, { skin }).name[LANG]);
};
function showSeason(at = null) {
  const now = Date.now();
  const { no, xp } = current(save, now);
  const level = levelOf(xp);
  const seen = at ?? Math.min(level, TRACK.length - 1);
  $('#seasonNo').textContent = T.seasonNo(no);
  $('#seasonLeft').textContent = T.seasonLeft(daysLeft(now));
  $('#seasonBar').style.width = `${(xp / FULL) * 100}%`;
  $('#seasonXp').textContent = `${T.level(level)}  ${xp >= FULL ? T.seasonDone : T.stamps(xp % SEASON.step, SEASON.step)}`;
  $('#track').replaceChildren(...TRACK.map((r, i) => {
    let icon;
    if (r.skin) {
      const [id, skin] = r.skin.split('/');
      icon = el('i');
      icon.style.background = skinOf(id, { skin }).swatch;
    } else icon = el('span', { textContent: r.emote ? emoteOf(r.emote).icon : '🪙', ariaHidden: 'true' });
    const got = i < level;
    const b = el('button', { className: `pick good${got ? ' got' : ''}`, ariaLabel: `${T.level(i + 1)} ${rewardName(r)}${got ? ` ${T.have}` : ''}` }, icon, el('em', { textContent: got ? `✓ ${T.level(i + 1)}` : T.level(i + 1) }));
    b.setAttribute('aria-pressed', i === seen);
    b.onclick = () => showSeason(i);
    return b;
  }));
  const r = TRACK[seen];
  const again = seen >= level && save.owned[rewardKey(r)];
  $('#rewardNote').textContent = `${T.level(seen + 1)}  ${rewardName(r)}${again ? ` → ${T.balance(SEASON.again)}` : ''}`;
  const [id, skin] = r.skin?.split('/') ?? [lastChar()];
  dress({ ...menuLooks(), ...(skin && { [id]: { ...ownLook(id), skin } }) });
  renderer.showHero(id, { turning: Boolean(skin), emote: r.emote ?? null });
  const to = $('#track [aria-pressed=true]');
  if (state === 'season') to.focus({ preventScroll: true });
  else show('season', to);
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
  // 文言は読み込み時に決まるので、言語を変えたら開き直す
  fill('#langs', [['ja', '日本語'], ['en', 'English']], LANG, (lang) => {
    if (lang === LANG) return;
    remember({ lang });
    const url = new URL(location.href);
    url.searchParams.set('lang', lang);
    location.replace(url);
  });
  show('settings', $('#volumes [aria-pressed=true]'));
}

const faces = {};
// act: 'win' / 'lose' を渡すと、そのキャラらしいリアクションの姿になる
const face = (id, act = null) => {
  const key = `${id}/${looks[id]?.skin}/${looks[id]?.accessory}/${act}`;
  faces[key] ??= renderer.portrait(id, { act });
  const c = el('canvas', { width: faces[key].width, height: faces[key].height, className: 'face' });
  c.getContext('2d').drawImage(faces[key], 0, 0);
  return c;
};

const lastStage = () => (Object.hasOwn(STAGES, save.lastStage) ? save.lastStage : 'schoolyard');
function showStages() {
  $('#stages').replaceChildren(...STAGE_IDS.map((id) => {
    const map = el('canvas', { width: 608, height: 296 });
    drawStageMap(map.getContext('2d'), STAGES[id], 608, 296);
    const card = el('button', { className: 'card stage' }, map, el('b', { textContent: T.stages[id][0] }), el('span', { textContent: T.stages[id][1] }));
    card.dataset.stage = id;
    card.onclick = () => {
      remember({ lastStage: id });
      showChars();
    };
    return card;
  }));
  show('stage', $(`[data-stage=${lastStage()}]`));
}

function showChars() {
  $('#chars').replaceChildren(...CHARACTER_IDS.map((id) => {
    const sig = CHARACTERS[id].signature;
    const best = save.best[`${mode}/${id}`];
    const card = el('button', { className: 'card char' },
      face(id),
      el('div', {},
        el('b', { textContent: T.names[id] }), el('i', { textContent: T.roles[id] }),
        el('strong', { textContent: foulName(sig) }), el('span', { textContent: foulNote(sig) }),
        el('em', { textContent: best ? `${'★'.repeat(best.stars)} ${T.best(best.points)}` : '' })));
    card.dataset.id = id;
    card.onclick = () => {
      remember({ lastChar: id });
      newMatch(id);
    };
    return card;
  }));
  show('char', $(`[data-id=${lastChar()}]`));
}

function newMatch(playerId, firstOniId = null) {
  renderer.showHero(playerId);
  match = createMatch({ mode, playerId, stageId: lastStage(), firstOniId });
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

// ラウンドの合間：前のラウンドの結果、次の鬼、共通犯則の選択
function showReady() {
  const prev = match.results.at(-1);
  const over = isMatchOver(match);
  $('#last').hidden = !prev;
  if (prev) {
    $('#outcome').textContent = T[prev.outcome];
    $('#outcome').dataset.good = good(prev);
    $('#lastStats').textContent = summary(prev).join('　');
    const act = good(prev) ? 'win' : 'lose';
    $('#lastFace').replaceChildren(face(match.playerId, act));
    $('#lastLine').textContent = T[act === 'win' ? 'winLines' : 'caughtLines'][match.playerId];
  }
  const n = Math.min(SPEC.rounds, match.results.length + 1);
  $('#roundNo').textContent = T.round(n, SPEC.rounds);
  $('#marks').replaceChildren(...Array.from({ length: SPEC.rounds }, (_, i) => {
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
        el('b', {}, ...(pick || touch ? [] : [el('kbd', { textContent: keyName(KEYS[i] ?? SPECIAL_KEY) })]), foulName(kind)), el('span', { textContent: foulNote(kind) }),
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
  $('#lookHint').textContent = prev ? '' : T.lookHint[touch ? 'touch' : 'keys'];
  $('#ready .back').textContent = prev ? T.quit : T.back;
  show('ready', $('#go'));
}

function go() {
  if (isMatchOver(match)) {
    showFinal();
    return;
  }
  if (mode === 'oni') remember({ lastCommon: { ...save.lastCommon, oni: common } });
  world = startRound(match, common, perksOf(save));
  renderer.useEmotes({ taunt: save.equip.taunt, express: save.equip.express, pay: Math.round(REWARD.taunt * (gainsOf(save).taunt ?? 1)) });
  $('.act.emote').textContent = emoteOf(save.equip.express).icon;
  renderer.reset(world);
  owed = 0;
  overFor = 0;
  show('play');
}

function showFinal() {
  const e = evaluate(match);
  // ポイントを足してから、シーズンを進める（報酬のポイントも同じ残高に入る）
  const paid = payout(e, gainsOf(save));
  const pass = advance({ ...save, points: save.points + paid.total }, e.stars, Date.now());
  const best = record(mode, match.playerId, e, pass.change);
  const act = e.won > 0 || e.stars >= 2 ? 'win' : 'lose';
  renderer.showHero(match.playerId, { act, stage: STAGES[match.stageId] });
  $('#finalLine').textContent = T[act === 'win' ? 'winLines' : 'caughtLines'][match.playerId];
  $('#finalOutcome').textContent = `${T.names[match.playerId]}  ${T.stages[match.stageId][0]}`;
  $('#stars').replaceChildren(...[1, 2, 3].map((n) => el('span', { textContent: '★', className: n <= e.stars ? 'on' : '' })));
  $('#stars').setAttribute('aria-label', `${e.stars} / 3`);
  $('#stats').replaceChildren(...[
    [T.wins[mode], `${e.won} / ${SPEC.rounds}`],
    ...(mode === 'oni' ? [[T.caughtN, `${e.caught} / ${SPEC.rounds * 5}`]] : []),
    [T.fouls, e.fouls], [T.unseenFouls, e.unseenFouls], [T.penalties, e.penalties], [T.score, `${e.score}${best ? `  ${T.newBest}` : ''}`],
  ].map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
  $('#earned').replaceChildren(el('b', { textContent: T.earned(paid.total) }), '  ', el('span', { textContent: T.total(save.points) }),
    el('small', { textContent: Object.entries(T.pays).filter(([k]) => paid[k] > 0).map(([k, name]) => `${name} ${paid[k]}`).join(' + ') }));
  $('#seasonUp').textContent = [pass.xp > 0 ? T.seasonUp(pass.xp) : T.seasonDone,
    ...pass.gained.map((g) => T.reward(rewardKey(g.reward) && g.points ? T.balance(g.points) : rewardName(g.reward)))].join('　');
  $('#nextOni').textContent = mode === 'run' ? T.nextOni(T.names[match.nextOniId]) : '';
  show('final', $('#again'));
}

const back = {
  mode: () => showTitle(), stage: showModes, char: showStages, ready: () => (match.results.length ? showModes() : (dress(menuLooks()), showChars())), final: showModes, shop: () => showTitle('#toShop'), season: () => { dress(menuLooks()); showTitle('#toSeason'); }, custom: () => showTitle('#dress'), settings: () => showTitle('#config'),
};
$('#start').onclick = () => { unlockAudio(); showModes(); };
$('#toShop').onclick = () => { unlockAudio(); goodId = null; showShop(); };
$('#toSeason').onclick = () => { unlockAudio(); showSeason(); };
$('#dress').onclick = () => { unlockAudio(); showCustom(); };
$('#config').onclick = () => { unlockAudio(); showSettings(); };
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
  const mid = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const [x, y] = mid(from);
  let best = null;
  let cost = Infinity;
  for (const b of list) {
    const [bx, by] = mid(b);
    const along = (bx - x) * dx + (by - y) * dy;
    const side = Math.abs((bx - x) * dy) + Math.abs((by - y) * dx);
    if (b === from || along < 4) continue;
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
  if (state !== 'play' && ARROWS[e.code]) {
    e.preventDefault();
    moveFocus(ARROWS[e.code]);
  }
  if (e.code !== 'Escape' && e.code !== 'KeyP') return;
  if (state === 'play') show('pause');
  else if (state === 'pause') show('play');
  else if (e.code === 'Escape') back[state]?.();
});
addEventListener('blur', () => { if (state === 'play') show('pause'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') show('pause'); });

// 縦向きでは遊べない：案内（#rotate）を出し、遊んでいる途中なら一時停止する。
// 横向きに戻すと一時停止の画面になり、「つづける」で再開できる
const portrait = matchMedia('(orientation: portrait)');
$('#rotateMsg').textContent = touch ? T.rotate : T.widen;
let focusBefore = null;
function checkOrientation() {
  const tall = portrait.matches;
  if (tall) {
    if (state === 'play') show('pause');
    focusBefore = document.activeElement;
  }
  for (const e of $$('body > :not(#rotate, script)')) e.inert = tall;
  if (!tall) focusBefore?.focus({ preventScroll: true });
}
portrait.addEventListener('change', checkOrientation);

// 状況に応じて変わる表示：タッチボタンの名前と待ち時間、砂で目がくらんだときのぼかし
const foulButtons = [0, 1, 2].map((i) => $(`.act.foul${i}`));
function syncControls() {
  const me = getPlayer(world);
  $('#game').classList.toggle('blind', me.blind > 0);
  if (!touch) return;
  const slots = slotsOf(me);
  foulButtons.forEach((b, i) => { b.hidden = i >= slots.length - 1; });
  for (const [i, slot] of [...slots, 'taunt', 'seize'].entries()) {
    const f = foulState(world, me, slot);
    const b = i >= slots.length - 1 ? $(`.act.${slot}`) : foulButtons[i];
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
  const foul = i.act?.startsWith('foul') ? me.loadout[me.role]?.[Number(i.act[4])] ?? null : i.act;
  return { x: -i.y * c - i.x * s, y: -i.y * s + i.x * c, dash: i.dash, jump: i.jump, press: i.press, emote: i.emote, foul };
}

let overFor = 0;
function frame(now) {
  const raw = (now - last) / 1000;
  const dt = Math.min(0.1, raw);
  last = now;
  if (state === 'play') {
    renderer.turn(input.look(dt));
    owed += dt;
    while (owed >= STEP) {
      owed -= STEP;
      step(world, steer(input.read()));
      renderer.react(world);
    }
    overFor = world.phase === 'over' ? overFor + dt : 0;
    if (overFor > 1.3) {
      endRound(match, world.result);
      showReady();
    }
  }
  const inField = state === 'play' || state === 'pause' || (state === 'ready' && match.results.length > 0);
  if (inField) syncControls();
  else $('#game').classList.remove('blind');
  renderer.render(world, state === 'pause' ? 0 : dt, inField, raw);
  document.body.classList.toggle('sly', state === 'title' && renderer.sly);
  requestAnimationFrame(frame);
}
dress(menuLooks());
showTitle();
checkOrientation();
requestAnimationFrame(frame);

// 動作確認用（?debug のときだけ）
if (params.has('debug')) window.__rough = { get world() { return world; }, get match() { return match; }, getPlayer, renderer, get looks() { return looks; } };
