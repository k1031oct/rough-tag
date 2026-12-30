-- 1ラウンドの状態と進行。描画・入力・音には依存しない。
-- 表現層へは world.events（直前の step で起きたこと）と状態の読み取りだけで伝える。
local List = require("./List")
local Acts = require("./Acts")
local Config = require("./Config")
local EMOTE_TIME = Config.EMOTE_TIME
local FOULS = Config.FOULS
local NO_PERKS = Config.NO_PERKS
local ONI_FOULS = Config.ONI_FOULS
local RUNNER_KIT = Config.RUNNER_KIT
local SPEC = Config.SPEC
local TUNE = Config.TUNE
local Characters = require("./Characters")
local CHARACTERS = Characters.CHARACTERS
local CHARACTER_IDS = Characters.CHARACTER_IDS
local Stages = require("./Stages")
local SCHOOLYARD = Stages.SCHOOLYARD
local Rng = require("./Rng")
local createRng = Rng.createRng
local Geometry = require("./Geometry")
local dist = Geometry.dist
local norm = Geometry.norm
local Referee = require("./Referee")
local createReferee = Referee.createReferee
local stepInfamy = Referee.stepInfamy
local stepReferee = Referee.stepReferee
local Fouls = require("./Fouls")
local collide = Fouls.collide
local disable = Acts.disable
local getOni = Acts.getOni
local level = Acts.level
local stepMotion = Fouls.stepMotion
local stepThings = Fouls.stepThings
local taggable = Acts.taggable
local useFoul = Fouls.useFoul
local Grab = require("./Grab")
local grab = Grab.grab
local stepGrab = Grab.stepGrab
local Seize = require("./Seize")
local shielded = Seize.shielded
local stepSeize = Seize.stepSeize
local Lobs = require("./Lobs")
local sendOut = Lobs.sendOut
local stepLobs = Lobs.stepLobs
local Sideline = require("./Sideline")
local stepSideline = Sideline.stepSideline
local Trinkets = require("./Trinkets")
local stepTrinkets = Trinkets.stepTrinkets
local Tricks = require("./Tricks")
local creditTrickCatch = Tricks.creditTrickCatch
local stepTricks = Tricks.stepTricks
local Terrain = require("./Terrain")
local driftOf = Terrain.driftOf
local footing = Terrain.footing
local jump = Terrain.jump
local ledgeAhead = Terrain.ledgeAhead
local stepStage = Terrain.stepStage
local stepTerrain = Terrain.stepTerrain
local surfaceAt = Terrain.surfaceAt
local Ai = require("./Ai")
local aiInput = Ai.aiInput
local createBrain = Ai.createBrain

local capture, tickTimers, finish, act, tag, summary

local STEP = 1 / 60
-- 入力。jump と press は押した瞬間だけ true（press はどのボタンでもよい。あがきに使う）
-- aim と skip は場外だけ：狙う向き { x, y } と、残り時間を見ずにラウンドを終える操作
local IDLE = { x = 0, y = 0, dash = false, jump = false, press = false, foul = nil, emote = false }
local STILL = {
	__index = function()
		return IDLE
	end,
}

-- 逃げる側と鬼で使える犯則。人の鬼は、選んだ共通犯則を1つだけ使える。
-- AIの鬼はロケットダッシュとわなを必ず持ち、残りの1つ（third）は毎回変わる
local function loadoutOf(isPlayer, common, third)
	if isPlayer then
		return { out = { "lob" }, runner = RUNNER_KIT, oni = { if List.includes(ONI_FOULS, common) then common else "rocket" } }
	end
	return { out = { "lob" }, runner = List.concat(RUNNER_KIT, { "kick" }), oni = { "rocket", "trap", third } }
end

