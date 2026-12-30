-- あがき：鬼に触れられても、すぐには捕まらない。短いもがき時間の間に、印が当たりの中に来た瞬間を
-- 狙って1回だけ操作し、当たれば振りほどいて逃げ直せる。外す・間に合わないと捕獲が確定する。
-- プレイヤーもAIも同じ当たり判定を使う（AIは狙いにばらつきがある）。
local List = require("./List")
local Acts = require("./Acts")
local Config = require("./Config")
local FOULS = Config.FOULS
local SPEC = Config.SPEC
local S = Config.STRUGGLE
local Geometry = require("./Geometry")
local clamp = Geometry.clamp
local norm = Geometry.norm
local creditCapture = Acts.creditCapture
local instant = Acts.instant
local stopMotion = Acts.stopMotion
local succeed = Acts.succeed

local free

-- 倒れている・足止め中の相手は、もがけない
local HELPLESS = List.set({ "stun", "fall", "penalty", "count" })

-- 鬼が触れた。capture は捕獲を確定させる処理
local function grab(world, oni, prey, capture)
	if world.grab then
		return
	end
	creditCapture(world, oni, prey)
	stopMotion(world, oni)
	if HELPLESS[prey.lock and prey.lock.kind] then
		capture(world, oni, prey)
		return
	end
	stopMotion(world, prey)
	local width = (S.tiredZone + (S.zone - S.tiredZone) * (prey.stamina / SPEC.staminaMax))
		* S["repeat"] ^ prey.escapes
		* prey.perks.zone
	local at = S.from + world.rng() * (S.to - S.from)
	local spread = prey.brain and prey.brain.struggle or 0.4
	world.grab = {
		oniId = oni.id,
		preyId = prey.id,
		t = 0,
		at = at,
		width = width,
		capture = capture,
		plan = clamp(at + (world.rng() * 2 - 1) * spread, S.deaf / S.time, 1), -- AIが動くつもりの時刻
	}
	oni.lock = { kind = "grab", left = math.huge }
	prey.lock = { kind = "held", left = math.huge }
	oni.face = norm(prey.x - oni.x, prey.y - oni.y)
	table.insert(world.events, { type = "grab", id = prey.id, by = oni.id })
end

-- inputs: 人が動かすキャラの、このステップの入力 { [id] = 入力 }。press は何かのボタンを押したか
local function stepGrab(world, inputs, dt)
	local g = world.grab
	if not g then
		return
	end
	local function by(id)
		return List.find(world.actors, function(a)
			return a.id == id
		end)
	end

	local oni, prey = by(g.oniId), by(g.preyId)
	if (oni.lock and oni.lock.kind) ~= "grab" then
		-- 仲間が鬼を殴って助けてくれた
		world.grab = nil
		free(oni, prey)
		table.insert(world.events, { type = "rescue", id = prey.id })
		return
	end
	g.t += dt
	local now = g.t / S.time
	local tried = if prey.brain then now >= g.plan else inputs[prey.id].press and g.t >= S.deaf
	if not tried and now < 1 then
		return
	end
	world.grab = nil
	if not tried or math.abs(now - g.at) > g.width / 2 then
		prey.lock = nil
		oni.lock = prey.lock
		g.capture(world, oni, prey)
		return
	end
	local foul = { kind = "wriggle", by = prey.id, hit = false, seen = false, done = false, credited = false }
	prey.stamina = math.max(0, prey.stamina - FOULS.wriggle.stamina)
	prey.escapes += 1
	oni.lock = { kind = "stiff", left = S.oniStiff }
	free(oni, prey)
	table.insert(world.events, { type = "wriggle", id = prey.id, by = oni.id })
	succeed(world, foul, oni)
	instant(world, prey, foul) -- 見られていれば悪名が付く
end

function free(oni, prey)
	local away = norm(prey.x - oni.x, prey.y - oni.y)
	prey.lock = nil
	prey.slippery = S.slippery
	prey.motion = {
		kind = "sprint",
		foul = nil,
		dir = if away.x ~= 0 or away.y ~= 0 then away else table.clone(prey.face),
		left = 0.25,
		speed = 300,
	}
	prey.face = table.clone(prey.motion.dir)
end

return {
	grab = grab,
	stepGrab = stepGrab,
}
