// 端末内への保存。使えない環境（プライベート閲覧や埋め込み枠）では、その場限りの記録になる。
import { TRIAL } from '../edition.js';
import { cleanEquip } from '../meta/shop.js';

const KEY = 'rough-tag/v1';
const TRIAL_KEY = 'rough-tag/trial'; // 体験版が残すのは、操作の好み（音量・言語・カメラの感度）だけ
// 保存の形式。2: ポイントが今の換算（meta/economy.js）になった。
// 番号のない保存は、スコアがそのまま貯まっていた頃の残高を含むので、読むときに残高だけ0に直す（REPORT.md の Q30）
const FORMAT = 2;
// points: 使えるポイントの残高 / best: 最高スコア（points はスコアの値。以前の保存と形をそろえている）
// sense: カメラの感度の段階（view/input.js の SENSE の番号）
// owned: 手に入れた物 { 'skill/…' | 'emote/…' | 'skin/キャラ/スキン': true } / season: { no, xp }
const EMPTY = { format: FORMAT, points: 0, owned: {}, equip: cleanEquip({ owned: {} }), season: null, best: {}, cleared: {}, lastChar: 'pyoko', lastStage: 'schoolyard', lastCommon: {}, looks: {}, volume: 3, sense: 2, lang: null };

// 体験版：音量・言語・カメラの感度だけを読む。通常版の保存は読まない
function loadTrial() {
  const data = structuredClone(EMPTY);
  try {
    const d = JSON.parse(localStorage.getItem(TRIAL_KEY)) ?? {};
    if ([0, 1, 2, 3].includes(d.volume)) data.volume = d.volume;
    if (['ja', 'en'].includes(d.lang)) data.lang = d.lang;
    if ([0, 1, 2, 3, 4].includes(d.sense)) data.sense = d.sense;
  } catch { /* 読めなければ、初期の設定で始める */ }
  return data;
}

function load() {
  if (TRIAL) return loadTrial();
  try {
    const d = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const obj = (v) => (v && typeof v === 'object' ? v : {});
    const data = {
      ...EMPTY, ...d, format: FORMAT,
      volume: [0, 1, 2, 3].includes(d.volume) ? d.volume : EMPTY.volume,
      sense: [0, 1, 2, 3, 4].includes(d.sense) ? d.sense : EMPTY.sense,
      points: d.format >= FORMAT && Number.isFinite(d.points) ? Math.max(0, Math.floor(d.points)) : 0,
      owned: { ...obj(d.owned) },
      season: Number.isInteger(d.season?.no) && Number.isFinite(d.season.xp) && d.season.xp >= 0 ? { no: d.season.no, xp: d.season.xp } : null,
      best: { ...obj(d.best) }, cleared: { ...obj(d.cleared) }, lastCommon: { ...obj(d.lastCommon) }, looks: { ...obj(d.looks) },
    };
    return { ...data, equip: cleanEquip(data) };
  } catch {
    return structuredClone(EMPTY);
  }
}

export const save = load();

function store(change) {
  if (TRIAL && !('volume' in change || 'lang' in change || 'sense' in change)) return; // ポイント・持ち物・記録・選んだキャラは残さない
  try {
    if (TRIAL) localStorage.setItem(TRIAL_KEY, JSON.stringify({ volume: save.volume, lang: save.lang, sense: save.sense }));
    else localStorage.setItem(KEY, JSON.stringify(save));
  } catch { /* 保存できなくても遊べる */ }
}

export function remember(change) {
  Object.assign(save, change);
  store(change);
}

// 1プレイの結果を残す。ポイントとシーズンの進みは change にまとめて渡す。最高記録（キャラ×モード）を更新したら true
export function record(mode, id, { score, stars, won }, change = {}) {
  const key = `${mode}/${id}`;
  const better = score > (save.best[key]?.points ?? 0);
  Object.assign(save, change);
  if (better) save.best[key] = { points: score, stars };
  if (won > 0) save.cleared[mode] = true; // クリア＝1ラウンドでも逃げ切り／全員捕獲
  store(change);
  return better;
}
