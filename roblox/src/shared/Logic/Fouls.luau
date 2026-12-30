-- 犯則の実行。判定（悪名・目撃）は Referee、いつ使うかは Ai かプレイヤーが決める。
local List = require("./List")
local Characters = require("./Characters")
local CHARACTERS = Characters.CHARACTERS
local Config = require("./Config")
local FOULS = Config.FOULS
local TERRAIN = Config.TERRAIN
local TUNE = Config.TUNE
local Geometry = require("./Geometry")
local clamp = Geometry.clamp
local dist = Geometry.dist
local norm = Geometry.norm
local pathClear = Geometry.pathClear
local resolveCollision = Geometry.resolveCollision
local sightClear = Geometry.sightClear
local wallClear = Geometry.wallClear
local Acts = require("./Acts")
local getOni = Acts.getOni
local intangible = Acts.intangible
local vulnerable = Acts.vulnerable
local enemiesOf = Acts.enemiesOf
local level = Acts.level
local nearest = Acts.nearest
local facing = Acts.facing
local taggable = Acts.taggable
local succeed = Acts.succeed
local finishFoul = Acts.finishFoul
local instant = Acts.instant
local disable = Acts.disable
local resent = Acts.resent
local Referee = require("./Referee")
local addInfamy = Referee.addInfamy
local witness = Referee.witness
local Seize = require("./Seize")
local canHurl = Seize.canHurl
local hurl = Seize.hurl
local takeHold = Seize.takeHold
local Lobs = require("./Lobs")
local lob = Lobs.lob
local canLob = Lobs.canLob
local Trinkets = require("./Trinkets")
local nearTrinket = Trinkets.nearTrinket
local pickUp = Trinkets.pickUp
local pitch = Trinkets.pitch

local seizeTarget, kickable, START, stepProp

-- パンチとスライディングは、鬼にも逃走者にも当たる（ホー先生は actors に入らないので対象外）
local function anyoneBut(world, a)
	return List.filter(world.actors, function(o)
		return o ~= a and o.role ~= "out"
	end)
end

-- slot: 'special'（キャラ固有）、'taunt'（あおり）と 'seize' はだれでもいつでも、共通犯則の種類のどれか。使えないものは nil
-- 'seize' は「掴む・拾う → もう一度で投げる」。掴める相手が正面にいなければ、足元の小物を拾う（pickup だけは反則ではない）
-- 場外（role が out）では 'lob' だけが使える
local function slotKind(world, a, slot)
	if a.role == "out" then
		return if slot == "lob" then slot else nil
	end
	if slot == "taunt" then
		return slot
	end
	if slot == "seize" then
		if a.seizing then
			return "hurl"
		end
		if a.holding then
			return "pitch"
		end
		return if nearTrinket(world, a) and ((a.cooldown.seize or 0) > 0 or not seizeTarget(world, a)) then "pickup" else slot
	end
	if slot ~= "special" then
		return if a.loadout[a.role] and List.includes(a.loadout[a.role], slot) then slot else nil
	end
	local kind = CHARACTERS[a.id].signature
	return if kind == "double" and a.again > 0 then "slide2" else kind
end

local function canFoul(world, a, slot)
	local kind = slotKind(world, a, slot)
	if not kind or world.phase ~= "play" or a.lock or a.motion then
		return false
	end
	if kind == "pickup" then
		return true
	end
	if a.seizing and kind ~= "hurl" then
		return false -- 両手がふさがっている
	end
	local f = FOULS[kind]
	if kind == "hurl" then
		return a.stamina >= f.stamina and canHurl(a)
	end
	if kind == "pitch" then
		return a.stamina >= f.stamina
	end
	if kind == "lob" and not canLob(a) then
		return false
	end
	if a.stamina < f.stamina or kind ~= "slide2" and (a.cooldown[slot] or 0) > 0 then
		return false
	end
	if kind == "kick" then
		return kickable(world, a) ~= nil
	end
	if kind == "trap" then
		return #List.filter(world.traps, function(t)
			return t.owner == a.id
		end) < f.max
	end
	return true
end

