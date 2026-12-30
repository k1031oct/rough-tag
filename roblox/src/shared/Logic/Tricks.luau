-- ギミック技：ステージの部品をうまく使うと、ポイントの元（stats.tricks）がたまる。星とスコアには数えない。
-- 部品の動きは Terrain のまま変えず、そこで起きたこと（world.events）と状態を見て判定する。
-- 点と歯止め（同じ技の間隔、1ラウンドの上限）は Config の TRICKS と TRICK_RULE
local List = require("./List")
local Acts = require("./Acts")
local award = Acts.award
local Config = require("./Config")
local TERRAIN = Config.TERRAIN
local R = Config.TRICK_RULE
local Geometry = require("./Geometry")
local dist = Geometry.dist
local Terrain = require("./Terrain")
local concealed = Terrain.concealed
local covered = Terrain.covered

local function oniOf(world)
	return List.find(world.actors, function(a)
		return a.role == "oni"
	end)
end

-- 鬼に追われているか（鬼が動けない間は、追われていることにならない）
local function chased(world, a, range)
	local oni = oniOf(world)
	return a.role == "runner" and not oni.lock and oni.blind <= 0 and dist(a, oni) <= range
end

-- 相手をギミックに突っ込ませた（殴る・投げる）。その反則を見られていたら得点にならない
local function snare(world, victim)
	local toss = victim.toss
	if not toss then
		return
	end
	victim.toss = nil
	if not toss.foul.seen then
		award(
			world,
			List.find(world.actors, function(a)
				return a.id == toss.by
			end),
			"toss"
		)
	end
end

-- 捕獲が確定した。鬼がギミックに乗って追いついた、隠れ場所や高い所で捕まえた、ギミックで転んだ相手を捕まえた
local function creditTrickCatch(world, oni, target)
	if oni.ride > 0 or target.snared > 0 or covered(target) or target.z > R.high then
		award(world, oni, "catch")
	end
end

local RIDES = { chute = "chute", spring = "spring", fling = "fling", drift = "drift" }
local SNARES = List.set({ "slip", "dunk", "drop", "fling", "spring" })

local function stepTricks(world, dt)
	for _, e in table.clone(world.events) do
		local a = e.id and List.find(world.actors, function(o)
			return o.id == e.id
		end)
		if not a or a.role == "out" then
			continue
		end
		local thrown = (a.toss ~= nil)
		if SNARES[e.type] then
			if e.type ~= "spring" then
				a.snared = R.recent
			end
			snare(world, a)
		end
		if RIDES[e.type] and not thrown then
			a.ride = R.recent
			if not a.trial and chased(world, a, R.near) then
				a.trial = { kind = RIDES[e.type], left = R.clear }
			end
		end
		if e.type == "rustle" and chased(world, a, R.hideNear) then
			a.trial = { kind = "hide", left = R.hide }
		end
	end
	for _, a in world.actors do
		for _, k in { "ride", "snared" } do
			a[k] = math.max(0, a[k] - dt)
		end
		for k in a.trickWait do
			a.trickWait[k] = math.max(0, a.trickWait[k] - dt)
		end
		if a.toss then
			a.toss.left -= dt
			if a.toss.left <= 0 then
				a.toss = nil
			end
		end
		if a.role ~= "runner" then
			a.trial = nil
			a.perched = 0
			continue
		end
		-- 高い所：タッチの届かない高さで、すぐ下の鬼をやりすごす
		local oni = oniOf(world)
		local safe = not a.air and not a.lock and a.z - oni.z > TERRAIN.reach and chased(world, a, R.perchNear)
		a.perched = if safe then a.perched + dt else 0
		if a.perched >= R.perch then
			a.perched = 0
			award(world, a, "perch")
		end
		local t = a.trial
		if not t then
			continue
		end
		-- つかまれる・倒れる・（隠れている途中で）出てしまうと失敗
		if a.lock or t.kind == "hide" and not concealed(a) then
			a.trial = nil
			continue
		end
		t.left -= dt
		if t.left > 0 then
			continue
		end
		a.trial = nil
		if t.kind == "hide" or dist(a, oni) >= R.gap then
			award(world, a, t.kind)
		end
	end
end

return {
	creditTrickCatch = creditTrickCatch,
	stepTricks = stepTricks,
}
