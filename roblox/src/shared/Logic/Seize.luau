-- 掴む：近くの相手を掴んで、引きずる・盾にする・投げ飛ばす。だれでも使える反則。
-- 鬼のタッチ（捕獲。Grab のあがきで振りほどく）とは別物で、掴んだだけでは捕まえたことにならない。
-- 掴んでいる側は a.seizing = { id, left, age, angle, foul }、掴まれた側は lock.kind = 'seized' になる。
local List = require("./List")
local Acts = require("./Acts")
local Config = require("./Config")
local FOULS = Config.FOULS
local TUNE = Config.TUNE
local Geometry = require("./Geometry")
local angleDiff = Geometry.angleDiff
local clamp = Geometry.clamp
local norm = Geometry.norm
local resolveCollision = Geometry.resolveCollision
local disable = Acts.disable
local facing = Acts.facing
local instant = Acts.instant
local resent = Acts.resent
local stopMotion = Acts.stopMotion
local succeed = Acts.succeed
local finishFoul = Acts.finishFoul
local taggable = Acts.taggable
local Referee = require("./Referee")
local witness = Referee.witness

local S = FOULS.seize
local function find(world, id)
	return List.find(world.actors, function(a)
		return a.id == id
	end)
end

local function heldBy(world, a)
	return if a.seizing then find(world, a.seizing.id) else nil
end

local function holderOf(world, a)
	return List.find(world.actors, function(o)
		return (o.seizing and o.seizing.id) == a.id
	end) or nil
end

-- 掴んだ。鬼は力が強く、早く振りほどく
local function takeHold(world, a, target, foul)
	stopMotion(world, target)
	target.lock = { kind = "seized", left = math.huge }
	a.seizing = {
		id = target.id,
		left = if target.role == "oni" then S.holdOni else S.hold,
		age = 0,
		angle = math.atan2(target.y - a.y, target.x - a.x),
		foul = foul,
	}
	succeed(world, foul, target)
	table.insert(world.events, { type = "seize", id = target.id, by = a.id })
end

-- 手を離す。相手の行動不能は、掴みによるものだけを解く
local function letGo(world, a)
	local foul = a.seizing.foul
	local target = heldBy(world, a)
	a.seizing = nil
	if (target.lock and target.lock.kind) == "seized" then
		target.lock = nil
	end
	finishFoul(world, foul)
	return target
end

local function canHurl(a)
	return (a.seizing ~= nil) and a.seizing.age >= S.windup
end

-- 向いている方へ投げ飛ばす。落ちた相手はしばらく起き上がれない（鬼なら、あがかれずにタッチできる）
local function hurl(world, a, foul)
	local f = FOULS.hurl
	local target = letGo(world, a)
	disable(world, target, "fall", f.stun)
	target.tossed = 1.2
	target.toss = { by = a.id, foul = foul, left = 1.2 }
	target.motion = { kind = "shoved", foul = nil, dir = table.clone(a.face), left = f.time, speed = f.speed }
	resent(a, target)
	succeed(world, foul, target)
	instant(world, a, foul)
end

-- 鬼の手が target に届いた。掴んでいる相手を鬼の方へ向けていれば、そちらが代わりに触られる。
-- 盾にされた側も、ふつうにあがける
local function shielded(world, oni, target)
	local holder = if target.seizing then target else holderOf(world, target)
	if not holder or holder == oni then
		return target
	end
	local held = heldBy(world, holder)
	if held == oni or not List.includes(taggable(world), held) or facing(holder, oni) > S.shieldAngle then
		return target
	end
	letGo(world, holder)
	resent(holder, held)
	local away = norm(holder.x - oni.x, holder.y - oni.y)
	holder.motion = {
		kind = "sprint",
		foul = nil,
		dir = if away.x ~= 0 or away.y ~= 0 then away else table.clone(holder.face),
		left = 0.25,
		speed = 300,
	}
	holder.stamina = math.max(0, holder.stamina - FOULS.shield.stamina)
	local foul = { kind = "shield", by = holder.id, hit = false, seen = false, done = false, credited = false }
	table.insert(world.events, { type = "shield", id = holder.id, targetId = held.id })
	succeed(world, foul, held)
	instant(world, holder, foul)
	return held
end

-- inputs: 人が動かすキャラの、このステップの入力 { [id] = 入力 }。press は何かのボタンを押したか（掴まれているときは、連打で早く抜けられる）
local function stepSeize(world, inputs, dt)
	for _, a in world.actors do
		local g = a.seizing
		if not g then
			continue
		end
		local target = heldBy(world, a)
		-- 殴られた・滑った・捕まったなどで、手が離れた
		if a.role == "out" or a.lock or a.motion or (target.lock and target.lock.kind) ~= "seized" then
			local freed = (target.lock and target.lock.kind) == "seized"
			letGo(world, a)
			if freed then
				target.guard = TUNE.wakeGuard
			end
			continue
		end
		g.age += dt
		g.left -= dt * (if target.brain then 1 else S.playerPace)
		if target.isPlayer and inputs[target.id].press then
			g.left -= S.mash * target.perks.mash
		end
		witness(world, a, g.foul) -- 掴んでいる間は、ずっと見つかるおそれがある
		if a.lock then
			continue -- 退場ペナルティ。次のステップで手が離れる
		end
		if g.left <= 0 then
			-- 振りほどかれた
			letGo(world, a)
			a.lock = { kind = "stiff", left = S.breakStiff }
			target.guard = TUNE.wakeGuard
			target.slippery = math.max(target.slippery, S.slippery)
			table.insert(world.events, { type = "unhand", id = target.id, by = a.id })
			continue
		end
		-- 掴んだ相手を、向いている方の目の前に置く。壁を抜けないよう、手元から少しずつ押し出す
		g.angle += clamp(angleDiff(math.atan2(a.face.y, a.face.x), g.angle), -S.swing * dt, S.swing * dt)
		local p = { x = a.x, y = a.y, z = a.z }
		for _ = 1, 3 do
			p.x += math.cos(g.angle) * S.gap / 3
			p.y += math.sin(g.angle) * S.gap / 3
			resolveCollision(world.stage, p, TUNE.radius)
		end
		target.x = p.x
		target.y = p.y
		target.z = a.z
		target.vz = 0
		target.air = a.air
		target.top = a.z
		target.vel = { x = 0, y = 0 }
		target.face = norm(a.x - p.x, a.y - p.y)
		if target.face.x == 0 and target.face.y == 0 then
			target.face = { x = -a.face.x, y = -a.face.y }
		end
	end
end

return {
	heldBy = heldBy,
	holderOf = holderOf,
	takeHold = takeHold,
	letGo = letGo,
	canHurl = canHurl,
	hurl = hurl,
	shielded = shielded,
	stepSeize = stepSeize,
}