local function useFoul(world, a, slot)
	if not canFoul(world, a, slot) then
		return false
	end
	local kind = slotKind(world, a, slot)
	if kind == "pickup" then
		return pickUp(world, a)
	end
	a.stamina -= FOULS[kind].stamina
	if kind == "slide2" then
		a.again = 0
	elseif kind ~= "hurl" and kind ~= "pitch" then
		a.cooldown[slot] = FOULS[kind].cooldown
	end
	local foul = {
		kind = if kind == "double" then "slide" else kind,
		by = a.id,
		hit = false,
		seen = false,
		done = false,
		credited = false,
	}
	a.gesture = { kind = foul.kind, left = TUNE.gestureTime }
	table.insert(world.events, { type = "foul", kind = foul.kind, id = a.id })
	START[kind](world, a, foul)
	return true
end

local function start(a, kind, foul, dir, extra)
	if extra == nil then
		extra = {}
	end
	a.motion = List.merge(
		{ kind = kind, foul = foul, dir = table.clone(dir), left = FOULS[kind].time, speed = FOULS[kind].speed },
		extra
	)
	a.face = table.clone(dir)
end

local function toward(a, b)
	local d = norm(b.x - a.x, b.y - a.y)
	return if d.x ~= 0 or d.y ~= 0 then d else table.clone(a.face)
end

-- 蹴り出せる障害物（すぐそばにあるもの）
function kickable(world, a)
	for _, o in world.stage.obstacles do
		local p = { x = clamp(a.x, o.x, o.x + o.w), y = clamp(a.y, o.y, o.y + o.h) }
		if dist(a, p) <= FOULS.kick.range then
			return o
		end
	end
	return nil
end

-- パンチの相手：正面にいる一番近い者。正面に誰もいなければ、射程内の鬼へ振り向いて殴る
local function punchTarget(world, a)
	local f = FOULS.punch
	local list = List.filter(anyoneBut(world, a), function(o)
		return not intangible(o) and wallClear(world.stage, a, o)
	end)
	return nearest(
		a,
		List.filter(list, function(o)
			return facing(a, o) <= f.halfAngle
		end),
		f.range
	) or nearest(
		a,
		List.filter(list, function(o)
			return o.role ~= a.role
		end),
		f.range
	)
end

-- 掴む相手：正面にいる一番近い者。手すきの相手だけ（掴んでいる最中の者どうしの取り合いはしない）
function seizeTarget(world, a)
	local f = FOULS.seize
	return nearest(
		a,
		List.filter(anyoneBut(world, a), function(o)
			return vulnerable(o) and not o.seizing and facing(a, o) <= f.halfAngle and wallClear(world.stage, a, o)
		end),
		f.range,
		TERRAIN.lowReach
	)
end

-- あおる相手：近くにいて、こちらが見えている一番近い敵。高さは問わない（遊具の上からでもよい）
local function tauntTarget(world, a)
	return nearest(
		a,
		List.filter(enemiesOf(world, a), function(o)
			return not intangible(o) and sightClear(world.stage, a, o)
		end),
		FOULS.taunt.range,
		math.huge
	)
end

