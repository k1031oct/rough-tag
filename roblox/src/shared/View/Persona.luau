local List = require("../Logic/List")
-- キャラごとの動きの癖。animate.js が作った基本の姿勢 p を、性格に合わせて書き換える（見た目だけ）。
--
-- p: tip 全身の倒れ / lift 高さ / shift 前後 / lean 前傾 / roll 左右の傾き / bob 弾み / squash 縦の伸び
--    headX・headY・headZ 頭 / armX・legX [右, 左]（負の値で前へ） / armZ 腕の開き（数値か [右, 左]） / spin 体の向き / tailX しっぽ
-- c: t 時刻 / s 歩きの強さ 0〜1 / fast ダッシュ中 / swing 足の振り -1〜1 / step 歩みの位相 / since 今の動きに入ってからの時間
--
-- color: 名札と固有犯則の演出の色 / rate: 足の運びの速さ / flop: 走るときの頭と腕の揺れの大きさ / walk: 歩き方 / idle: 立っているときの仕草
-- held: つかまれたときのもがき方 / lose: つかまった後 / win: 勝ったとき / loseMood: つかまった後の表情
local sin = math.sin
local cos = math.cos
local abs = math.abs
local max = math.max
local min = math.min
local PI = math.pi

-- period 秒ごとに length 秒だけ 1 になる、角の丸い山
local function pulse(t, period, length)
	local q = t % period
	return if q < length then min(1, q * 5, (length - q) * 5) else 0
end

local function side(v, i)
	return if type(v) == "table" then v[i + 1] else v
end

local function blend(p, g, to)
	for k in to do
		local pair = List.isArray(to[k]) or List.isArray(p[k])
		local function mix(from, goal)
			return from + (goal - from) * g
		end

		p[k] = if pair
			then List.map({ 0, 1 }, function(i)
				return mix(side(p[k], i) or 0, side(to[k], i))
			end)
			else mix(p[k] or 0, to[k])
	end
end

local function beat(v)
	return { max(0, sin(v)), max(0, -sin(v)) }
