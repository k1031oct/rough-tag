-- 場外：捕まって抜けた者は、奥の柵の外から、紙玉と黒板消しを交互に投げ込める。プレイヤーもAIも同じ仕組み。
-- 放物線で飛び、落ちる場所は投げた時に決まる（床に影が出るので、向きを変えればよけられる）。
-- 歯止め：回数、待ち時間、当たった相手がしばらく次を受けないこと。効果は一瞬のよろけとふらつきだけで、成績にも数えない。
-- 投げ込みも反則で、先生に見られれば悪名が付く。退場ペナルティの間は投げられない。
local List = require("./List")
local Acts = require("./Acts")
local Config = require("./Config")
local LOBS = Config.LOBS
local S = Config.SIDELINE
local TUNE = Config.TUNE
local Geometry = require("./Geometry")
local angleDiff = Geometry.angleDiff
local clamp = Geometry.clamp
local dist = Geometry.dist
local instant = Acts.instant
local intangible = Acts.intangible
local stagger = Acts.stagger
local stopMotion = Acts.stopMotion
local succeed = Acts.succeed
local Referee = require("./Referee")
local clearMark = Referee.clearMark
local Trinkets = require("./Trinkets")
local spill = Trinkets.spill

-- 捕まった者を場外へ出す
local function sendOut(world, a)
	local b = world.stage.bounds
	stopMotion(world, a)
	if a.holding then
		spill(world, a, a.holding)
	end
	local seat = #List.filter(world.actors, function(o)
		return o.role == "out"
	end)
	a.role = "out"
	a.lock = nil
	a.holding = nil
	a.emote = 0
	a.gesture = nil
	a.lured = nil
	a.toss = nil
	a.trial = nil
	a.x = b.x + b.w / 2 + (seat - 2) * S.seat
	a.y = b.y - S.gap
	a.z = 0
	a.vz = 0
	a.top = 0
	a.air = false
	a.climbing = false
	a.zone = nil
	a.hiding = 0
	a.vel = { x = 0, y = 0 }
	a.face = { x = 0, y = 1 }
	a.moving = false
	a.dashing = false
	a.blind = 0
	a.wobble = 0
	a.lobs = S.max
	a.cooldown.lob = S.wait
	if a.brain then
		a.brain.think = math.max(a.brain.think, S.wait + world.dice() * S.think)
	end
	if world.referee.markedId == a.id then
		clearMark(world)
	end
end

local function canLob(a)
	return a.lobs > 0
end

-- 次に投げる物
local function lobKind(a)
	return if (S.max - a.lobs) % 2 == 1 then "eraser" else "paper"
end

-- いま投げると、どこに落ちるか。向いている方に一番近い相手の、走る先を狙う
local function aimLob(world, a)
	local b = world.stage.bounds
	local look = math.atan2(a.face.y, a.face.x)
	local function off(o)
		return math.abs(angleDiff(math.atan2(o.y - a.y, o.x - a.x), look))
	end

	local target = List.sort(
		List.filter(world.actors, function(o)
			return o.role ~= "out" and not intangible(o) and off(o) <= S.aim
		end),
		function(p, q)
			return off(p) - off(q)
		end
	)[1] or nil
	local to = target or { x = a.x + a.face.x * S.blank, y = a.y + a.face.y * S.blank }
	local time = S.air + dist(a, to) / S.pace
	local ahead = if target and not target.lock then time * S.lead else 0
	return {
		target = target,
		time = time,
		x = clamp(to.x + (target and target.vel.x or 0) * ahead, b.x + TUNE.radius, b.x + b.w - TUNE.radius),
		y = clamp(to.y + (target and target.vel.y or 0) * ahead, b.y + TUNE.radius, b.y + b.h - TUNE.radius),
	}
end

local function lob(world, a, foul)
	local v49 = aimLob(world, a)
	local x = v49.x
	local y = v49.y
	local time = v49.time
	local function miss()
		return if a.brain then (world.dice() * 2 - 1) * S.miss else 0
	end

	world.nextId += 1
	table.insert(world.lobs, {
		id = world.nextId,
		kind = lobKind(a),
		from = { x = a.x, y = a.y },
		x = x + miss(),
		y = y + miss(),
		time = time,
		left = time,
		foul = foul,
	})
	a.lobs -= 1
	instant(world, a, foul)
end

local function stepLobs(world, dt)
	world.lobGap = math.max(0, world.lobGap - dt)
	world.lobs = List.filter(world.lobs, function(p)
		p.left -= dt
		if p.left > 0 then
			return true
		end
		local radius = LOBS[p.kind].radius
		local time = LOBS[p.kind].stagger
		local wobble = LOBS[p.kind].wobble
		local near = List.sort(
			List.filter(world.actors, function(o)
				return o.role ~= "out" and not o.lock and not intangible(o) and o.heckled <= 0 and dist(o, p) <= radius
			end),
			function(q, r)
				return dist(q, p) - dist(r, p)
			end
		)
		for _, o in near do
			if wobble then
				o.wobble = math.max(o.wobble, wobble)
				succeed(world, p.foul, o)
			elseif not stagger(world, o, p.foul, time) then
				continue
			end
			o.heckled = S.spare
			if not wobble then
				break
			end
		end
		table.insert(world.events, { type = "plop", kind = p.kind, x = p.x, y = p.y })
		return false
	end)
end

return {
	sendOut = sendOut,
	canLob = canLob,
	lobKind = lobKind,
	aimLob = aimLob,
	lob = lob,
	stepLobs = stepLobs,
}