START = {
	seize = function(world, a, foul)
		local target = seizeTarget(world, a)
		if target then
			a.face = toward(a, target)
			takeHold(world, a, target, foul) -- 見られるかどうかは、離すまで Seize が見続ける
			witness(world, a, foul)
			return
		end
		a.lock = { kind = "stiff", left = FOULS.seize.missStiff }
		instant(world, a, foul)
	end,
	hurl = hurl,
	pitch = pitch,
	lob = lob,
	taunt = function(world, a, foul)
		local target = tauntTarget(world, a)
		if target then
			a.face = toward(a, target)
		end
		start(a, "taunt", foul, a.face)
		foul.targetId = target and target.id or nil
	end,
	punch = function(world, a, foul)
		local f = FOULS.punch
		local target = punchTarget(world, a)
		if target then
			a.face = toward(a, target)
		end
		if target and vulnerable(target) then
			disable(world, target, "stun", f.stun)
			-- 殴った向きへ突き飛ばす。味方を鬼の側へ飛ばせば「身代わり」になる
			target.toss = { by = a.id, foul = foul, left = 1.2 } -- だれが突っ込ませたか（Tricks）
			target.tossed = 1.2 -- この間に高所から落ちる・水たまりや回る遊具に突っ込むと、痛手が増える
			target.motion = { kind = "shoved", foul = nil, dir = table.clone(a.face), left = f.knockTime, speed = f.knock }
			resent(a, target)
			succeed(world, foul, target)
		else
			a.lock = { kind = "stiff", left = f.missStiff }
		end
		instant(world, a, foul)
	end,
	slide = function(_, a, foul)
		start(a, "slide", foul, a.face)
	end,
	double = function(_, a, foul)
		start(a, "slide", foul, a.face)
		a.again = FOULS.slide.time + FOULS.double.window
	end,
	slide2 = function(_, a, foul)
		start(a, "slide2", foul, a.face)
	end,
	sand = function(world, a, foul)
		local f = FOULS.sand
		-- 砂場では、遠くまで届いて長く効く
		local rich = a.zone == "sandbox"
		local range = f.range * (if rich then TERRAIN.sandReach else 1)
		local near = nearest(a, enemiesOf(world, a), range)
		if near then
			a.face = toward(a, near)
		end
		a.gesture.face = table.clone(a.face)
		if rich then
			foul.trick = "sandbox"
		end
		for _, o in enemiesOf(world, a) do
			if
				dist(a, o) > range
				or facing(a, o) > f.halfAngle
				or intangible(o)
				or not level(a, o)
				or not wallClear(world.stage, a, o)
			then
				continue
			end
			o.blind = f.blind * (if rich then TERRAIN.sandBlind else 1)
			succeed(world, foul, o)
		end
		instant(world, a, foul)
	end,
	kick = function(world, a, foul)
		local target = getOni(world)
		local dir = toward(a, target)
		a.face = table.clone(dir)
		world.nextId += 1
		table.insert(world.props, {
			id = world.nextId,
			x = a.x + dir.x * 30,
			y = a.y + dir.y * 30,
			dir = dir,
			foul = foul,
			left = FOULS.kick.rollTime,
			rest = FOULS.kick.restTime,
			box = nil,
		})
		instant(world, a, foul)
	end,
	rocket = function(_, a, foul)
		start(a, "rocket", foul, a.face)
	end,
	trap = function(world, a, foul)
		world.nextId += 1
		table.insert(
			world.traps,
			{ id = world.nextId, owner = a.id, x = a.x, y = a.y, z = a.z, arm = FOULS.trap.armTime, foul = foul }
		)
		instant(world, a, foul)
	end,
	phase = function(_, a, foul)
		start(a, "phase", foul, a.face)
	end,
	lure = function(world, a, foul)
		local f = FOULS.lure
		for _, o in enemiesOf(world, a) do
			if not o.brain or o.lock or o.lureGuard > 0 or dist(a, o) > f.range then
				continue
			end
			o.lured = { x = a.x, y = a.y, left = f.time }
			o.lureGuard = f.time + 5 -- 続けざまには引っかからない
			succeed(world, foul, o)
		end
		instant(world, a, foul)
	end,
	reach = function(world, a, foul)
		local f = FOULS.reach
		local target = nearest(
			a,
			List.filter(taggable(world), function(o)
				return wallClear(world.stage, a, o)
			end),
			f.range
		)
		if target then
			a.face = toward(a, target)
			a.gesture.length = dist(a, target)
			succeed(world, foul, target)
		else
			a.lock = { kind = "stiff", left = f.missStiff }
		end
		instant(world, a, foul)
		if target and (a.lock and a.lock.kind) ~= "penalty" then
			world.capture(a, target)
		end
	end,
	burrow = function(_, a, foul)
		start(a, "burrow", foul, a.face)
	end,
	decoy = function(world, a, foul)
		world.nextId += 1
		table.insert(
			world.decoys,
			{ id = world.nextId, owner = a.id, side = a.role, x = a.x, y = a.y, z = a.z, left = FOULS.decoy.time }
		)
		if List.some(enemiesOf(world, a), function(o)
			return dist(a, o) <= FOULS.decoy.range and not o.lock
		end) then
			succeed(world, foul, nil)
		end
		instant(world, a, foul)
	end,
	roll = function(_, a, foul)
		start(a, "roll", foul, a.face)
	end,
	cloud = function(world, a, foul)
		world.nextId += 1
		table.insert(
			world.clouds,
			{ id = world.nextId, owner = a.id, x = a.x, y = a.y, z = a.z, left = FOULS.cloud.time, foul = foul }
		)
		instant(world, a, foul)
	end,
	dive = function(world, a, foul)
		local target = nearest(
			a,
			List.filter(enemiesOf(world, a), function(o)
				return wallClear(world.stage, a, o)
			end),
			FOULS.dive.aim
		)
		start(a, "dive", foul, if target then toward(a, target) else a.face)
	end,
}