end
-- 右、左、右、左……
local PERSONA = {
	-- とぼけた忍び屋：地面をかくように、低く小走り。立つと左右をうかがう。つかまると死んだふり
	dogu = {
		color = "#c9824f",
		rate = 1.45,
		flop = 0.8,
		loseMood = "normal",
		walk = function(p, arg)
			local s = arg.s
			local swing = arg.swing
			blend(p, s, {
				lean = 0.42,
				bob = 1.2,
				roll = swing * 0.1,
				headX = -0.3,
				headZ = 0,
				armX = { -1 + swing * 0.8, -1 - swing * 0.8 },
				armZ = 0.42,
				squash = 0.97,
			})
		end,
		idle = function(p, arg)
			local t = arg.t
			local g = pulse(t, 5.6, 2.8)
			blend(p, g, { lean = 0.24, squash = 0.96, headX = -0.08, armX = { -0.9, -0.9 }, armZ = -0.1 })
			p.headY = sin(t * 2.7) * 0.85 * g
		end,
		held = function(p, arg)
			local t = arg.t
			local twitch = pulse(t, 0.7, 0.16)
			p.lift = 2
			p.roll = 0.1 + twitch * 0.16
			p.lean = -0.12
			p.headX = 0.5
			p.headZ = 0.42
			p.armX = { 0.1, 0.1 }
			p.armZ = 0.12 + twitch * 0.5
			p.legX = { 0.1, -0.1 - twitch * 0.6 }
			p.squash = 1.04
		end,
		lose = function(p, arg)
			local t = arg.t
			local twitch = pulse(t, 2.6, 0.3)
			p.tip = 1.48
			p.lift = 12
			p.shift = -28
			p.lean = 0
			p.headX = -0.15
			p.armX = { -0.5, -0.5 }
			p.armZ = 1.35
			p.legX = { 0.2 + twitch * 0.5, 0.2 }
		end,
		win = function(p, arg)
			local t = arg.t
			p.lean = 0.05
			p.headZ = sin(t * 2) * 0.16
			p.headX = 0.06
			p.armX = { -1.3, -1.3 }
			p.armZ = -0.3 + abs(sin(t * 5)) * 0.42
			p.bob = 0
			p.squash = 1 + sin(t * 10) * 0.015
		end,
	},
	-- はしゃぐ負けず嫌い：両足をそろえて跳ねて走る。じっとしていられない。つかまると地団駄
	pyoko = {
		color = "#ff5464",
		rate = 1,
		flop = 1,
		loseMood = "scared",
		walk = function(p, arg)
			local s = arg.s
			local step = arg.step
			local h = abs(sin(step * 0.5))
			local kick = cos(step * 0.5) * (if sin(step * 0.5) < 0 then -1 else 1)
			blend(p, s, {
				bob = h * 15,
				roll = 0,
				lean = 0.2 + kick * 0.12,
				headX = -0.1 - kick * 0.12,
				headZ = 0,
				armX = { 0.5 - h * 1.5, 0.5 - h * 1.5 },
				armZ = 0.45,
				legX = { kick * 1.1, kick * 1.1 },
				squash = 0.88 + h * 0.24,
			})
		end,
		idle = function(p, arg)
			local t = arg.t
			local g = pulse(t, 3.2, 1.3)
			p.bob += abs(sin(t * 7.2)) * 11 * g
			p.squash += (abs(sin(t * 7.2)) - 0.4) * 0.14 * g
			p.legX = { 0, -max(0, sin(t * 16)) * 0.4 * (1 - g) } -- 待ちきれずに足を鳴らす
			p.headZ = sin(t * 1.6) * 0.16
		end,
		held = function(p, arg)
			local t = arg.t
			p.lift = 5
			p.lean = 0.1 + sin(t * 24) * 0.16
			p.roll = 0
			p.headZ = sin(t * 24) * 0.12
			p.armX = { -2.3 + sin(t * 30) * 0.5, -2.3 - sin(t * 30) * 0.5 }
			p.armZ = 0.6
			p.legX = { sin(t * 44) * 1.2, -sin(t * 44) * 1.2 }
			p.squash = 1.05
		end,
		lose = function(p, arg)
			local t = arg.t
			local a, b = table.unpack(beat(t * 15))
			p.bob = (a + b) * 3
			p.lean = 0.22
			p.headX = 0.2
			p.headZ = sin(t * 15) * 0.14
			p.armX = { -1.9 * a - 0.2, -1.9 * b - 0.2 }
			p.armZ = 0.5
			p.legX = { -1 * a, -1 * b }
			p.squash = 0.96
		end,
		win = function(p, arg)
			local t = arg.t
			local h = abs(sin(t * 5))
			p.bob = h * 26
			p.squash = 0.86 + h * 0.28
			p.armX = { -0.3, -0.3 }
			p.armZ = 1.5 + h * 0.8
			p.legX = { 0.5 * h, -0.5 * h }
			p.headX = -0.15
			p.spin = if math.floor(t * 5 / PI) % 3 == 2 then t * 5 % PI * 2 else 0
		end,
	},
	-- 食えない口達者：もみ手をしながら、腹を突き出して忍び足。立つと腹つづみ。つかまると土下座
	tanukeru = {
		color = "#f0b445",
		rate = 0.74,
		flop = 1.1,
		loseMood = "happy",
		walk = function(p, arg)
			local s = arg.s
			local swing = arg.swing
			local fast = arg.fast
			blend(p, s, {
				lean = if fast then 0.12 else -0.16,
				roll = swing * 0.27,
				headX = 0.12,
				headZ = -swing * 0.1,
				bob = abs(swing) * 6,
				armX = { -1.2 + swing * 0.14, -1.2 - swing * 0.14 },
				armZ = -0.22,
				legX = { -swing * 1.35, swing * 1.35 },
			})
		end,
		idle = function(p, arg)
			local t = arg.t
			local a, b = table.unpack(beat(t * 11))
			blend(p, pulse(t, 4.8, 2.6), {
				lean = -0.24,
				headX = 0.1,
				armX = { -0.7 - a * 0.8, -0.7 - b * 0.8 },
				armZ = 0.02,
				squash = 1 + sin(t * 22) * 0.035,
			})
		end,
		held = function(p, arg)
			local t = arg.t
			p.lift = 3
			p.lean = 0.12
			p.roll = sin(t * 9) * 0.1
			p.headX = 0.1 + sin(t * 17) * 0.24
			p.armX = { -1.9 + sin(t * 17) * 0.2, -1.9 + sin(t * 17) * 0.2 }
			p.armZ = -0.4
			p.legX = { sin(t * 14) * 0.5, -sin(t * 14) * 0.5 }
		end,
		lose = function(p, arg)
			local t = arg.t
			local bow = 0.5 + 0.5 * sin(t * 2.6)
			p.lift = -7
			p.lean = 0.14 + bow * 0.75
			p.headX = 0.1 + bow * 0.2
			p.armX = { -1.5 - bow * 0.8, -1.5 - bow * 0.8 }
			p.armZ = 0.05
			p.legX = { -1.35, -1.35 }
			p.squash = 0.94
		end,
		win = function(p, arg)
			local t = arg.t
			local a, b = table.unpack(beat(t * 9))
			p.lean = -0.22
			p.roll = sin(t * 4.5) * 0.24
			p.bob = abs(sin(t * 4.5)) * 7
			p.spin = sin(t * 2.25) * 0.6
			p.headZ = -sin(t * 4.5) * 0.2
			p.armX = { -0.6 - a, -0.6 - b }
			p.armZ = 0.05
			p.legX = { -a * 0.7, -b * 0.7 }
		end,
	},
	-- けんかっ早い正面突破：腕を振って、のしのし踏み鳴らす。立つとシャドーボクシング。つかまると大暴れ
	hariki = {
		color = "#ff8a3c",
		rate = 0.92,
		flop = 0.9,
		loseMood = "foul",
		walk = function(p, arg)
			local s = arg.s
			local swing = arg.swing
			local step = arg.step
			local h = abs(cos(step))
			blend(p, s, {
				lean = 0.3,
				roll = swing * 0.12,
				bob = h * 8,
				squash = 0.86 + h * 0.2,
				headX = -0.22,
				headZ = 0,
				armX = { -0.5 + swing * 1.4, -0.5 - swing * 1.4 },
				armZ = 0.62,
				legX = { -swing * 1.25, swing * 1.25 },
			})
		end,
		idle = function(p, arg)
			local t = arg.t
			local g = pulse(t, 3.8, 2)
			local a, b = table.unpack(beat(t * 14))
			blend(p, g, {
				lean = 0.22,
				roll = sin(t * 14) * 0.12,
				bob = abs(sin(t * 14)) * 3,
				headX = -0.1,
				armX = { -0.7 - a * 1, -0.7 - b * 1 },
				armZ = 0.2,
				legX = { 0.35, -0.35 },
			})
		end,
		held = function(p, arg)
			local t = arg.t
			p.lift = 5
			p.roll = sin(t * 31) * 0.34
			p.lean = sin(t * 23) * 0.28
			p.headZ = sin(t * 27) * 0.35
			p.armX = { sin(t * 38) * 2, -sin(t * 38) * 2 }
			p.armZ = 1.1
			p.legX = { sin(t * 40) * 1.2, -sin(t * 40) * 1.2 }
			p.squash = 1 + sin(t * 31) * 0.1
		end,
		lose = function(p, arg)
			local t = arg.t
			p.tip = -1.45
			p.lift = 11 + abs(sin(t * 11)) * 3
			p.shift = 28
			p.lean = 0
			p.roll = sin(t * 11) * 0.12
			p.headZ = sin(t * 11) * 0.3
			p.armX = { sin(t * 22) * 0.9, -sin(t * 22) * 0.9 }
			p.armZ = 1.3
			p.legX = { -0.6 + sin(t * 22) * 0.7, -0.6 - sin(t * 22) * 0.7 }
		end,
		win = function(p, arg)
			local t = arg.t
			local h = abs(sin(t * 6))
			p.lean = -0.2
			p.headX = -0.3
			p.bob = h * 6
			p.squash = 0.92 + h * 0.16
			p.armX = { -0.4, -0.4 }
			p.armZ = 1.7 + h * 0.6
			p.legX = { 0.25, -0.25 }
		end,
	},
	-- のんき者：左右にゆらゆら、よたよた歩く。立つとうとうとして、はっと起きる。つかまっても寝る
	puko = {
		color = "#b98cf0",
		rate = 0.64,
		flop = 1.25,
		loseMood = "normal",
		walk = function(p, arg)
			local s = arg.s
			local swing = arg.swing
			local step = arg.step
			blend(p, s, {
				lean = -0.05,
				roll = swing * 0.38,
				bob = abs(swing) * 3,
				headX = 0.05,
				headZ = sin(step - 0.9) * 0.28,
				armX = { swing * 0.25, -swing * 0.25 },
				armZ = 0.5,
				legX = { -swing * 0.75, swing * 0.75 },
				squash = 1 + abs(swing) * 0.05,
			})
			p.tailZ = -swing * 0.35 * s
		end,
		idle = function(p, arg)
			local t = arg.t
			local k = t % 6.5 / 6.5 -- だんだん頭が落ちて、はっと戻る
			p.headX = if k < 0.86 then k * k * 0.85 else -0.22
			p.headZ = if k < 0.86 then k * 0.3 else 0
			p.lean = if k < 0.86 then k * 0.14 else -0.12
			p.squash = 1 + sin(t * 1.5) * 0.05
			p.tailZ = sin(t * 1.1) * 0.22
		end,
		held = function(p, arg)
			local t = arg.t
			p.lift = 5
			p.roll = sin(t * 6) * 0.28
			p.lean = -0.05
			p.headZ = sin(t * 6 + 1) * 0.3
			p.armX = { -0.3, -0.3 }
			p.armZ = 2.2
			p.legX = { sin(t * 6) * 0.5, sin(t * 6 + 0.6) * 0.5 }
		end,
		lose = function(p, arg)
			local t = arg.t
			p.lift = -6
			p.lean = 0.14
			p.headX = 0.42 + sin(t * 1.5) * 0.08
			p.headZ = 0.34
			p.armX = { -0.35, -0.35 }
			p.armZ = 0.12
			p.legX = { -1.35, -1.35 }
			p.squash = 0.98 + sin(t * 1.5) * 0.07
		end,
		win = function(p, arg)
			local t = arg.t
			p.spin = t * 2.2
			p.bob = abs(sin(t * 2.2)) * 5
			p.roll = sin(t * 4.4) * 0.14
			p.headZ = sin(t * 2.2) * 0.2
			p.armX = { -0.4, -0.4 }
			p.armZ = 1.25
			p.tailX = 0.1
		end,
	},
	-- 気取り屋：翼を後ろへ流し、頭を低くしてすべるように走る。立つと羽づくろい。つかまるとそっぽを向く
	kuroe = {
		color = "#6f9bff",
		rate = 1.2,
		flop = 0.45,
		loseMood = "normal",
		walk = function(p, arg)
			local t = arg.t
			local s = arg.s
			local swing = arg.swing
			local fast = arg.fast
			blend(p, s, {
				lean = if fast then 0.72 else 0.48,
				bob = 1.5,
				roll = swing * 0.05,
				headX = if fast then -0.62 else -0.42,
				headZ = 0,
				armX = { 1, 1 },
				armZ = (if fast then 1 else 0.55) + sin(t * 20) * 0.05,
				legX = { -swing * 1.1, swing * 1.1 },
				squash = 1,
			})
		end,
		idle = function(p, arg)
			local t = arg.t
			local g = pulse(t, 5, 2.6)
			blend(
				p,
				g,
				{ headX = 0.28 + sin(t * 13) * 0.09, headZ = 0.2, lean = -0.05, armX = { -0.25, 0 }, armZ = { 0.95, 0.15 } }
			)
			p.headY = 0.95 * g + (1 - g) * sin(t * 0.6) * 0.3
		end,
		held = function(p, arg)
			local t = arg.t
			p.lift = 7
			p.lean = -0.08
			p.roll = sin(t * 20) * 0.08
			p.headX = -0.15
			p.headY = 0.55
			p.armX = { 0, 0 }
			p.armZ = 1.25 + sin(t * 38) * 0.75
			p.legX = { 0.4, 0.2 }
		end,
		lose = function(p, arg)
			local t = arg.t
			local shrug = pulse(t, 3.4, 0.9)
			p.lift = -4
			p.spin = 2.5
			p.lean = -0.05
			p.headX = -0.12 + shrug * 0.2
			p.headY = -0.35 - shrug * 0.25
			p.armX = { 0.1, 0.1 }
			p.armZ = 0.15 + shrug * 0.7
			p.legX = { -0.9, -0.9 }
		end,
		win = function(p, arg)
			local t = arg.t
			local g = pulse(t, 2.8, 1.7)
			p.headX = -0.18
			p.armX = { 0, 0 }
			p.armZ = 0.2
			blend(p, g, { lean = 0.62, headX = 0.2, armX = { -1.1, 0.3 }, armZ = { -0.25, 1.35 }, legX = { 0.35, -0.2 } })
		end,
	},
}

-- 固有犯則の見せ場。短い動きなので、出した後もしばらくこの姿勢を保つ（操作はもう利く）
local FLAIR = { burrow = { "emerge", 0.5 }, decoy = { "decoy", 0.55 }, cloud = { "cloud", 0.6 } }

return {
	pulse = pulse,
	PERSONA = PERSONA,
	FLAIR = FLAIR,
}
