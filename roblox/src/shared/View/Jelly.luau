-- ぐにゃぐにゃの素。体の各部をばねでつなぎ、動きに遅れ・行き過ぎ・余韻を付ける（見た目だけ。描画にも依存しない）。
local max = math.max
local min = math.min
local exp = math.exp
local sqrt = math.sqrt

-- ばね。x が目標 to を追い、行き過ぎてから落ち着く。rate: 速さ / damp: 1未満で揺れが残る
-- コマ落ちしても暴れないよう、細かく刻んで進める
local TICK = 1 / 120
local function spring(x)
	if x == nil then
		x = 0
	end
	return { x = x, v = 0 }
end

local function pull(s, to, rate, damp, dt)
	local n = math.ceil(dt / TICK)
	local h = if n ~= 0 then dt / n else 0
	for i = 0, n - 1 do
		s.v += (rate * rate * (to - s.x) - 2 * damp * rate * s.v) * h
		s.x += s.v * h
	end
	return s.x
end

-- 体重移動：足（go: 0〜1.5）に体が遅れてついてくる。走り出しは後ろへ残り、止まると前へつんのめる
local function weight(s, go, dt)
	return max(-0.6, min(0.6, (pull(s, go, 9, 0.42, dt) - go) * 0.55))
end

-- つぶれ：強さ power の衝撃を与えると、体が沈み、弾んで戻る。負の値なら伸びる
local function bump(s, power)
	s.v += power * 24
end

local function sink(s, dt)
	return max(-0.24, min(0.42, pull(s, 0, 21, 0.2, dt)))
end

-- 溜め：出の早い動作の前に、一瞬だけ反対へ引く。1 → 0
local WIND = 0.075
local function windup(since)
	return max(0, 1 - since / WIND) ^ 0.5
end

-- 気絶の崩れ方。0: 立っている → 1: 骨が抜けたように座り込む（一度深く沈んでから戻る）
local function slump(since)
	return 1 - exp(-since * 9) * (1 - min(1, since * 3))
end

-- 当たった瞬間のスロー。進む時間の速さ（1 が普通）を返す。続けざまに当てても、間を空ける
local SLOW = { hold = 0.13, ease = 0.16, rate = 0.12, gap = 1.2 }
local function createSlow()
	local since = math.huge
	return {
		hit = function()
			if since > SLOW.gap then
				since = 0
			end
		end,
		reset = function()
			since = math.huge
		end,
		active = function()
			return since < SLOW.hold + SLOW.ease
		end,
		-- raw: 実際に過ぎた時間
		scale = function(raw)
			local k = min(1, max(0, (since - SLOW.hold) / SLOW.ease))
			since += raw
			return SLOW.rate + (1 - SLOW.rate) * sqrt(k) * k
		end,
	}
end

return {
	spring = spring,
	pull = pull,
	weight = weight,
	bump = bump,
	sink = sink,
	windup = windup,
	slump = slump,
	SLOW = SLOW,
	createSlow = createSlow,
}