-- 犯則などによる移動中の衝突。飛んでいる間は低い障害物を、すり抜け中はすべての障害物を無視する。
local function collide(world, a)
	local kind = a.motion and a.motion.kind
	if kind ~= "phase" and kind ~= "dive" then
		return resolveCollision(world.stage, a, TUNE.radius)
	end
	local obstacles = if kind == "dive"
		then List.filter(world.stage.obstacles, function(o)
			return o.tall
		end)
		else {}
	if kind == "phase" and not pathClear(world.stage, a, { x = a.x + 0.01, y = a.y }, 0) then
		if not a.motion.foul.hit then
			succeed(world, a.motion.foul, nil)
		end
	end
	return resolveCollision(List.merge(world.stage, { obstacles = obstacles }), a, TUNE.radius)
end

-- 移動後に呼ぶ。push は壁からの押し出しの向き。
local function stepMotion(world, a, push, dt)
	local m = a.motion
	if not m then
		return
	end
	m.left -= dt
	local f = FOULS[m.kind]
	local crashed = push.x * m.dir.x + push.y * m.dir.y < -0.5
	if (m.kind == "slide" or m.kind == "slide2") and (a.zone == "wax" or a.zone == "puddle") then
		m.foul.trick = "wax"
	end
	local function strike(lockKind, time, list, reach)
		if list == nil then
			list = enemiesOf(world, a)
		end
		if reach == nil then
			reach = nil
		end
		local t = nearest(a, List.filter(list, vulnerable), f.range, reach)
		if not t then
			return false
		end
		resent(a, t)
		disable(world, t, lockKind, time)
		succeed(world, m.foul, t)
		return true
	end

	local function crash(kind, left)
		a.lock = { kind = kind, left = left }
		table.insert(world.events, { type = "crash", id = a.id })
	end

	local over = m.left <= 0
	local bounce = nil
	if m.kind == "slide" or m.kind == "slide2" then
		strike("fall", f.stun, anyoneBut(world, a), TERRAIN.lowReach) -- 通り道にいた全員を転ばせる。成功は1回と数える
		if crashed then
			crash("fall", f.wallFall)
		end
		over = over or crashed
	elseif m.kind == "roll" then
		strike("stun", f.stun)
		over = over or crashed
		if over then
			a.lock = { kind = "stun", left = f.dizzy }
		end
	elseif m.kind == "dive" then
		local hit = strike("stun", f.stun, nil, math.huge)
		over = over or (crashed or hit)
		if over then
			table.insert(world.events, { type = "land", id = a.id })
			if not m.foul.hit then
				a.lock = { kind = "stiff", left = f.missStiff }
			elseif a.role == "runner" then
				bounce = { x = -m.dir.x, y = -m.dir.y } -- つついた反動で飛びのく
			end
		end
	elseif m.kind == "rocket" then
		if crashed then
			crash("stun", f.wallStun)
		end
		over = over or crashed
	elseif m.kind == "burrow" then
		if over then
			a.motion = nil -- 地上に出てから判定する
			strike("fall", f.trip)
			table.insert(world.events, { type = "land", id = a.id })
		end
	elseif m.kind ~= "taunt" then
		over = over or crashed
	end
	-- 地中の移動は見えない。出てきた瞬間だけが目撃の対象
	if m.foul and (m.kind ~= "burrow" or over) then
		witness(world, a, m.foul)
	end
	if not over then
		return
	end
	-- あおりは、相手の近くで最後までやり切り、一度も見られなかったときだけポイントになる
	if m.kind == "taunt" and m.foul.targetId and not m.foul.seen then
		local paid = a.stats.taunts < f.max
		if paid then
			a.stats.taunts += 1
		end
		table.insert(world.events, { type = "taunt", id = a.id, targetId = m.foul.targetId, paid = paid })
	end
	if m.kind == "phase" and not m.foul.seen then
		addInfamy(world, a, f.unseenInfamy, false)
	end
	a.motion = if bounce and (a.lock and a.lock.kind) ~= "penalty"
		then { kind = "sprint", foul = nil, dir = bounce, left = 0.25, speed = 300 }
		else nil
	if m.foul then
		finishFoul(world, m.foul)
	end
