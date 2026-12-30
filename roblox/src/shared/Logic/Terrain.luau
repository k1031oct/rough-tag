-- 高さの動き（ジャンプ・落下・よじ登り・坂）と、場所のギミック（滑り台・水たまり・回る遊具・茂み）。
-- すべてステージの部品の性質（Stages）だけを見て動くので、どのステージでも同じように働く。
local List = require("./List")
local Acts = require("./Acts")
local Config = require("./Config")
local G = Config.TERRAIN
local TUNE = Config.TUNE
local Geometry = require("./Geometry")
local clamp = Geometry.clamp
local dist = Geometry.dist
local inRect = Geometry.inRect
local norm = Geometry.norm
local peakOf = Geometry.peakOf
local pondsOf = Geometry.pondsOf
local topAt = Geometry.topAt
local stopMotion = Acts.stopMotion

local land

local function within(o, x, y)
	return inRect({ x = x, y = y }, o)
end

-- (x, y) で足が乗る面。いまの高さ z から上がれる範囲で一番高いもの
local function surfaceAt(stage, x, y, z)
	if z == nil then
		z = math.huge
	end
	local best = { z = 0, o = nil }
	for _, o in stage.obstacles do
		if not within(o, x, y) then
			continue
		end
		local top = topAt(o, x, y)
		if top ~= math.huge and top <= z + G.stepUp and top > best.z then
			best = { z = top, o = o }
		end
	end
	return best
end

local function zoneOf(stage, a)
	return List.find(stage.zones or {}, function(s)
		if if s.kind == "canopy" then a.z < G.leafy else s.kind ~= "bush" and (a.air or a.z >= 4) then
			return false -- 茂みのほかは、足が着いている者だけに働く
		end
		return if s.rx then ((a.x - s.x) / s.rx) ^ 2 + ((a.y - s.y) / s.ry) ^ 2 <= 1 else within(s, a.x, a.y)
	end)
end

local function zoneAt(stage, a)
	return zoneOf(stage, a) and zoneOf(stage, a).kind or nil
end

-- 場所ごとの足の速さ。mire: 遅くなる度合いの倍率（スキル）
local FOOTING = { bush = G.bushSpeed, pond = G.pondSpeed, sandbox = G.sandSpeed, stream = G.streamSpeed }
local function footing(a)
	local k = FOOTING[a.zone] or 1
	return k + (1 - k) * (1 - a.perks.mire)
end

-- 流れるプールや突風に押される速さ（毎秒）。つかみ合いの最中と、足止め中・すり抜け中・滑空中は押されない
local ROOTED = List.set({ "held", "grab", "seized", "penalty", "count" })
local STILL = { x = 0, y = 0 }
local function driftOf(p, a)
	local stage = p.stage
	local speed = if a.zone == "stream" then G.streamFlow else if a.zone == "gust" and stage.blowing then G.gustFlow else 0
	if
		speed == 0
		or ROOTED[a.lock and a.lock.kind]
		or (a.motion and a.motion.kind) == "phase"
		or (a.motion and a.motion.kind) == "dive"
	then
		return STILL
	end
	local flow = zoneOf(stage, a) and zoneOf(stage, a).flow or STILL
	return { x = flow.x * speed, y = flow.y * speed }
end

-- ステージの仕掛けを進める：噴水と突風
local function stepStage(world)
	local stage = world.stage
	local clock = world.clock
	local was = stage.gushing
	stage.gushing = List.some(stage.obstacles, function(o)
		return o.jet
	end) and clock % G.jetPeriod > G.jetPeriod - G.jetTime
	if stage.gushing and not was then
		table.insert(world.events, { type = "gush" })
	end
	local calm = not stage.blowing
	stage.blowing = List.some(stage.zones or {}, function(z)
		return z.kind == "gust"
	end) and clock % G.gustPeriod > G.gustPeriod - G.gustTime
	if stage.blowing and calm then
		table.insert(world.events, { type = "blow" })
	end
end

-- 茂みや木の葉の中にいるか
local function covered(a)
	return a.zone == "bush" or a.zone == "canopy"
end

-- 隠れて、鬼の目をくらませているか。長居すると葉が揺れてばれる
local function concealed(a)
	return covered(a) and a.hiding < G.hideTime
end

local function jump(world, a)
	if a.air or a.stamina < G.jumpCost * a.perks.hop then
		return false
	end
	a.stamina -= G.jumpCost * a.perks.hop
	a.air = true
	a.vz = G.jump
	table.insert(world.events, { type = "jump", id = a.id })
	return true
end

