// 端末内への保存。使えない環境（プライベート閲覧や埋め込み枠）では、その場限りの記録になる。
import { TRIAL } from '../edition.js';
import { cleanEquip } from '../meta/shop.js';

const KEY = 'rough-tag/v1';
// 保存の形式。2: ポイントが今の換算（meta/economy.js）になった。
// 番号のない保存は、スコアがそのまま貯まっていた頃の残高を含むので、読むときに残高だけ0に直す（REPORT.md の Q30）
const FORMAT = 2;
// points: 使えるポイントの残高 / best: 最高スコア（points はスコアの値。以前の保存と形をそろえている）
// sense: カメラの感度の段階（view/input.js の SENSE の番号）
// owned: 手に入れた物 { 'skill/…' | 'emote/…' | 'skin/キャラ/スキン': true } / season: { no, xp }
const EMPTY = { format: FORMAT, points: 0, owned: {}, equip: cleanEquip({ owned: {} }), season: null, best: {}, cleared: {}, lastChar: 'pyoko', lastStage: 'schoolyard', lastCommon: {}, looks: {}, volume: 3, sense: 2, lang: null };

function load() {
  if (TRIAL) return structuredClone(EMPTY); // 体験版は端末に何も残さず、通常版の保存も読まない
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

function store() {
  if (TRIAL) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch { /* 保存できなくても遊べる */ }
}

export function remember(change) {
  Object.assign(save, change);
  store();
}

// 1プレイの結果を残す。ポイントとシーズンの進みは change にまとめて渡す。最高記録（キャラ×モード）を更新したら true
export function record(mode, id, { score, stars, won }, change = {}) {
  const key = `${mode}/${id}`;
  const better = score > (save.best[key]?.points ?? 0);
  Object.assign(save, change);
  if (better) save.best[key] = { points: score, stars };
  if (won > 0) save.cleared[mode] = true; // クリア＝1ラウンドでも逃げ切り／全員捕獲
  store();
  return better;
}
