-- 小物：気絶・転倒した拍子に、身に着けた物が1つ落ちることがある。落ちた物は、だれでも拾って投げられる。
-- 何の形をしているかは表示の側が決める。どれも同じ働きで、だれもが必ず1つ持って始まる（見た目で有利・不利が出ないように）。
-- 持ち主は id で表す。落とした小物は、次のラウンドの始まりに持ち主へ戻る。
-- world.trinkets の中身 { id, owner, x, y, z, foul, by, dir, left }。foul があれば飛んでいる最中
local List = require("./List")
local Acts = require("./Acts")
local Config = require("./Config")
local FOULS = Config.FOULS
local TERRAIN = Config.TERRAIN
local T = Config.TRINKET
local TUNE = Config.TUNE
local Geometry = require("./Geometry")
local angleDiff = Geometry.angleDiff
local dist = Geometry.dist
local norm = Geometry.norm
local resolveCollision = Geometry.resolveCollision
local wallClear = Geometry.wallClear
local instant = Acts.instant
local intangible = Acts.intangible
local level = Acts.level
local stagger = Acts.stagger
local Terrain = require("./Terrain")
local surfaceAt = Terrain.surfaceAt

local function settle(world, t)
	t.z = surfaceAt(world.stage, t.x, t.y, t.z).z
	t.foul = nil
end

-- owner の小物が、a のそばに転がる
local function spill(world, a, owner)
	local way = world.dice() * math.pi * 2
	world.nextId += 1
	local t =
		{ id = world.nextId, owner = owner, x = a.x + math.cos(way) * T.scatter, y = a.y + math.sin(way) * T.scatter, z = a.z }
	resolveCollision(world.stage, t, TUNE.radius) -- 壁の中や、手の届かない隙間には落ちない
	settle(world, t)
	table.insert(world.trinkets, t)
	table.insert(world.events, { type = "spill", id = a.id, owner = owner })
end

-- 拾える小物のうち、一番近いもの
local function nearTrinket(world, a)
	local best = nil
	for _, t in world.trinkets do
		if not t.foul and dist(a, t) <= (if best then dist(a, best) else T.reach) and level(a, t, TERRAIN.lowReach) then
			best = t
		end
	end
	return best
end

local function pickUp(world, a)
	local t = nearTrinket(world, a)
	world.trinkets = List.filter(world.trinkets, function(o)
		return o ~= t
	end)
	a.holding = t.owner
	table.insert(world.events, { type = "pickup", id = a.id, owner = t.owner })
	return true
end

-- 向いている方へ投げる。正面の近くに相手がいれば、その相手を狙う（味方にも当たる）
local function pitch(world, a, foul)
	local f = FOULS.pitch
	local look = math.atan2(a.face.y, a.face.x)
	local target = List.sort(
		List.filter(world.actors, function(o)
			return o ~= a
				and o.role ~= "out"
				and not intangible(o)
				and level(a, o)
				and dist(a, o) <= f.range
				and math.abs(angleDiff(math.atan2(o.y - a.y, o.x - a.x), look)) <= f.halfAngle
				and wallClear(world.stage, a, o)
		end),
		function(p, q)
			return dist(a, p) - dist(a, q)
		end
	)[1]
	if target then
		a.face = norm(target.x - a.x, target.y - a.y)
	end
	world.nextId += 1
	table.insert(world.trinkets, {
		id = world.nextId,
		owner = a.holding,
		x = a.x,
		y = a.y,
		z = a.z + T.lift,
		foul = foul,
		by = a.id,
		dir = table.clone(a.face),
		left = f.time,
	})
	a.holding = nil
	instant(world, a, foul)
end

local function stepTrinkets(world, dt)
	for _, a in world.actors do
		local down = (a.lock and a.lock.kind) == "stun" or (a.lock and a.lock.kind) == "fall"
		if down and not a.downed and a.lock.left >= T.shake then
			if a.holding then
				-- 手に持っていた物は、必ず落とす
				spill(world, a, a.holding)
				a.holding = nil
			end
			if not a.bare and world.dice() < T.chance then
				a.bare = true
				spill(world, a, a.id)
			end
		end
		a.downed = down
	end
	local f = FOULS.pitch
	for _, t in world.trinkets do
		if not t.foul then
			continue
		end
		t.x += t.dir.x * f.speed * dt
		t.y += t.dir.y * f.speed * dt
		local push = resolveCollision(world.stage, t, T.size)
		local foot = { z = t.z - T.lift }
		local hit = List.some(world.actors, function(o)
			return o.id ~= t.by
				and o.role ~= "out"
				and dist(o, t) < TUNE.radius + T.size + 2
				and level(o, foot)
				and stagger(world, o, t.foul, f.stagger)
		end)
		t.left -= dt
		if hit or push.x ~= 0 or push.y ~= 0 or t.left <= 0 then
			settle(world, t) -- その場に落ち、また拾える
		end
	end
end

return {
	spill = spill,
	nearTrinket = nearTrinket,
	pickUp = pickUp,
	pitch = pitch,
	stepTrinkets = stepTrinkets,
}