-- 進む先に、跳べば越えられる障害物が迫っているか
local function ledgeAhead(stage, a, dir)
	local p = { x = a.x + dir.x * G.lookAhead, y = a.y + dir.y * G.lookAhead }
	return List.some(stage.obstacles, function(o)
		if
			o.tall
			or p.x < o.x - TUNE.radius
			or p.x > o.x + o.w + TUNE.radius
			or p.y < o.y - TUNE.radius
			or p.y > o.y + o.h + TUNE.radius
		then
			return false
		end
		local q = { x = clamp(p.x, o.x, o.x + o.w), y = clamp(p.y, o.y, o.y + o.h) }
		local top = topAt(o, q.x, q.y)
		return dist(p, q) < TUNE.radius
			and top > a.z + G.stepUp
			and top <= a.z + G.hop
			and (q.x - a.x) * dir.x + (q.y - a.y) * dir.y > 0
	end)
end

-- AIの経路探し用：a がそのまま、または跳んで通れるものを除いたステージ。climb: 遊具に登るつもりか
-- 足の遅くなる池は、a か目的地 to がその中（すぐそば）でなければ、障害物とみなして避ける
local function walkable(stage, a, climb, to)
	if climb == nil then
		climb = false
	end
	if to == nil then
		to = nil
	end
	local obstacles = List.filter(stage.obstacles, function(o)
		if o.spin or o.jet then
			return true -- 回る遊具と噴水には、自分からは乗らない
		end
		local peak = peakOf(o)
		if o.slick and peak <= G.hop and a.z < peak - G.stepUp then
			return true -- 跳び乗れる高さでも、滑る坂は下から登れない
		end
		return not (peak <= a.z + G.hop or o.tier or climb and o.climb)
	end)
	local ponds = List.filter(pondsOf(stage, 0.75), function(o)
		return not List.some({ a, to }, function(p)
			return p and inRect(p, o, TUNE.radius)
		end)
	end)
	return List.merge(stage, { obstacles = List.concat(obstacles, ponds) })
end

-- 弾かれる・滑るなど、自分では止められない動き
local function hurl(world, a, kind, dir, left, speed)
	stopMotion(world, a)
	a.motion = { kind = kind, foul = nil, dir = dir, left = left, speed = speed }
	a.face = table.clone(dir)
end

local function floor(a, more)
	a.lock = { kind = "fall", left = math.max(0, a.lock and a.lock.left or 0) + more }
end

local function held(a)
	return List.includes({ "held", "grab", "seized" }, a.lock and a.lock.kind)
end

