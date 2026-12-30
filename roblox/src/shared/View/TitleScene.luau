local List = require("../Logic/List")
-- タイトル画面の段取り。時刻 t から、全員の位置と仕草を決める（描画はしない）。
--
-- 1周の流れ：
--   じゃれ合い（殴り合い、先生との追いかけっこ）→ 先生が背を向ける → 全員が悪い顔でこちらを見る
--   → 手前のキャラが画面を殴る → 先生が振り返る → 全員、何もしていない顔
local LOOP = 14
local START = 7.4 -- 開いてから2秒あまりで、最初の悪い顔が来る
local CHASE = { 2.6, 7.2 } -- 追いかけっこ
local AWAY = 8.6 -- 先生が背を向ける
local BAD = { 9.6, 12.2 } -- 悪い顔
local JAB = 11.3 -- 画面へのパンチ
local TURN = 12.2 -- 先生が振り返る
local FIGHT = { { 1.5, 0 }, { 3.9, 1 }, { 6.3, 0 } } -- 殴り合い：[時刻, どちらが殴るか]
-- 立ち位置 { x, y, z: 高さ }。手前に4体、ジャングルジムの上に2体
local HERO = { x = 474, y = 476 }
local SPOTS = {
	{ x = 426, y = 446 },
	{ x = 382, y = 440 }, -- 殴り合う2体
	{ x = 530, y = 452 }, -- 先生に追われる役
	{ x = 446, y = 318, z = 48 },
	{ x = 543, y = 318, z = 48 }, -- ジムの上
}
local HOO = { x = 588, y = 299, z = 29 } -- 滑り台の上から見張る
local RING = { x = 464, y = 398, rx = 92, ry = 27 } -- 追いかけっこの道
local TITLE_STALL = { x = 690, z = 330 } -- 校庭の売店（places.js）を置く場所
-- メニューの間だけ片付ける校庭の部品（立ち位置と重なるもの）
local CLEARED = List.set({ "podium", "ramp", "tires" })

local function clamp(v)
	return math.min(1, math.max(0, v))
end

local function smooth(v)
	local k = clamp(v)
	return k * k * (3 - 2 * k)
end

local function span(t, arg, soft)
	local from = arg[1]
	local to = arg[2]
	return smooth((t - from) / soft) * smooth((to - t) / soft)
end

local FRONT = { x = 0, y = 1 }

-- bad: 悪だくみの強さ 0〜1 / hit: 画面を殴った直後の揺れ 1→0
local function beat(clock)
	local t = clock % LOOP
	local since = t - JAB - 0.14
	return { t = t, bad = span(t, BAD, 0.22), hit = if since > 0 and since < 0.45 then 1 - since / 0.45 else 0 }
end

-- 追いかけっこの途中の位置。lag: 遅れ（ラジアン）
local function onRing(home, t, lag)
	local from = CHASE[1]
	local to = CHASE[2]
	local k = clamp((t - from - lag * 0.7) / (to - from - 0.7))
	local go = smooth(k * 7) * smooth((1 - k) * 7)
	local a = -math.pi * 2 * smooth(k)
	local ring = { x = RING.x + math.cos(a) * RING.rx, y = RING.y + math.sin(a) * RING.ry }
	return {
		x = home.x + (ring.x - home.x) * go,
		y = home.y + (ring.y - home.y) * go,
		z = (home.z or 0) * (1 - go),
		moving = k > 0 and k < 1,
		face = { x = math.sin(a) * RING.rx, y = -math.cos(a) * RING.ry },
	}
end

-- 主役（0番）と残り5体、先生（6番）の、その時刻の姿
local function titleCast(clock, arg)
	arg = arg or {}
	local camera = if arg.camera == nil then HERO.x else arg.camera
	local t = beat(clock).t
	local bad = t > BAD[1] and t < BAD[2]
	local calm = t >= TURN or t < 0.9 -- 先生に見られて、とぼけている
	local function eye(at)
		return { x = (camera - at.x) / 290, y = 1 }
	end

	local still = { z = 0, moving = false, dashing = false, idle = true, act = nil, punch = 0, mood = "normal" }
	local jab = if t >= JAB and t < JAB + 0.55 then 1 - (t - JAB) / 0.55 else 0
	local cast = {
		List.merge(still, HERO, {
			face = if bad then eye(HERO) else { x = math.sin(t * 0.9) * 0.24, y = 1 },
			act = if jab > 0 then "punch" else nil,
			punch = jab,
		}),
	}
	List.forEach(SPOTS, function(at, i)
		table.insert(cast, List.merge(still, at, { face = if bad then eye(at) else { x = (HERO.x - 30 - at.x) / 300, y = 1 } }))
	end)
	-- 殴り合い：かわるがわる殴って、殴り返す
	for _, v in FIGHT do
		local when = v[1]
		local who = v[2]
		local now = t - when
		if now < -0.5 or now > 1.9 then
			continue
		end
		local a, b = cast[1 + who], cast[2 - who]
		local side = math.sign(b.x - a.x)
		if now < 0.55 then
			a.face = { x = side, y = 0.25 }
			a.mood = "foul"
		else
			a.mood = "happy"
		end
		if now >= 0 and now < 0.5 then
			a.act = "punch"
			a.punch = 1 - now / 0.5
		end
		if now > 0.14 then
			b.act = "stun"
		end
	end
	-- 追いかけっこ
	local chased = onRing(SPOTS[3], t, 0)
	if chased.moving then
		List.assign(cast[4], chased, { dashing = true, idle = false, mood = "happy" })
	end
	local hoo = List.merge(still, HOO, {
		idle = false,
		face = if t > AWAY and t < TURN then { x = 0.5, y = -1 } else { x = -0.35, y = 1 },
		mood = if t >= TURN or t < 0.9 then "angry" else "normal",
	})
	local chaser = onRing(HOO, t, 1)
	if chaser.moving then
		List.assign(hoo, chaser, { dashing = true, mood = "angry" })
	end
	-- ジムの上は、下の騒ぎに大喜び
	if t > CHASE[1] and t < CHASE[2] then
		for _, c in { cast[5], cast[6] } do
			c.act = "win"
			c.mood = "happy"
		end
	end
	if bad then
		for _, c in cast do
			c.mood = "foul"
			c.act = c.act or "glare"
		end
	end
	if calm then
		List.forEach(cast, function(c, i)
			c.mood = "happy"
			c.face = { x = if i % 2 ~= 0 then -0.7 else 0.7, y = 1 }
		end)
	end
	return List.concat(cast, { hoo })
end

-- この瞬間に星を散らす場所。殴り合いが当たった時刻をまたいだときだけ返す
local function impact(before, after)
	local a, b = before % LOOP, after % LOOP
	local f = List.find(FIGHT, function(arg)
		local when = arg[1]
		return a <= when + 0.14 and b > when + 0.14
	end)
	return if f then SPOTS[1 - f[2]] else nil
end

return {
	LOOP = LOOP,
	START = START,
	AWAY = AWAY,
	HERO = HERO,
	SPOTS = SPOTS,
	HOO = HOO,
	TITLE_STALL = TITLE_STALL,
	CLEARED = CLEARED,
	beat = beat,
	titleCast = titleCast,
	impact = impact,
}
