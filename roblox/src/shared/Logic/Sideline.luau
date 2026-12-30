-- 場外の1体を動かす。投げ込みそのものは Lobs にある
local Acts = require("./Acts")
local Config = require("./Config")
local Fouls = require("./Fouls")
local Geometry = require("./Geometry")
local List = require("./List")
local Referee = require("./Referee")
local Terrain = require("./Terrain")

local S = Config.SIDELINE
local TUNE = Config.TUNE
local getOni = Acts.getOni
local canFoul = Fouls.canFoul
local useFoul = Fouls.useFoul
local clamp = Geometry.clamp
local norm = Geometry.norm
local canSee = Referee.canSee
local concealed = Terrain.concealed

-- AI：おおむね鬼をじゃまして仲間を助け、ときどき逃走者を道連れにする
local function think(world, a, dt)
	local b = a.brain
	b.think -= dt
	if b.think > 0 then
		return
	end
	b.think = 0.5
	if b.aggression <= 0 or world.lobGap > 0 or not canFoul(world, a, "lob") or canSee(world, a) and world.dice() < b.caution then
		return
	end
	local others = List.filter(world.actors, function(o)
		return o.role == "runner" and not concealed(o)
	end)
	local target = if world.dice() < S.foe or #others == 0 then getOni(world) else others[math.floor(world.dice() * #others) + 1]
	a.face = norm(target.x - a.x, target.y - a.y)
	if not useFoul(world, a, "lob") then
		return
	end
	world.lobGap = S.between
	b.think = a.cooldown.lob + world.dice() * S.think
end

-- 場外の1体を進める。input は World の step と同じ形
local function stepSideline(world, a, input, dt)
	a.moving = false
	a.stamina = math.min(100, a.stamina + TUNE.staminaRegenIdle * a.perks.regen * dt)
	if a.lock or world.phase ~= "play" then
		return
	end
	if a.brain then
		think(world, a, dt)
		return
	end
	local b = world.stage.bounds
	a.moving = math.abs(input.x) > 0.01
	a.x = clamp(a.x + clamp(input.x, -1, 1) * S.speed * dt, b.x + TUNE.radius, b.x + b.w - TUNE.radius)
	a.face = input.aim or { x = 0, y = 1 }
	if input.foul then
		useFoul(world, a, input.foul)
	end
end

return { stepSideline = stepSideline }