-- 横の移動と衝突のあとに呼ぶ。dir は進もうとした向き、push は resolveCollision の結果
local function stepTerrain(world, a, dir, push, dt)
	local kind = a.motion and a.motion.kind
	for _, k in { "tossed", "slipGuard", "spun", "slippery" } do
		a[k] = math.max(0, a[k] - dt)
	end
	if kind == "burrow" then
		a.z = 0
		a.vz = 0
		a.air = false
		a.climbing = false
		a.zone = nil
		return
	end
	-- よじ登り：遊具に向かって進み続けている間だけ上がる
	local frame = push.hit and List.find(push.hit, function(o)
		return o.climb
	end)
	a.climbing = frame ~= nil and a.moving and not a.lock and dir.x * push.x + dir.y * push.y < -0.5
	if a.climbing then
		a.z += G.climb * dt
		a.air = true
		a.vz = 0
		a.top = a.z
		if a.z + G.stepUp >= topAt(frame, a.x, a.y) then
			-- 縁に手がかかったら、上へ乗り移る
			a.z = topAt(frame, a.x, a.y)
			a.vz = 60
		end
	end
	-- 滑空中は、下にあるものの上を越えていく
	local under = surfaceAt(world.stage, a.x, a.y, if kind == "dive" then math.huge else a.z)
	if kind == "dive" then
		a.z = math.max(a.z, under.z)
		a.vz = 0
		a.air = a.z > under.z
	elseif not a.climbing then
		if not a.air and under.z < a.z - G.stepUp then
			-- 縁から踏み外した
			a.air = true
			a.vz = 0
		end
		if a.air then
			a.vz -= G.gravity * dt
			a.z += a.vz * dt
			a.top = math.max(a.top, a.z)
			if a.z <= under.z then
				a.z = under.z
				if a.vz <= 0 then
					land(world, a)
				end
			end
		else
			a.z = under.z
		end
	end
	if not a.air then
		a.top = a.z
	end
	local was = a.zone
	a.zone = zoneAt(world.stage, a)
	local carried = driftOf(world, a) ~= STILL
	if carried and not a.carried then
		table.insert(world.events, { type = "drift", id = a.id, wet = a.zone == "stream" })
	end
	a.carried = carried
	a.hiding = if covered(a) then a.hiding + dt else math.max(0, a.hiding - dt)
	if covered(a) and not (was == "bush" or was == "canopy") then
		table.insert(world.events, { type = "rustle", id = a.id })
	end
	if held(a) or kind == "phase" or kind == "dive" then
		return
	end
	local spinner = List.find(world.stage.obstacles, function(o)
		return o.spin
			and a.spun <= 0
			and a.z <= o.top + 2
			and dist(a, { x = o.x + o.w / 2, y = o.y + o.h / 2 }) <= o.w / 2 + TUNE.radius + 1
	end)
	if spinner then
		-- 回る向き（上から見て時計回り）に、外へ弾き飛ばされる
		local out = norm(a.x - spinner.x - spinner.w / 2, a.y - spinner.y - spinner.h / 2)
		local way = norm(out.x - out.y * 0.8, out.y + out.x * 0.8)
		hurl(world, a, "flung", if way.x ~= 0 or way.y ~= 0 then way else { x = 1, y = 0 }, G.flingTime, G.flingSpeed)
		a.spun = G.flingTime + 0.3
		a.air = true
		a.vz = G.flingHop
		table.insert(world.events, { type = "fling", id = a.id })
		if a.tossed > 0 then
			floor(a, G.flingFall)
		end
		return
	end
	if not a.air and (under.o and under.o.slick) then
		local axis = under.o.rise.axis
		local from = under.o.rise.from
		local to = under.o.rise.to
		local s = if from > to then 1 else -1
		if kind ~= "chute" then
			table.insert(world.events, { type = "chute", id = a.id })
		end
		hurl(world, a, "chute", if axis == "x" then { x = s, y = 0 } else { x = 0, y = s }, G.chuteTime, G.chuteSpeed)
		return
	end
	-- 噴水：水が上がっている間に乗ると、外へ吹き飛ばされる
	if not a.air and (under.o and under.o.jet) and world.stage.gushing then
		local c = { x = under.o.x + under.o.w / 2, y = under.o.y + under.o.h / 2 }
		local out = norm(a.x - c.x, a.y - c.y)
		hurl(world, a, "flung", if out.x ~= 0 or out.y ~= 0 then out else table.clone(a.face), G.flingTime, G.flingSpeed)
		a.air = true
		a.vz = G.jetHop
		table.insert(world.events, { type = "fling", id = a.id, wet = true })
		if a.tossed > 0 then
			floor(a, G.flingFall)
		end
		return
	end
	-- 踏切板：走り込む・滑り込む・突き飛ばされると、その向きへ高く跳ぶ
	if a.zone == "spring" and a.slipGuard <= 0 and (a.dashing or a.motion and kind ~= "taunt") then
		a.slipGuard = 1
		hurl(world, a, "vaulted", a.motion and a.motion.dir or a.face, G.springTime, G.springSpeed)
		a.air = true
		a.vz = G.springHop
		table.insert(world.events, { type = "spring", id = a.id })
		return
	end
	local sliding = kind == "slide" or kind == "slide2"
	if a.zone == "wax" and (sliding or kind == "shoved") then
		a.motion.left += dt * 0.6
	end
	if a.zone == "pond" or a.zone == "stream" then
		if was ~= a.zone then
			table.insert(world.events, { type = "wade", id = a.id })
		end
		if sliding then
			a.motion.left -= dt -- 水の抵抗で、すぐ止まる
		end
		if a.tossed > 0 then
			-- 突き落とされた
			a.tossed = 0
			floor(a, G.pondFall)
			table.insert(world.events, { type = "dunk", id = a.id })
		end
		return
	end
	if a.zone ~= "puddle" then
		return
	end
	if sliding then
		a.motion.left += dt * 0.6 -- スライディングはよく滑る
	elseif a.slipGuard <= 0 and (a.dashing or a.motion and kind ~= "skid" and kind ~= "taunt") then
		a.slipGuard = G.slipGuard
		hurl(world, a, "skid", a.motion and a.motion.dir or table.clone(a.face), G.skidTime, G.skidSpeed)
		floor(a, G.skidTime + G.slipFall)
		table.insert(world.events, { type = "slip", id = a.id })
	end
end

function land(world, a)
	local fell = a.top - a.z
	a.air = false
	a.vz = 0
	a.top = a.z
	if fell > 12 then
		table.insert(world.events, { type = "landed", id = a.id })
	end
	if a.tossed > 0 and fell >= G.drop then
		-- 突き落とされた。マットの上なら痛くない
		a.tossed = 0
		if zoneAt(world.stage, a) == "mat" then
			return
		end
		floor(a, G.dropStun)
		table.insert(world.events, { type = "drop", id = a.id })
	end
end

return {
	surfaceAt = surfaceAt,
	zoneAt = zoneAt,
	footing = footing,
	driftOf = driftOf,
	stepStage = stepStage,
	covered = covered,
	concealed = concealed,
	jump = jump,
	ledgeAhead = ledgeAhead,
	walkable = walkable,
	stepTerrain = stepTerrain,
}
