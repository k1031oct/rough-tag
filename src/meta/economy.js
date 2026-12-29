// ポイント（わるだくみポイント）の計算。遊んで稼ぐゲーム内の通貨で、お金では買えない。
// 数値はすべて仮（REPORT.md に一覧あり）
export const REWARD = {
  stars: [20, 50, 100], // マッチのクリア報酬：星1・2・3
  round: 20, // ラウンドのクリア報酬：逃げ切り・全員捕獲の1回ごと
  scorePerPoint: 10, // スコア10につき1ポイント（端数は切り捨て）
  taunt: 10, // あおりの成功1回ごと（1ラウンドの上限は logic/config.js の FOULS.taunt.max）
};

// result: match.js の evaluate の戻り値 / gains: 装備したスキルの倍率 { clear, taunt, all }
export function payout({ stars, won, score, taunts }, { clear = 1, taunt = 1, all = 1 } = {}) {
  const part = {
    clear: Math.round((REWARD.stars[stars - 1] + won * REWARD.round) * clear),
    score: Math.floor(score / REWARD.scorePerPoint),
    taunt: Math.round(taunts * REWARD.taunt * taunt),
  };
  const sum = part.clear + part.score + part.taunt;
  const total = Math.round(sum * all);
  return { ...part, bonus: total - sum, total };
}
