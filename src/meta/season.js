// シーズン報酬（無料のみ）。1プレイを終えるたびに進み、段階に届いた報酬はその場で自動的に受け取る。
// 期間は端末の時計だけで決まる（通信なし）。数値はすべて仮（REPORT.md に一覧あり）
//
// 状態 state は保存データの一部：{ points, owned, season: { no, xp } }
const DAY = 24 * 60 * 60 * 1000;
export const SEASON = {
  start: Date.UTC(2026, 11, 29), // シーズン1の初日（UTC）
  days: 56, // 8週間
  step: 150, // 1段階に必要なシール
  perMatch: 30, // 1プレイ（3ラウンド）を終えるごと
  perStar: 10, // 星1つごと
  again: 100, // すでに持っている報酬の代わりに入るポイント
};

// skin: 'キャラ/スキン'（view/cosmetics.js） / emote: shop.js の EMOTES
export const TRACK = [
  { points: 100 },
  { skin: 'pyoko/matsuri' },
  { emote: 'spin' },
  { skin: 'hariki/matsuri' },
  { skin: 'puko/matsuri' },
  { points: 200 },
  { skin: 'dogu/matsuri' },
  { emote: 'cheer' },
  { skin: 'tanukeru/matsuri' },
  { skin: 'kuroe/matsuri' },
  { skin: 'pyoko/hoshi' },
  { skin: 'tanukeru/hoshi' },
  { skin: 'puko/hoshi' },
  { skin: 'hariki/hoshi' },
  { skin: 'dogu/hoshi' },
  { skin: 'kuroe/hoshi' },
  { skin: 'wafuru/matsuri' },
  { skin: 'myaro/matsuri' },
  { skin: 'wafuru/hoshi' },
  { skin: 'myaro/hoshi' },
];
export const FULL = TRACK.length * SEASON.step;

export const seasonAt = (now) => Math.max(1, Math.floor((now - SEASON.start) / DAY / SEASON.days) + 1);
export const daysLeft = (now) => Math.max(1, Math.ceil((SEASON.start + seasonAt(now) * SEASON.days * DAY - now) / DAY));
export const levelOf = (xp) => Math.min(TRACK.length, Math.floor(xp / SEASON.step));
export const endOf = (now) => SEASON.start + seasonAt(now) * SEASON.days * DAY;
export const xpFor = (stars) => SEASON.perMatch + stars * SEASON.perStar;
export const rewardKey = (r) => (r.skin ? `skin/${r.skin}` : r.emote ? `emote/${r.emote}` : null);

// いまのシーズンの進み具合。シーズンが変わっていたら0から（手に入れた報酬はなくならない）
export const current = (state, now) => (state.season?.no === seasonAt(now) ? state.season : { no: seasonAt(now), xp: 0 });

// 次の報酬まで。left: 残りのシール / plays: そこまでのプレイ回数 [少なくて, 多くて]。全部そろっていれば null
export function ahead(xp) {
  if (xp >= FULL) return null;
  const left = SEASON.step - (xp % SEASON.step);
  return { left, plays: [Math.ceil(left / xpFor(3)), Math.ceil(left / xpFor(1))] };
}

// 1プレイ分を進める。gained: 今回届いた報酬 [{ level, reward, points }]（points は実際に入ったポイント）
export function advance(state, stars, now) {
  const { no, xp } = current(state, now);
  const next = Math.min(FULL, xp + xpFor(stars));
  const owned = { ...state.owned };
  let { points } = state;
  const gained = [];
  for (let i = levelOf(xp); i < levelOf(next); i++) {
    const reward = TRACK[i];
    const key = rewardKey(reward);
    const paid = key === null ? reward.points : owned[key] ? SEASON.again : 0;
    if (key) owned[key] = true;
    points += paid;
    gained.push({ level: i + 1, reward, points: paid });
  }
  return { change: { points, owned, season: { no, xp: next } }, gained, xp: next - xp };
}
