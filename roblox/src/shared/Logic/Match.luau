-- 1プレイ＝3ラウンドの、鬼の抽選と評価（星・スコア）
local Characters = require("./Characters")
local Config = require("./Config")
local List = require("./List")

local CHARACTER_IDS = Characters.CHARACTER_IDS
local SCORE = Config.SCORE

-- 次のラウンドの最初の鬼。続けて同じ鬼にはしない
local function drawOni(random, lastOniId)
	local pool = List.filter(CHARACTER_IDS, function(id)
		return id ~= lastOniId
	end)
	return pool[math.floor(random() * #pool) + 1]
end

-- 3ラウンド分の成績 results を、星・スコアにまとめる。
-- mode: "run" / "oni" は元のゲームと同じ数え方。"live" では、1ラウンドの中で逃げる側と鬼の両方になるので、
-- 逃げ切り（run の数え方）と捕獲（oni の数え方）を足し合わせる。1ラウンドの成果は、どちらか良い方で1まで
local function evaluate(mode, results)
	local function sum(k)
		return List.reduce(results, function(n, r)
			return n + r[k]
		end, 0)
	end

	local t = { fouls = sum("fouls"), unseenFouls = sum("unseenFouls"), penalties = sum("penalties") }
	local run = mode ~= "oni"
	local live = mode == "live"
	local won = #List.filter(results, function(r)
		return r.outcome == (if run then "escaped" else "sweep")
	end)
	local caught = sum("caught")
	local rounds = if live
		then List.reduce(results, function(n, r)
			return n + (if r.outcome == "escaped" then 1 else math.min(1, r.caught / r.runners))
		end, 0)
		elseif run then won
		else List.reduce(results, function(n, r)
			return n + r.caught / r.runners
		end, 0)
	local value = rounds * SCORE.roundWeight
		+ math.min(t.fouls, SCORE.foulCap) * SCORE.foul
		+ math.min(t.unseenFouls, SCORE.foulCap) * SCORE.unseen
		- t.penalties * SCORE.penalty
	local stars = if value >= SCORE.star3 then 3 else if value >= SCORE.star2 then 2 else 1
	local base = if run
		then won * SCORE.escapePoints + sum("survived") * SCORE.perSecond
		else caught * SCORE.catchPoints + won * SCORE.sweepPoints + sum("timeLeft") * SCORE.perSecond
	if live then
		base += caught * SCORE.catchPoints
	end
	local score = math.max(
		0,
		List.round(
			base
				+ t.fouls * SCORE.foulPoints
				+ t.unseenFouls * SCORE.unseenPoints
				- t.penalties * SCORE.penaltyPoints
				+ stars * SCORE.starPoints
		)
	)
	return List.merge(t, {
		won = won,
		caught = caught,
		value = value,
		stars = stars,
		score = score,
		taunts = List.reduce(results, function(n, r)
			return n + (r.taunts or 0)
		end, 0),
		tricks = List.reduce(results, function(n, r)
			return n + (r.tricks or 0)
		end, 0),
	})
end

return {
	drawOni = drawOni,
	evaluate = evaluate,
}
