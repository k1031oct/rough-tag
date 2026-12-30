-- 単純な状態遷移のAI。state: chase / wander / flee / lured / revenge
local List = require("./List")
local Acts = require("./Acts")
local Config = require("./Config")
local FOULS = Config.FOULS
local TERRAIN = Config.TERRAIN
local TRINKET = Config.TRINKET
local TUNE = Config.TUNE
local Geometry = require("./Geometry")
local clamp = Geometry.clamp
local dist = Geometry.dist
local norm = Geometry.norm
local pathClear = Geometry.pathClear
local sightClear = Geometry.sightClear
local steerPoint = Geometry.steerPoint
local Terrain = require("./Terrain")
local concealed = Terrain.concealed
local walkable = Terrain.walkable
local Fouls = require("./Fouls")
local canFoul = Fouls.canFoul
local getOni = Acts.getOni
local level = Acts.level
local punchTarget = Fouls.punchTarget
local slotKind = Fouls.slotKind
local taggable = Acts.taggable
local Referee = require("./Referee")
local canSee = Referee.canSee
local Seize = require("./Seize")
local heldBy = Seize.heldBy
local Trinkets = require("./Trinkets")
local nearTrinket = Trinkets.nearTrinket

local drag, chase, run

local THINK = 0.18
local ON_TOP = 40 -- これより高ければ、遊具の上にいる
local PERCH = 4 -- 遊具の上にいられる時間。過ぎると降りる
local function wetAhead(world, a, dir)
	return List.some(world.stage.zones or {}, function(s)
		return s.kind == "puddle"
			and List.some({ 0, 30, 55 }, function(d)
				return ((a.x + dir.x * d - s.x) / (s.rx + 6)) ^ 2 + ((a.y + dir.y * d - s.y) / (s.ry + 6)) ^ 2 <= 1
			end)
	end)
end

local function createBrain(personality)
	return List.merge(
		personality,
		{ state = "wander", think = 0, perch = 0, targetId = nil, input = { x = 0, y = 0, vault = true } }
	)
end

local function aiInput(world, a, dt)
	local b = a.brain
	b.think -= dt
	b.perch = if a.z > ON_TOP then b.perch + dt else math.max(0, b.perch - dt / 2)
	if b.think > 0 then
		local again = table.clone(b.input)
		again.foul = nil
		return again
	end
	b.think = THINK * (0.8 + world.rng() * 0.4)
	if (a.motion and a.motion.kind) == "burrow" and a.role == "runner" then
		-- 地中：必ず2秒後に出る。鬼が転ばせられる状態なら足元に付いて待ち、そうでなければ離れる
		local oni = getOni(world)
		local open = not oni.lock and oni.guard <= 0
		local dir = norm(oni.x - a.x, oni.y - a.y)
		b.input = { x = if open then dir.x else -dir.x, y = if open then dir.y else -dir.y, dash = false, foul = nil }
		return b.input
	end
	b.input = if a.seizing then drag(world, a) else if a.role == "oni" then chase(world, a, b) else run(world, a, b)
	-- 手の届く小物は拾っておく（投げるのは decideFoul）
	if
		not b.input.foul
		and b.aggression > 0
		and not a.lock
		and not a.motion
		and (b.only or "seize") == "seize"
		and nearTrinket(world, a)
		and slotKind(world, a, "seize") == "pickup"
		and world.dice() < TRINKET.grab
	then
		b.input.foul = "seize"
	end
	b.input.vault = true -- 低い障害物は、歩いていても跳び越える
	if b.input.dash and wetAhead(world, a, b.input) and world.rng() > 0.1 then
		b.input.dash = false -- 水たまりの前では、たいてい走るのをやめる
	end
	return b.input
end

