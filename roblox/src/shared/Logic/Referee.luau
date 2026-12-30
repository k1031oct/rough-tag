-- ホー先生（巡回・視界・目撃）と悪名メーター・ペナルティ。
local List = require("./List")
local Config = require("./Config")
local FOULS = Config.FOULS
local R = Config.REFEREE
local SPEC = Config.SPEC
local TUNE = Config.TUNE
local Geometry = require("./Geometry")
local angleDiff = Geometry.angleDiff
local bushesOf = Geometry.bushesOf
local clamp = Geometry.clamp
local dist = Geometry.dist
local inRect = Geometry.inRect
local norm = Geometry.norm
local resolveCollision = Geometry.resolveCollision
local sightClear = Geometry.sightClear
local steerPoint = Geometry.steerPoint
local watersOf = Geometry.watersOf

local clearMark, scanCenter, addInfamy

local function createReferee(stage)
	local x, y = table.unpack(stage.patrol[1])
	return {
		x = x,
		y = y,
		waypoint = 1,
		heading = math.pi / 2,
		view = math.pi / 2,
		markedId = nil,
		markLeft = 0,
		clock = 0,
		next = nil,
		replan = 0,
	}
end

-- flying: 飛んでいるキャラは背の高い障害物ごしにも見える
local function canSee(world, p, flying)
	if flying == nil then
		flying = false
	end
	local h = world.referee
	local d = dist(h, p)
	if d > R.viewRange then
		return false
	end
	if d > 1 and math.abs(angleDiff(math.atan2(p.y - h.y, p.x - h.x), h.view)) > R.viewHalfAngle then
		return false
	end
	return flying or p.zone ~= "canopy" and sightClear(world.stage, h, p) -- 木の上の葉の中は見えない
end

-- 立ち入らない場所 list の中にいる相手には、一番近い（枠の内側の）縁まで近づく
local function edgeOf(stage, list, p)
	local o = List.find(list, function(q)
		return inRect(p, q, TUNE.radius)
	end)
	if not o then
		return p
	end
	local r = TUNE.radius + 2
	return List.sort(
		List.filter(
			{ { x = o.x - r, y = p.y }, { x = o.x + o.w + r, y = p.y }, { x = p.x, y = o.y - r }, { x = p.x, y = o.y + o.h + r } },
			function(q)
				return inRect(q, stage.bounds, -TUNE.radius)
			end
		),
		function(q, u)
			return dist(p, q) - dist(p, u)
		end
	)[1] or p
end

local function stepReferee(world, dt)
	local h = world.referee
	h.clock += dt
	if h.markedId then
		h.markLeft -= dt
		if h.markLeft <= 0 then
			clearMark(world)
		end
	end
	local marked = List.find(world.actors, function(a)
		return a.id == h.markedId
	end)
	local goal
	local speed
	if marked then
		goal = marked
		speed = if dist(h, marked) > R.keepDistance or not sightClear(world.stage, h, marked) then R.markSpeed else 0
	else
		local x, y = table.unpack(world.stage.patrol[h.waypoint + 1])
		goal = { x = x, y = y }
		speed = R.speed
		if dist(h, goal) < 8 then
			h.waypoint = (h.waypoint + 1) % #world.stage.patrol
		end
	end
	-- 先生は茂みと水場に入らない（外から待つ）
	local off = List.concat(
		bushesOf(world.stage),
		List.map(watersOf(world.stage), function(o)
			return List.merge(o, { tall = true })
		end)
	)
	local walk = List.merge(world.stage, { obstacles = List.concat(world.stage.obstacles, off) })
	goal = edgeOf(world.stage, off, goal)
	if dist(h, goal) < 4 then
		speed = 0 -- 縁に着いたら待つ
	end
	-- 道順は 0.1 秒ごとに探し直す（毎ステップ探すと重い）
	h.replan -= dt
	if h.replan <= 0 or dist(h, h.next) < 6 then
		h.next = steerPoint(walk, h, goal, TUNE.radius)
		h.replan = 0.1
	end
	local next = h.next
	local dir = norm(next.x - h.x, next.y - h.y)
	h.x += dir.x * speed * dt
	h.y += dir.y * speed * dt
	resolveCollision(walk, h, TUNE.radius)
	if speed ~= 0 and (dir.x ~= 0 or dir.y ~= 0) then
		h.heading = math.atan2(dir.y, dir.x)
	end
	-- 葉っぱ人形が見えているあいだは、マーク中でもそちらに気を取られる
	local decoy = List.find(world.decoys, function(d)
		return dist(h, d) < R.viewRange and sightClear(world.stage, h, d)
	end)
	local want = if decoy
		then math.atan2(decoy.y - h.y, decoy.x - h.x)
		else if marked
			then math.atan2(marked.y - h.y, marked.x - h.x)
			else scanCenter(world) + math.sin(h.clock * R.scanFreq) * R.scanSwing
	h.view += clamp(angleDiff(want, h.view), -R.turnRate * dt, R.turnRate * dt)
end

-- 普段は進行方向、鬼が見通せる距離にいれば鬼の方向を中心に、一定のリズムで首を振る。
-- 視線が行って戻るので、プレイヤーは視界が外れる瞬間を狙える。
function scanCenter(world)
	local h = world.referee
	local oni = List.find(world.actors, function(a)
		return a.role == "oni"
	end)
	local inView = dist(h, oni) < R.viewRange and sightClear(world.stage, h, oni)
	return if inView then math.atan2(oni.y - h.y, oni.x - h.x) else h.heading
end

function clearMark(world)
	world.referee.markedId = nil
	world.referee.markLeft = 0
end

local function stepInfamy(actor, dt)
	if actor.infamyHold > 0 then
		actor.infamyHold -= dt
	else
		actor.infamy = math.max(0, actor.infamy - SPEC.infamyDecay * (actor.perks and actor.perks.decay or 1) * dt)
	end
end

-- 実行中の犯則が視界内なら目撃扱いにする。1回の犯則につき目撃は1度だけ。
local function witness(world, actor, foul)
	if foul.seen or not canSee(world, actor, foul.kind == "dive") then
		return
	end
	foul.seen = true
	addInfamy(world, actor, FOULS[foul.kind].infamy, true)
end

function addInfamy(world, actor, amount, seen)
	actor.infamy = math.min(SPEC.infamyMax, actor.infamy + amount)
	actor.infamyHold = SPEC.infamyDecayDelay
	table.insert(world.events, { type = if seen then "witness" else "rumor", id = actor.id, amount = amount })
	if actor.infamy >= SPEC.penaltyAt then
		actor.infamy = SPEC.penaltyReset
		actor.lock = { kind = "penalty", left = SPEC.penaltyTime }
		actor.motion = nil
		actor.stats.penalties += 1
		if world.referee.markedId == actor.id then
			clearMark(world)
		end
		table.insert(world.events, { type = "penalty", id = actor.id })
	elseif actor.infamy >= SPEC.markAt and actor.role ~= "out" then
		-- 場外の者はマークしない（先生を場内から引き離せてしまうため）
		world.referee.markedId = actor.id
		world.referee.markLeft = TUNE.markTime
		table.insert(world.events, { type = "mark", id = actor.id })
	end
end

return {
	createReferee = createReferee,
	canSee = canSee,
	stepReferee = stepReferee,
	clearMark = clearMark,
	stepInfamy = stepInfamy,
	witness = witness,
	addInfamy = addInfamy,
}
