-- 移植した Logic を、元のゲーム（trace.mjs）と同じ種・同じ入力で動かし、1行ずつ比べる。
--   node tests/parity/trace.mjs 1 60 > build/trace.txt && lune run tests/parity/compare build/trace.txt
-- 三角関数などの最後の桁は処理系で違うので、両側とも決まった桁で丸める。そのため Logic は、丸める版に置き換えて読み込む。
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local process = require("@lune/process")

local ROUND = 1e9
local function rounded(f)
	return function(...)
		return math.floor(f(...) * ROUND + 0.5) / ROUND
	end
end
local Near = { sin = rounded(math.sin), cos = rounded(math.cos), atan2 = rounded(math.atan2), exp = rounded(math.exp) }

local loaded = {}
local function load(name)
	if loaded[name] == nil then
		local source = fs.readFile(`src/shared/Logic/{name}.luau`)
		for f in Near do
			source = source:gsub(`math%.{f}%(`, `Near.{f}(`)
		end
		loaded[name] = luau.load(source, {
			debugName = name,
			environment = {
				Near = Near,
				require = function(path)
					return load(path:match("[%w_]+$"))
				end,
			},
		})()
	end
	return loaded[name]
end
local World, Stages, Characters, Rng = load("World"), load("Stages"), load("Characters"), load("Rng")
local IDS = Characters.CHARACTER_IDS

local function n(v)
	if v == math.huge then
		return "inf"
	end
	local r = math.floor(v * 1e4 + 0.5) / 1e4
	return string.format("%.4f", if r == 0 then 0 else r)
end
local function s(v)
	return if v == nil then "-" else tostring(v)
end

local lines = fs.readFile(process.args[1]):split("\n")
local at, rounds, checked = 1, 0, 0
local head
local function check(got)
	if lines[at] ~= got then
		error(`{at} 行目で食い違う（{head}）\n 元のゲーム: {lines[at]}\n Roblox 版 : {got}`, 0)
	end
	at += 1
	checked += 1
end

while lines[at] and lines[at]:sub(1, 1) == "#" do
	head = lines[at]
	at += 1
	rounds += 1
	local seed, mode, stageId, playerId, common, perked, sore = table.unpack(head:sub(3):split(" "))
	seed = tonumber(seed)
	local perks = if perked == "0"
		then {}
		else { regen = 1.5, dash = 0.7, zone = 1.4, decay = 2, hop = 0.5, mash = 1.5, rise = 1.3, mire = 0.5 }
	local world = World.createWorld({
		seed = seed,
		mode = mode,
		playerId = playerId,
		humans = { [playerId] = { perks = perks, common = common } },
		stage = Stages.STAGES[stageId],
		grudges = if sore == "0" then {} else { dogu = playerId, kuroe = playerId },
	})
	local hand = Rng.createRng(seed + 1000)
	local input = { x = 0, y = 0 }
	local me
	for _, a in world.actors do
		if a.isPlayer then
			me = a
		end
	end
	local i = 0
	while world.phase ~= "over" do
		if i % 15 == 0 then
			local a = math.floor(hand() * 8) / 8 * math.pi * 2
			local go = hand() < 0.85
			input = { x = if go then Near.cos(a) else 0, y = if go then Near.sin(a) else 0, dash = hand() < 0.4 }
		end
		local slots = { "lob" }
		if me.role ~= "out" then
			slots = table.clone(me.loadout[me.role])
			table.insert(slots, "special")
			table.insert(slots, "taunt")
			table.insert(slots, "seize")
		end
		local roll = hand()
		local now = table.clone(input)
		now.foul = if roll < 0.03 then slots[math.floor(hand() * #slots) + 1] else nil
		now.jump = roll > 0.98
		now.emote = roll > 0.5 and roll < 0.51
		now.press = now.foul ~= nil or now.jump
		now.aim = { x = 0, y = 1 }
		World.step(world, { [playerId] = now })
		for _, e in world.events do
			local more = if e.paid ~= nil then e.paid else e.amount
			check(`{i} {e.type} {s(e.id)} {s(e.kind)} {s(e.targetId or e.by)} {s(more)}`)
		end
		if i % 60 == 0 then
			local parts = {}
			for k, a in world.actors do
				parts[k] =
					`{n(a.x)},{n(a.y)},{n(a.z)},{n(a.stamina)},{n(a.infamy)},{a.role},{s(a.lock and a.lock.kind)},{s(a.zone)}`
			end
			local h = world.referee
			check(`{i} {n(h.x)} {n(h.y)} {n(h.view)} {table.concat(parts, " ")}`)
		end
		i += 1
	end
	local r = world.result
	local sores = {}
	for k, id in IDS do
		sores[k] = s(r.grudges[id])
	end
	check(
		`= {r.outcome} {r.rank} {r.caught} {n(r.survived)} {r.fouls} {r.unseenFouls} {r.penalties} {r.taunts} {r.tricks} {table.concat(
			sores,
			" "
		)}`
	)
end
print(`{rounds} ラウンド、{checked} 行がすべて一致`)
