local List = require("../Logic/List")
-- ポイント（わるだくみポイント）の計算。遊んで稼ぐゲーム内の通貨で、お金では買えない。
-- 数値はすべて仮（REPORT.md に一覧あり）
local REWARD = {
	stars = { 20, 50, 100 }, -- マッチのクリア報酬：星1・2・3
	round = 20, -- ラウンドのクリア報酬：逃げ切り・全員捕獲の1回ごと
	scorePerPoint = 10, -- スコア10につき1ポイント（端数は切り捨て）
	taunt = 10, -- あおりの成功1回ごと（1ラウンドの上限は logic/config.js の FOULS.taunt.max）
	trick = 1, -- ギミック技の1点ごと（技ごとの点と1ラウンドの上限は logic/config.js の TRICKS と TRICK_RULE）
}

-- result: match.js の evaluate の戻り値 / gains: 装備したスキルの倍率 { clear, score, taunt, trick, all }
local function payout(arg, arg1)
	local stars = arg.stars
	local won = arg.won
	local score = arg.score
	local taunts = arg.taunts
	local tricks = if arg.tricks == nil then 0 else arg.tricks
	arg1 = arg1 or {}
	local clear = if arg1.clear == nil then 1 else arg1.clear
	local scoring = if arg1.score == nil then 1 else arg1.score
	local taunt = if arg1.taunt == nil then 1 else arg1.taunt
	local trick = if arg1.trick == nil then 1 else arg1.trick
	local all = if arg1.all == nil then 1 else arg1.all
	local part = {
		clear = List.round(((REWARD.stars[stars] or 0) + won * REWARD.round) * clear),
		score = List.round(math.floor(score / REWARD.scorePerPoint) * scoring),
		taunt = List.round(taunts * REWARD.taunt * taunt),
		trick = List.round(tricks * REWARD.trick * trick),
	}
	local sum = part.clear + part.score + part.taunt + part.trick
	local total = List.round(sum * all)
	return List.merge(part, { bonus = total - sum, total = total })
end

return {
	REWARD = REWARD,
	payout = payout,
}