-- 犯則判断：使える犯則が今の状況に合っていれば、性格に応じた率で踏み切る。
-- ホー先生に見られている間は、慎重な性格ほど我慢する。
local function decideFoul(world, a, b, input, rules, ctx)
	local will = b.aggression * (if canSee(world, a) then 1 - b.caution else 1)
	if will <= 0 then
		return
	end
	local slots = List.concat(a.loadout[a.role], { "special", "seize" })
	local from = math.floor(world.rng() * #slots)
	for i = 0, #slots - 1 do
		local slot = slots[(from + i) % #slots + 1]
		if b.only and b.only ~= slot or not canFoul(world, a, slot) then
			continue -- only: 計測用に1つだけ使わせる
		end
		local plan = rules[slotKind(world, a, slot)] and rules[slotKind(world, a, slot)](ctx)
		if not plan or world.rng() >= will * plan.p then
			continue
		end
		List.assign(input, plan.dir, { foul = slot })
		return
	end
end

local ONI_RULES = {
	rocket = function(p)
		local d = p.d
		local to = p.to
		local clear = p.clear
		return clear and d > 45 and d < 210 and { p = 0.5, dir = to }
	end,
	trap = function(p)
		local d = p.d
		return d < 260 and { p = 0.1 }
	end,
	phase = function(p)
		local d = p.d
		local to = p.to
		local clear = p.clear
		return not clear and d < 200 and { p = 0.5, dir = to }
	end,
	lure = function(p)
		local d = p.d
		return d > 170 and d < 280 and { p = 0.25 }
	end,
	seize = function(p)
		local d = p.d
		local clear = p.clear
		local to = p.to
		return clear and d < FOULS.seize.range and { p = 0.35, dir = to }
	end, -- 投げて倒せば、あがかれずに捕まえられる
	pitch = function(p)
		local d = p.d
		local clear = p.clear
		local to = p.to
		return clear and d > 50 and d < FOULS.pitch.range - 10 and { p = 0.5, dir = to }
	end,
	reach = function(p)
		local d = p.d
		local clear = p.clear
		return clear and d < FOULS.reach.range - 6 and { p = 0.7 }
	end,
	burrow = function(p)
		local d = p.d
		return d > 70 and d < 200 and { p = 0.15 }
	end,
	double = function(p)
		local d = p.d
		local to = p.to
		local clear = p.clear
		return clear and d < 170 and { p = 0.35, dir = to }
	end,
	slide2 = function(p)
		local d = p.d
		local to = p.to
		local clear = p.clear
		return clear and d < 170 and { p = 0.5, dir = to }
	end,
	decoy = function(p)
		local d = p.d
		return d < 220 and { p = 0.06 }
	end,
	roll = function(p)
		local d = p.d
		local to = p.to
		local clear = p.clear
		return clear and d < 150 and { p = 0.4, dir = to }
	end,
	cloud = function(p)
		local d = p.d
		return d < 60 and { p = 0.3 }
	end,
	dive = function(p)
		local d = p.d
		local clear = p.clear
		return clear and d < 190 and { p = 0.35 }
	end,
}

function chase(world, a, b)
	b.state = "chase"
	local target = nil
	local best = math.huge
	for _, o in taggable(world) do
		local cost = dist(a, o)
			- (if o.id == b.targetId then 60 else 0)
			- (if o.lock then 80 else 0)
			- (if o.id == a.grudge then 150 else 0)
			+ (if concealed(o) and dist(a, o) > 90 then 260 else 0)
			+ (if o.z > a.z + TERRAIN.reach then 70 else 0) -- 茂みの中は見失い、高い所は後回し
		if cost < best then
			best = cost
			target = o
		end
	end
	-- 葉っぱ人形が近くにあれば、本人だと思って追う
	local decoy = List.find(world.decoys, function(d)
		return d.side == "runner" and dist(a, d) < FOULS.decoy.range
	end)
	if decoy then
		target = decoy
	end
	if not target then
		return { x = 0, y = 0, dash = false }
	end
	b.targetId = target.id
	local to = norm(target.x - a.x, target.y - a.y)
	local d = dist(a, target)
	if a.blind > 0 then
		-- 砂で見えない：見当違いの方へふらつく
		local t = math.atan2(to.y, to.x) + (world.rng() - 0.5) * 3.4
		return { x = math.cos(t) * 0.7, y = math.sin(t) * 0.7, dash = false }
	end
	local land = walkable(world.stage, a, target.z > a.z + TERRAIN.reach, target)
	local p = steerPoint(land, a, target, TUNE.radius)
	local input = List.merge(norm(p.x - a.x, p.y - a.y), { dash = d < 160 and (a.stamina > 60 or a.dashing and a.stamina > 5) })
	if not decoy and not target.lock and level(a, target) then
		decideFoul(world, a, b, input, ONI_RULES, { d = d, to = to, clear = pathClear(world.stage, a, target, TUNE.radius - 1) })
	end
	return input
end

local DIRS = {}
for i = 0, 15 do
	DIRS[i + 1] = { x = math.cos((i * math.pi) / 8), y = math.sin((i * math.pi) / 8) }
end

local RUNNER_RULES = {
	punch = function(p)
		local d = p.d
		local to = p.to
		local open = p.open
		local ally = p.ally
		local allyTo = p.allyTo
		if open and d < FOULS.punch.range and not ally then
			return { p = 1, dir = to }
		end
		return ally and d < 170 and { p = if ally.isPlayer then 0.12 else 0.35, dir = allyTo } -- 目の前の味方を殴って、身代わりにする（プレイヤーは狙われすぎないよう控えめに）
	end,
	slide = function(p)
		local d = p.d
		local to = p.to
		local clear = p.clear
		local away = p.away
		local open = p.open
		if not open then
			return nil
		end
		if d > 45 and clear and d < 120 then
			return { p = 0.35, dir = to } -- 正面から転ばせに行く
		end
		return away and d < 120 and { p = 0.5 } -- 逃げる向きに滑って距離をかせぐ
	end,
	sand = function(p)
		local d = p.d
		local clear = p.clear
		local blind = p.blind
		return clear and not blind and d < FOULS.sand.range - 15 and { p = 0.5 }
	end,
	seize = function(p)
		local d = p.d
		local to = p.to
		local open = p.open
		local ally = p.ally
		local allyTo = p.allyTo
		local allyD = p.allyD
		if ally and allyD < FOULS.seize.range and d < 170 then
			return { p = if ally.isPlayer then 0.08 else 0.25, dir = allyTo } -- 味方を掴んで盾にする
		end
		return open and d < FOULS.seize.range and { p = 0.25, dir = to }
	end,
	pitch = function(p)
		local d = p.d
		local clear = p.clear
		local to = p.to
		local open = p.open
		return open and clear and d < FOULS.pitch.range - 10 and { p = 0.5, dir = to }
	end,
	kick = function(p)
		local d = p.d
		local clear = p.clear
		return clear and d > 45 and d < 230 and { p = 0.5 }
	end,
	burrow = function(p)
		local d = p.d
		return d < 80 and { p = 0.7 }
	end,
	decoy = function(p)
		local d = p.d
		return d < 190 and { p = 0.3 }
	end,
	roll = function(p)
		local d = p.d
		local to = p.to
		local clear = p.clear
		local open = p.open
		return open and clear and d < 125 and { p = 0.6, dir = to }
	end,
	cloud = function(p)
		local d = p.d
		return d < 100 and { p = 0.4 }
	end,
	dive = function(p)
		local d = p.d
		local clear = p.clear
		local open = p.open
		return open and clear and d < 150 and { p = 0.4 }
	end,
}
RUNNER_RULES.double = RUNNER_RULES.slide
RUNNER_RULES.slide2 = RUNNER_RULES.slide

-- 掴んでいる間：鬼は投げて倒す。逃走者は、味方なら鬼の方へ向けて盾にし、近づかれたら投げつける。鬼なら遠くへ投げる
function drag(world, a)
	local held = heldBy(world, a)
	local oni = getOni(world)
	local dir = table.clone(a.face)
	local ready = true
	if a.role == "runner" and held ~= oni then
		local to = norm(oni.x - a.x, oni.y - a.y)
		dir = if to.x ~= 0 or to.y ~= 0 then to else dir
		ready = dist(a, oni) < 120 or a.seizing.left < 0.4
	end
	return { x = dir.x * 0.3, y = dir.y * 0.3, dash = false, foul = if ready then "seize" else nil }
end

-- 滑り台の入口（高い側の、少し内側）
local function gate(o)
	local axis = o.rise.axis
	local from = o.rise.from
	local to = o.rise.to
	local k = if from > to then 0.12 else 0.88
	return if axis == "x" then { x = o.x + o.w * k, y = o.y + o.h / 2 } else { x = o.x + o.w / 2, y = o.y + o.h * k }
end

function run(world, a, b)
	local oni = getOni(world)
	local real = dist(a, oni)
	local land = walkable(world.stage, a, b.nimble and b.perch <= 0 and real > 70)
	if a.lured and real > FOULS.lure.giveUp then
		-- 助けを呼ぶ声にだまされて寄っていく
		b.state = "lured"
		local p = steerPoint(land, a, a.lured, TUNE.radius)
		return if dist(a, a.lured) > 20
			then List.merge(norm(p.x - a.x, p.y - a.y), { dash = false })
			else { x = 0, y = 0, dash = false }
	end
	-- 前のラウンドの仕返し：鬼が遠いうちは、うらみの相手にまとわりついて殴りにかかる
	local foe = a.grudge and List.find(world.actors, function(o)
		return o.id == a.grudge and o.role == "runner"
	end)
	if foe and real > 110 and real < 420 then
		b.state = "revenge"
		local p = steerPoint(land, a, foe, TUNE.radius)
		local near = dist(a, foe) < FOULS.punch.range - 8 and level(a, foe)
		if
			near
			and dist(foe, oni) < 240
			and not foe.lock
			and foe.guard <= 0
			and canFoul(world, a, "punch")
			and world.rng() < 0.5
		then
			return List.merge(norm(foe.x - a.x, foe.y - a.y), { dash = false, foul = "punch" })
		end
		return List.merge(if near then { x = 0, y = 0 } else norm(p.x - a.x, p.y - a.y), { dash = false })
	end
	if a.z > ON_TOP and b.perch < PERCH then
		-- 遊具の上：鬼が登ってくるまで待ち、来たら滑り台へ
		if oni.z < 8 then
			return { x = 0, y = 0, dash = false }
		end
		local chute = List.find(world.stage.obstacles, function(o)
			return o.slick and dist(a, gate(o)) < 130
		end)
		if chute and dist(a, gate(chute)) < dist(oni, gate(chute)) then
			local q = gate(chute)
			return List.merge(norm(q.x - a.x, q.y - a.y), { dash = false })
		end
	end
	-- 鬼が置いた葉っぱ人形も、本物の鬼と見分けがつかない
	local threat = oni
	for _, q in world.decoys do
		if q.side == "oni" and dist(a, q) < dist(a, threat) then
			threat = q
		end
	end
	local d = dist(a, threat)
	b.state = if d < 260 then "flee" else "wander"
	if b.state == "wander" and b.aggression > 0 and not a.holding then
		-- 鬼が遠ければ、近くに落ちている小物を拾いに行く
		local t = List.find(world.trinkets, function(o)
			return not o.foul and math.abs(o.z - a.z) < 8 and dist(a, o) < TRINKET.seek and pathClear(land, a, o, TUNE.radius - 1)
		end)
		if t then
			return List.merge(
				if dist(a, t) > TRINKET.reach - 10 then norm(t.x - a.x, t.y - a.y) else { x = 0, y = 0 },
				{ dash = false }
			)
		end
	end
	local area = world.stage.bounds
	local dir = DIRS[1]
	local best = -math.huge
	for _, c in DIRS do
		local s = (c.x * b.input.x + c.y * b.input.y) * 0.15 + world.rng() * 0.08
		-- 少し先と、その先の2点で評価する。壁に向かう方向は実際に進める位置で測るので得点が伸びない
		for _, reach in { 60, 150 } do
			local p = {
				x = clamp(a.x + c.x * reach, area.x + TUNE.radius, area.x + area.w - TUNE.radius),
				y = clamp(a.y + c.y * reach, area.y + TUNE.radius, area.y + area.h - TUNE.radius),
			}
			local edge = math.min(p.x - area.x, area.x + area.w - p.x, p.y - area.y, area.y + area.h - p.y)
			s -= clamp((80 - edge) / 80, 0, 1) * 0.35
			if dist(a, p) < 12 then
				s -= 0.3 -- 隅に向かって足踏みし続けない
			end
			if not pathClear(land, a, p, TUNE.radius - 1) then
				s -= if reach < 100 then 0.8 else 0.3
			end
			for _, t in world.traps do
				if reach < 100 and dist(p, t) < 40 then
					s -= 0.4
				end
			end
			if b.state == "flee" then
				-- 途中で鬼に最も近づく距離も見て、鬼の脇へ突っ込むのを避ける
				local mid = { x = (a.x + p.x) / 2, y = (a.y + p.y) / 2 }
				s += math.min(dist(p, threat) - d, 1.5 * (dist(mid, threat) - d) + 30) / reach * 0.8
				if not sightClear(world.stage, p, threat) then
					s += 0.15
				end
			end
		end
		if s > best then
			best = s
			dir = c
		end
	end
	local lazy = b.state == "wander" and a.stamina < 80
	local input = {
		x = if lazy then 0 else dir.x,
		y = if lazy then 0 else dir.y,
		dash = d < 130 and not oni.lock and (a.stamina > 40 or d < 60),
	}
	if not oni.lock and real < 240 and level(a, oni) then
		local hit = punchTarget(world, a)
		local ally = if hit and hit ~= oni and not hit.lock and hit.guard <= 0 then hit else nil
		decideFoul(world, a, b, input, RUNNER_RULES, {
			d = real,
			to = norm(oni.x - a.x, oni.y - a.y),
			open = oni.guard <= 0,
			blind = oni.blind > 0,
			clear = pathClear(world.stage, a, oni, TUNE.radius),
			away = pathClear(world.stage, a, { x = a.x + dir.x * 170, y = a.y + dir.y * 170 }, TUNE.radius),
			ally = ally,
			allyTo = if ally then norm(hit.x - a.x, hit.y - a.y) else nil,
			allyD = if ally then dist(a, hit) else math.huge,
		})
	end
	return input
end

return {
	createBrain = createBrain,
	aiInput = aiInput,
}