end

-- 地面に残るもの：罠・煙・人形・転がした玉
local function stepThings(world, dt)
	local present = List.filter(world.actors, function(a)
		return a.role ~= "out" and not intangible(a)
	end)
	world.traps = List.filter(world.traps, function(t)
		t.arm -= dt
		local owner = List.find(present, function(o)
			return o.id == t.owner
		end)
		if not owner or dist(owner, t) > FOULS.trap.range + 4 then
			t.left = true -- 置いた本人は、一度離れてから踏む
		end
		if t.arm > 0 then
			return true
		end
		local a = List.find(present, function(o)
			return (o ~= owner or t.left)
				and not o.lock
				and o.guard <= 0
				and (o.motion and o.motion.kind) ~= "dive"
				and dist(o, t) <= FOULS.trap.range
				and level(o, t, TERRAIN.lowReach)
		end)
		if not a then
			return true
		end
		disable(world, a, "fall", FOULS.trap.trip)
		if a.id ~= t.owner and a.role == "runner" then
			succeed(world, t.foul, a)
		else
			table.insert(world.events, { type = "crash", id = a.id })
		end
		return false
	end)
	world.clouds = List.filter(world.clouds, function(c)
		c.left -= dt
		for _, a in present do
			if a.id == c.owner or dist(a, c) > FOULS.cloud.range or not level(a, c) then
				continue
			end
			local fresh = a.wobble <= 0
			a.wobble = FOULS.cloud.wobble
			local owner = List.find(world.actors, function(o)
				return o.id == c.owner
			end)
			if fresh and List.includes(enemiesOf(world, owner), a) then
				succeed(world, c.foul, a)
			end
		end
		return c.left > 0
	end)
	world.decoys = List.filter(world.decoys, function(d)
		d.left -= dt
		return d.left > 0
	end)
	world.props = List.filter(world.props, function(p)
		return stepProp(world, p, dt)
	end)
end

function stepProp(world, p, dt)
	local r = TUNE.propRadius
	local f = FOULS.kick
	if p.left > 0 then
		p.left -= dt
		p.x += p.dir.x * f.speed * dt
		p.y += p.dir.y * f.speed * dt
		local push = resolveCollision(world.stage, p, r)
		local oni = getOni(world)
		if vulnerable(oni) and level(oni, p) and dist(p, oni) < r + TUNE.radius + 2 then
			disable(world, oni, "stiff", f.stagger)
			succeed(world, p.foul, oni)
			p.left = 0
		end
		if push.x ~= 0 or push.y ~= 0 then
			p.left = 0
		end
		if p.left <= 0 then
			-- 止まったら低い障害物になり、だれの道もふさぐ
			p.box = { kind = "prop", x = p.x - r, y = p.y - r, w = r * 2, h = r * 2, tall = false, top = r * 2 }
			table.insert(world.stage.obstacles, p.box)
		end
		return true
	end
	p.rest -= dt
	if p.rest > 0 then
		return true
	end
	world.stage.obstacles = List.filter(world.stage.obstacles, function(o)
		return o ~= p.box
	end)
	return false
end

return {
	slotKind = slotKind,
	canFoul = canFoul,
	useFoul = useFoul,
	punchTarget = punchTarget,
	seizeTarget = seizeTarget,
	tauntTarget = tauntTarget,
	collide = collide,
	stepMotion = stepMotion,
	stepThings = stepThings,
}
