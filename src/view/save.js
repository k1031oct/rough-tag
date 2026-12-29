// 端末内への保存。使えない環境（プライベート閲覧や埋め込み枠）では、その場限りの記録になる。
const KEY = 'rough-tag/v1';
const EMPTY = { points: 0, best: {}, cleared: {}, lastChar: 'pyoko', lastStage: 'schoolyard', lastCommon: {}, looks: {}, volume: 3, lang: null };

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const obj = (v) => (v && typeof v === 'object' ? v : {});
    return {
      ...EMPTY, ...d,
      volume: [0, 1, 2, 3].includes(d.volume) ? d.volume : EMPTY.volume,
      points: Number.isFinite(d.points) ? d.points : 0,
      best: { ...obj(d.best) }, cleared: { ...obj(d.cleared) }, lastCommon: { ...obj(d.lastCommon) }, looks: { ...obj(d.looks) },
    };
  } catch {
    return structuredClone(EMPTY);
  }
}

export const save = load();

function store() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch { /* 保存できなくても遊べる */ }
}

export function remember(change) {
  Object.assign(save, change);
  store();
}

// 1プレイの結果を足す。最高記録（キャラ×モード）を更新したら true
export function record(mode, id, { points, stars, won }) {
  const key = `${mode}/${id}`;
  const better = points > (save.best[key]?.points ?? 0);
  save.points += points;
  if (better) save.best[key] = { points, stars };
  if (won > 0) save.cleared[mode] = true; // クリア＝1ラウンドでも逃げ切り／全員捕獲
  store();
  return better;
}