-- mode: "live"（Roblox 版：何人でも遊べる。捕まった者が次の鬼になり、だれも抜けない）
--       "run"（にげろ：鬼は交代制） / "oni"（おに：プレイヤーが鬼。捕まった相手は抜ける）。この2つは元のゲームの遊び方
-- humans: 人が動かすキャラ { [id] = { perks = スキルの倍率, common = 鬼のときに使う共通犯則 } }
--         perks は Config の NO_PERKS を上書きする。いないキャラは AI が動かす
-- playerId: "run" と "oni" の主役（1人）。grudges: 前のラウンドのうらみ { [id] = 相手のid }
local function createWorld(p)
	local seed = p.seed or 1
	local mode = p.mode or "live"
	local playerId = p.playerId
	local grudges = p.grudges or {}
	local humans = p.humans or {}
	local stage = p.stage or SCHOOLYARD
	local rng = createRng(seed)
	local others = List.filter(CHARACTER_IDS, function(id)
		return id ~= playerId
	end)
	local firstOniId = if mode == "oni" then playerId else p.oniId or others[math.floor(rng() * #others) + 1]
	local function pick(list)
		return list[math.floor(rng() * #list) + 1]
	end

	local spots = List.slice(stage.spawns, 1)
	for i = #spots - 1, 1, -1 do
		local j = math.floor(rng() * (i + 1))
		spots[i + 1], spots[j + 1] = spots[j + 1], spots[i + 1]
	end
	local actors = List.map(CHARACTER_IDS, function(id)
		local x, y = table.unpack(if id == firstOniId then stage.spawns[1] else table.remove(spots))
		local human = humans[id]
		local isPlayer = human ~= nil
		return {
			id = id,
			x = x,
			y = y,
			isPlayer = isPlayer,
			loadout = loadoutOf(isPlayer, human and human.common, if isPlayer then nil else pick(List.slice(ONI_FOULS, 2))),
			grudge = if isPlayer then nil else grudges[id],
			perks = List.merge(NO_PERKS, human and human.perks or {}),
			emote = 0, -- あおり以外のエモートの残り時間（ルールには影響しない）
			nextGrudge = nil,
			role = if id == firstOniId then "oni" else "runner", -- runner / oni / out（捕まって場外にいる。Sideline）
			face = { x = 1, y = 0 },
			z = surfaceAt(stage, x, y).z,
			vz = 0,
			air = false,
			climbing = false, -- 足元の高さと、縦の動き
			top = 0, -- 宙に浮いてからの最高点
			zone = nil, -- いまいる場所（Stages の zones の kind）
			carried = false, -- 流れや突風に押されているか
			hiding = 0, -- 茂みに隠れ続けている時間
			vel = { x = 0, y = 0 }, -- 水たまりで残る勢い
			tossed = 0,
			slipGuard = 0,
			spun = 0,
			slippery = 0, -- ギミック用の残り時間（Terrain）
			escapes = 0, -- このラウンドで振りほどいた回数
			moving = false,
			dashing = false,
			stamina = SPEC.staminaMax,
			exhausted = false,
			infamy = 0,
			infamyHold = 0,
			lock = nil, -- 行動不能 { kind: stun|fall|stiff|penalty|count, left }
			guard = 0,
			seizing = nil, -- 掴んでいる相手（Seize）
			toss = nil, -- 殴られた・投げられた勢いの残り { by, foul, left }
			ride = 0,
			snared = 0,
			perched = 0,
			trial = nil,
			trickWait = {}, -- ギミック技の判定用（Tricks）
			bare = false,
			holding = nil,
			downed = false, -- 自分の小物が落ちている / 手に持っている小物の持ち主 / 倒れている（Trinkets）
			lobs = 0,
			heckled = 0, -- 場外から投げられる残り / 次の投げ込みが効くまで（Sideline）
			motion = nil, -- 犯則による移動 { kind, dir, left, speed, foul }
			gesture = nil, -- 犯則のしぐさ { kind, left }（表示用）
			again = 0, -- 二段スライディングの2回目を出せる残り時間
			blind = 0,
			wobble = 0,
			lured = nil,
			lureGuard = 0,
			cooldown = {}, -- 犯則ごとの待ち時間 { special, punch, … }
			caughtAt = nil, -- 最初に捕まった時刻
			brain = if isPlayer then nil else createBrain(CHARACTERS[id]),
			spell = 0, -- 鬼として過ごした時間
			catches = 0, -- 捕まえた数
			stats = { fouls = 0, unseenFouls = 0, penalties = 0, taunts = 0, tricks = 0 },
		}
	end)
	-- 始まりは互いに向き合う（プレイヤーの視界に鬼が入るように）
	local first = List.find(actors, function(a)
		return a.role == "oni"
	end)
	for _, a in actors do
		a.face = if a == first then { x = 0, y = 1 } else norm(first.x - a.x, first.y - a.y)
	end
	local world = {
		mode = mode,
		rng = rng,
		actors = actors,
		dice = createRng(bit32.bxor(seed, 0x5bd1e995)), -- 小物と場外用。rng と分けて、ほかの動きの抽選を変えない
		playerId = playerId,
		firstOniId = firstOniId,
		stage = List.merge(stage, { obstacles = table.clone(stage.obstacles) }), -- 蹴った玉が障害物として増減する
		lastOniId = nil,
		noTagBack = 0,
		grab = nil, -- つかみ合いの最中 { oniId, preyId, t, at, width }
		referee = createReferee(stage),
		traps = {},
		clouds = {},
		decoys = {},
		props = {},
		trinkets = {},
		lobs = {},
		lobGap = 0,
		fallen = nil, -- プレイヤーが捕まった時点の成績（にげろモード）。ラウンドの残りは場外から続く
		nextId = 0,
		phase = "countdown", -- countdown → play → over
		countdown = TUNE.countdown,
		timeLeft = SPEC.roundTime,
		clock = 0,
		result = nil,
		events = {},
	}
	world.capture = function(oni, target)
		if not world.grab then
			grab(world, oni, shielded(world, oni, target), capture)
		end
	end
	return world
end

local function getPlayer(world)
	return List.find(world.actors, function(a)
		return a.id == world.playerId
	end)
end

-- 途中でキャラの動かし手を替える。human が nil なら AI、そうでなければ createWorld の humans と同じ形。
-- 位置・スタミナ・悪名・鬼かどうかは、そのまま引き継ぐ
local function setHuman(world, id, human)
	local a = List.find(world.actors, function(o)
		return o.id == id
	end)
	a.isPlayer = human ~= nil
	a.perks = List.merge(NO_PERKS, human and human.perks or {})
	a.loadout = loadoutOf(a.isPlayer, human and human.common, ONI_FOULS[3 + math.floor(world.dice() * (#ONI_FOULS - 2))])
	a.brain = if human then nil else createBrain(CHARACTERS[id])
	a.grudge = nil
end

-- inputs: 人が動かすキャラの入力 { [id] = 入力 }
local function step(world, inputs, dt)
	dt = dt or STEP
	inputs = setmetatable(inputs or {}, STILL)
	world.events = {}
	if world.phase == "over" then
		return
	end
	world.clock += dt
	if world.phase == "countdown" then
		world.countdown -= dt
		if world.countdown <= 0 then
			world.phase = "play"
			table.insert(world.events, { type = "start" })
		end
	else
		world.timeLeft = math.max(0, world.timeLeft - dt)
	end
	world.noTagBack = math.max(0, world.noTagBack - dt)
	stepStage(world)
	stepReferee(world, dt)
	for _, a in world.actors do
		tickTimers(a, dt)
		if a.role == "oni" and world.phase == "play" then
			a.spell += dt
		end
		if a.role == "out" then
			stepSideline(world, a, inputs[a.id], dt)
			if a.isPlayer and world.fallen and inputs[a.id].skip then
				finish(world)
			end
			if world.phase == "over" then
				return
			end
			continue
		end
		act(world, a, if a.brain then aiInput(world, a, dt) else inputs[a.id], dt)
		if world.phase == "over" then
			return
		end
	end
	if world.phase ~= "play" then
		return
	end
	stepThings(world, dt)
	stepLobs(world, dt)
	stepSeize(world, inputs, dt)
	stepGrab(world, inputs, dt)
	if world.phase == "play" and not world.grab then
		tag(world)
	end
	if world.phase == "play" then
		stepTricks(world, dt)
	end
	if world.phase == "play" then
		stepTrinkets(world, dt)
	end
	if world.phase == "play" and world.timeLeft <= 0 then
		finish(world, if world.mode == "oni" then "timeup" else "escaped")
	end
end

function tickTimers(a, dt)
	stepInfamy(a, dt)
	for _, k in { "guard", "again", "blind", "wobble", "lureGuard", "heckled" } do
		a[k] = math.max(0, a[k] - dt)
	end
	for k in a.cooldown do
		a.cooldown[k] = math.max(0, a.cooldown[k] - dt)
	end
	if a.gesture then
		a.gesture.left -= dt
		if a.gesture.left <= 0 then
			a.gesture = nil
		end
	end
	if a.lured then
		a.lured.left -= dt
		if a.lured.left <= 0 then
			a.lured = nil
		end
	end
	if (a.lock and a.lock.kind) == "fall" and a.zone == "mat" then
		a.lock.left -= dt -- マットの上では、倍の速さで起き上がる
	end
	if (a.lock and a.lock.kind) == "fall" then
		a.lock.left -= dt * (a.perks.rise - 1)
	end
	if a.lock then
		a.lock.left -= dt
		if a.lock.left <= 0 then
			a.lock = nil
			a.guard = TUNE.wakeGuard
		end
	end
end

function act(world, a, input, dt)
	local waiting = a.role == "oni" and world.phase == "countdown"
	local dir = norm(input.x, input.y)
	if a.wobble > 0 then
		-- くさい雲：思った向きに進めない
		local t = math.sin(world.clock * 5.3) * 1.1
		dir = { x = dir.x * math.cos(t) - dir.y * math.sin(t), y = dir.x * math.sin(t) + dir.y * math.cos(t) }
	end
	a.moving = false
	a.dashing = false
	if not a.lock and not waiting then
		if not a.motion and (dir.x ~= 0 or dir.y ~= 0) then
			a.face = dir
		end
		if input.foul then
			useFoul(world, a, input.foul)
		end
		if not a.lock and not a.motion and not a.seizing then
			-- ダッシュで低い障害物に突っ込むと、自動で跳び越える
			local vault = (input.dash or input.vault)
				and not a.air
				and not a.exhausted
				and (dir.x ~= 0 or dir.y ~= 0)
				and ledgeAhead(world.stage, a, dir)
			if input.jump or vault then
				jump(world, a)
			end
		end
		if world.phase == "over" then
			return
		end
	end
	if a.lock or waiting then
		dir = { x = 0, y = 0 }
	end
	if dir.x ~= 0 or dir.y ~= 0 or a.lock or a.motion or a.air or a.seizing then
		a.emote = 0
	elseif input.emote then
		a.emote = EMOTE_TIME
		table.insert(world.events, { type = "emote", id = a.id })
	else
		a.emote = math.max(0, a.emote - dt)
	end
	local speed = 0
	if a.motion then
		speed = a.motion.speed
		if a.motion.kind == "burrow" then
			-- 地中だけは自由に動ける。入力がなければその場にとどまる
			if dir.x ~= 0 or dir.y ~= 0 then
				a.face = dir
				a.motion.dir = a.face
			else
				speed = 0
			end
		end
		dir = a.motion.dir
	elseif dir.x ~= 0 or dir.y ~= 0 then
		a.moving = true
		speed = (if a.role == "oni" then TUNE.oniSpeed else if world.mode == "oni" then TUNE.huntedSpeed else TUNE.runnerSpeed)
			* math.min(1, List.hypot(input.x, input.y))
		if a.wobble > 0 then
			speed *= 0.8
		end
		speed *= footing(a)
		if a.seizing then
			speed *= FOULS.seize.drag
		elseif input.dash and not a.exhausted then
			a.dashing = true
			speed *= TUNE.dashMul
		end
	end
	if a.dashing then
		a.stamina = math.max(0, a.stamina - SPEC.dashCost * a.perks.dash * dt)
		if a.stamina == 0 then
			a.exhausted = true
		end
	elseif not a.motion and not a.seizing then
		-- 掴んでいる間は息が整わない
		a.stamina = math.min(
			SPEC.staminaMax,
			a.stamina + (if a.moving then TUNE.staminaRegenMove else TUNE.staminaRegenIdle) * a.perks.regen * dt
		)
		if a.stamina >= TUNE.exhaustedUntil then
			a.exhausted = false
		end
	end
	-- 水たまりとワックスの床では急に止まれず、曲がれない
	local grip = if (a.zone == "puddle" or a.zone == "wax") and not a.motion and not a.lock then 1 - math.exp(-3 * dt) else 1
	a.vel = { x = a.vel.x + (dir.x * speed - a.vel.x) * grip, y = a.vel.y + (dir.y * speed - a.vel.y) * grip }
	local flow = driftOf(world, a)
	a.x += (a.vel.x + flow.x) * dt
	a.y += (a.vel.y + flow.y) * dt
	local push = collide(world, a)
	stepMotion(world, a, push, dt)
	stepTerrain(world, a, dir, push, dt)
end

-- タッチは正規行為なので悪名は付かない。
function tag(world)
	local oni = getOni(world)
	if oni.lock or oni.seizing or (oni.motion and oni.motion.kind) == "burrow" then
		return -- 掴んでいる間は手がふさがっていて、だれも捕まえられない
	end
	local hit = List.sort(
		List.filter(
			List.map(taggable(world), function(a)
				return { a = a, d = dist(a, oni) }
			end),
			function(p)
				local a = p.a
				local d = p.d
				return d <= TUNE.tagRange and level(a, oni)
			end
		),
		function(p, q)
			return p.d - q.d
		end
	)[1]
	if hit then
		world.capture(oni, hit.a)
	end
end

-- 捕獲の確定
function capture(world, oni, a)
	creditTrickCatch(world, oni, a)
	if a.caughtAt == nil then
		a.caughtAt = SPEC.roundTime - world.timeLeft
	end
	table.insert(world.events, { type = "tag", id = a.id, by = oni.id, x = a.x, y = a.y, z = a.z })
	oni.catches += 1
	if a.id == world.playerId and world.mode ~= "live" then
		-- 成績はここで決まる。鬼は交代せず、残り時間は4体で続く
		world.fallen = summary(world, "caught")
		sendOut(world, a)
		table.insert(world.events, { type = "fallen", id = a.id })
		return
	end
	if world.mode == "oni" then
		sendOut(world, a)
		if not List.some(world.actors, function(o)
			return o.role == "runner"
		end) then
			finish(world, "sweep")
		end
		return
	end
	-- 鬼の交代
	oni.role = "runner"
	a.role = "oni"
	a.lured = nil
	if (a.lock and a.lock.kind) ~= "penalty" or a.lock.left < TUNE.newOniFreeze then
		disable(world, a, "count", TUNE.newOniFreeze)
	end
	world.lastOniId = oni.id
	world.noTagBack = TUNE.noTagBack + a.lock.left
end

-- ラウンドの成績
function summary(world, outcome)
	local player = getPlayer(world)
	local runners = List.filter(world.actors, function(a)
		return a.id ~= world.firstOniId
	end)
	return List.merge({
		mode = world.mode,
		outcome = outcome,
		rank = if outcome == "caught"
			then 1 + #List.filter(runners, function(a)
				return a ~= player and a.caughtAt == nil
			end)
			else 1,
		runners = #runners,
		caught = #List.filter(runners, function(a)
			return a.caughtAt ~= nil
		end),
		survived = SPEC.roundTime - world.timeLeft,
		timeLeft = world.timeLeft,
	}, player.stats)
end

-- "live" の成績。1人ずつ付ける。逃げ切り＝一度も捕まらず、終わりの時点で鬼でもない
local function report(world, a)
	local others = List.filter(world.actors, function(o)
		return o ~= a
	end)
	local survived = SPEC.roundTime - world.timeLeft - a.spell
	return List.merge(a.stats, {
		mode = world.mode,
		outcome = if a.role == "oni" and a.caughtAt == nil then "timeup" elseif a.caughtAt then "caught" else "escaped",
		-- 自分より長く、鬼にならずにいた数 + 1
		rank = 1 + #List.filter(others, function(o)
			return o.spell < a.spell
		end),
		runners = #others,
		caught = a.catches,
		survived = survived,
		timeLeft = 0,
	})
end

-- 次のラウンドへのうらみ { [id] = 相手のid }
local function grudgesOf(world)
	local out = {}
	for _, a in world.actors do
		out[a.id] = a.nextGrudge
	end
	return out
end

-- 場外に出たあとのことは、成績に響かない（次のラウンドへのうらみだけは、最後まで見る）
function finish(world, outcome)
	world.phase = "over"
	if world.mode == "live" then
		world.result = { outcome = outcome, grudges = grudgesOf(world), reports = {} }
		for _, a in world.actors do
			world.result.reports[a.id] = report(world, a)
		end
		table.insert(world.events, { type = "over" })
		return
	end
	world.result = List.merge(world.fallen or summary(world, outcome), { grudges = grudgesOf(world) })
	table.insert(world.events, { type = "over", outcome = world.result.outcome })
end

return {
	STEP = STEP,
	createWorld = createWorld,
	setHuman = setHuman,
	step = step,
	act = act,
	tickTimers = tickTimers,
}
