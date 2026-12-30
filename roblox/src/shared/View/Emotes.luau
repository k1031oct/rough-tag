-- エモートの姿勢。品ぞろえと値段は meta/shop.js。p と t の意味は persona.js と同じ（見た目だけ）。
-- どのキャラでも同じ動きにして、体つきの違いで個性を出す。
local sin = math.sin
local cos = math.cos
local abs = math.abs
local max = math.max
local min = math.min
local PI = math.pi
local function beat(v)
	return { max(0, sin(v)), max(0, -sin(v)) }
end

local EMOTE_POSES = {
	-- 身を乗り出して、両手を耳の横でひらひら
	tongue = {
		mood = "foul",
		pose = function(p, arg)
			local t = arg.t
			p.lean = 0.34
			p.headX = -0.28
			p.headZ = sin(t * 13) * 0.26
			p.bob = abs(sin(t * 13)) * 3
			p.roll = 0
			p.armX = { -0.4, -0.4 }
			p.armZ = 2.25 + sin(t * 26) * 0.3
			p.legX = { 0.2, -0.2 }
		end,
	},
	-- 背を向けて、お尻を左右に
	butt = {
		mood = "foul",
		pose = function(p, arg)
			local t = arg.t
			p.spin = PI
			p.lean = 0.62
			p.headX = -0.45
			p.headY = 0.8
			p.roll = sin(t * 17) * 0.3
			p.bob = abs(sin(t * 17)) * 4
			p.armX = { -0.9, -0.9 }
			p.armZ = 0.2
			p.tailX = -0.25
			p.tailZ = sin(t * 17) * 0.6
			p.squash = 0.92
		end,
	},
	-- 手拍子しながら、左右に体をゆする
	clap = {
		mood = "happy",
		pose = function(p, arg)
			local t = arg.t
			p.lean = -0.08
			p.roll = sin(t * 7) * 0.2
			p.headZ = -sin(t * 7) * 0.22
			p.bob = abs(sin(t * 7)) * 6
			p.armX = { -1.45, -1.45 }
			p.armZ = -0.12 + abs(cos(t * 14)) * 0.5
			p.legX = { 0, 0 }
		end,
	},
	-- 座り込んで、頭をこっくり
	nap = {
		mood = "normal",
		pose = function(p, arg)
			local t = arg.t
			p.lift = -6
			p.lean = 0.1
			p.roll = 0
			p.bob = 0
			p.headX = 0.3 + sin(t * 2.4) * 0.16
			p.headZ = 0.32
			p.armX = { -0.35, -0.35 }
			p.armZ = 0.12
			p.legX = { -1.35, -1.35 }
			p.squash = 0.98 + sin(t * 2.4) * 0.06
		end,
	},
	-- 片手を上げて、その場で回る
	spin = {
		mood = "happy",
		pose = function(p, arg)
			local t = arg.t
			p.spin = t * 11
			p.lean = 0
			p.roll = 0.12
			p.bob = 4 + abs(sin(t * 5.5)) * 8
			p.headX = -0.18
			p.armX = { -0.2, -0.2 }
			p.armZ = { 2.5, 0.9 }
			p.legX = { 0.5, -0.1 }
		end,
	},
	-- 片手を大きくふる
	wave = {
		mood = "happy",
		pose = function(p, arg)
			local t = arg.t
			p.lean = -0.04
			p.roll = sin(t * 5) * 0.08
			p.bob = abs(sin(t * 5)) * 4
			p.headZ = 0.16
			p.headX = -0.1
			p.armX = { -0.2, 0 }
			p.armZ = { 2.3 + sin(t * 12) * 0.45, 0.3 }
			p.legX = { 0, 0 }
		end,
	},
	bow = {
		mood = "normal",
		pose = function(p, arg)
			local t = arg.t
			local k = 0.5 - 0.5 * cos(min(1, t % 1.8 / 1.5) * PI * 2)
			p.lean = k * 0.85
			p.headX = k * 0.3
			p.headZ = 0
			p.roll = 0
			p.bob = 0
			p.armX = { k * 0.6, k * 0.6 }
			p.armZ = 0.1
			p.legX = { 0, 0 }
		end,
	},
	-- 腕を交互に上げて、足踏み
	dance = {
		mood = "happy",
		pose = function(p, arg)
			local t = arg.t
			local a, b = table.unpack(beat(t * 8))
			p.lean = 0
			p.roll = sin(t * 8) * 0.22
			p.spin = sin(t * 4) * 0.7
			p.bob = (a + b) * 9
			p.headZ = -sin(t * 8) * 0.24
			p.armX = { -0.3, -0.3 }
			p.armZ = { 0.4 + a * 2, 0.4 + b * 2 }
			p.legX = { -a * 0.8, -b * 0.8 }
			p.squash = 0.92 + (a + b) * 0.14
		end,
	},
	-- 両手で目をこする
	cry = {
		mood = "scared",
		pose = function(p, arg)
			local t = arg.t
			p.lean = 0.2
			p.headX = 0.26
			p.headZ = sin(t * 15) * 0.1
			p.roll = 0
			p.bob = abs(sin(t * 15)) * 2
			p.armX = { -2.2 + sin(t * 15) * 0.14, -2.2 - sin(t * 15) * 0.14 }
			p.armZ = -0.3
			p.legX = { 0.1, -0.1 }
			p.squash = 0.94
		end,
	},
	-- 両手を上げて跳ねる
	cheer = {
		mood = "happy",
		pose = function(p, arg)
			local t = arg.t
			local h = abs(sin(t * 6))
			p.lean = -0.12
			p.roll = 0
			p.headX = -0.28
			p.headZ = sin(t * 6) * 0.1
			p.bob = h * 20
			p.armX = { -0.2, -0.2 }
			p.armZ = 1.9 + h * 0.7
			p.legX = { 0.4 * h, -0.4 * h }
			p.squash = 0.88 + h * 0.24
		end,
	},
}

return {
	EMOTE_POSES = EMOTE_POSES,
}
