-- Studio の外で動かす試験（lune run tests/run）。
-- 体の動きは「決めた速さで進み、壁では止まる」だけの簡単な代用品で、Roblox の物理ではない。
local process = require("@lune/process")

local Brain = require("../src/shared/Brain")
local Config = require("../src/shared/Config")
local Geometry = require("../src/shared/Geometry")
local Match = require("../src/shared/Match")
local MoveGuard = require("../src/shared/MoveGuard")
local Owl = require("../src/shared/Owl")
local Stage = require("../src/shared/Stage")

local passed, failed = 0, 0
local function test(name, run)
	local ok, err = pcall(run)
	if ok then
		passed += 1
		print("ok   " .. name)
	else
		failed += 1
		print("FAIL " .. name .. "\n     " .. tostring(err))
	end
end
local function equal(got, want, what)
	if got ~= want then
		error(`{what or "値"}: {got}（期待 {want}）`, 2)
	end
end

-- 種を決めた乱数
local function seeded(seed)
	local s = seed
	return function()
		s = (s * 16807) % 2147483647
		return s / 2147483647
	end
end

local function farApart()
	local bodies = {}
	for id = 1, 6 do
		bodies[id] = { x = id * 15 - 50, y = 1.6, z = 36, moving = false }
	end
	return bodies
end

local function playing(seed)
	local match = Match.new(Stage, seeded(seed or 7))
	match:step(Config.Round.countdown + 0.01, farApart())
	equal(match.phase, "playing", "段階")
	return match
end

local function find(events, kind)
	for _, event in events do
		if event.type == kind then
			return event
		end
	end
	return nil
end

local function countOni(match)
	local n = 0
	for _, slot in match.slots do
		n += if slot.role == "oni" then 1 else 0
	end
	return n
end

local nav = Geometry.newNav(Stage)

test("校庭：高さは、跳び乗れる物か乗れない物のどちらか", function()
	for _, s in Stage.solids do
		assert(s.h <= Stage.JUMPABLE or s.h >= Stage.CLIMB_PROOF, s.look)
		assert(not s.blocksView or math.min(s.w, s.d) + 2 * 1.2 > Config.Tag.range, s.look .. " ごしに触れてしまう")
	end
end)

test("校庭：開始位置と巡回の道がふさがっていない", function()
	equal(#Stage.spawns, Config.SLOTS, "開始位置の数")
	for i, p in Stage.spawns do
		assert(Geometry.isFree(Stage, p), "開始位置 " .. i)
	end
	for i, p in Stage.patrol do
		assert(Geometry.isFree(Stage, p), "巡回 " .. i)
		assert(Geometry.walkClear(Stage, p, Stage.patrol[i % #Stage.patrol + 1]), "巡回 " .. i .. " の次の道")
	end
end)

test("校庭：空いている所は、すべてつながっている", function()
	local goal = Stage.spawns[1]
	for _, cell in nav.cells do
		local at, steps = cell, 0
		while Geometry.dist(at, goal) > 0.1 do
			local next = Geometry.steerPoint(nav, at, goal)
			steps += 1
			assert(steps < 60 and Geometry.dist(at, next) > 1e-6, `({cell.x}, {cell.z}) から着けない`)
			at = next
		end
	end
end)

test("ラウンド：開始前3秒 → 90秒 → 結果8秒 → 次のラウンド", function()
	local match, bodies = Match.new(Stage, seeded(3)), farApart()
	local dt, clock, seen = 1 / 60, 0, {}
	while clock < 3 + 90 + 8 + 3.5 do
		for _, event in match:step(dt, bodies) do
			table.insert(seen, { event.type, clock })
		end
		clock += dt
	end
	local want = { { "roundStart", 0 }, { "go", 3 }, { "roundEnd", 93 }, { "roundStart", 101 }, { "go", 104 } }
	equal(#seen, #want, "出来事の数")
	for i, w in want do
		equal(seen[i][1], w[1], i .. "番目")
		assert(math.abs(seen[i][2] - w[2]) < 0.1, `{w[1]} の時刻 {seen[i][2]}`)
	end
	equal(match.round, 2, "ラウンド")
end)

test("鬼：いつも1人で、続けて最初の鬼にはならない", function()
	local match = Match.new(Stage, seeded(5))
	local last
	for _ = 1, 200 do
		equal(countOni(match), 1, "鬼の数")
		local starter = match:oni().id
		assert(starter ~= last, "同じ席が続けて鬼")
		last = starter
		match:startRound()
	end
end)

test("開始位置：6人が別々の場所に立つ", function()
	local match = Match.new(Stage, seeded(11))
	local used = {}
	local event = find(match:step(0, {}), "roundStart")
	for id = 1, 6 do
		local p = event.spawns[id]
		assert(p and not used[p], "席 " .. id)
		used[p] = true
	end
end)

test("捕獲：触れたら交代し、捕まった側が次の鬼になる", function()
	local match, bodies = playing(), farApart()
	local oni = match:oni()
	local prey = match.slots[oni.id % 6 + 1]
	bodies[prey.id] = { x = bodies[oni.id].x + Config.Tag.range + 0.1, y = 1.6, z = 36, moving = false }
	equal(find(match:step(0.1, bodies), "tag"), nil, "届かない距離")
	bodies[prey.id].x -= 0.2
	local tag = find(match:step(0.1, bodies), "tag")
	assert(tag, "触れたのに捕まらない")
	equal(tag.by, oni.id)
	equal(tag.id, prey.id)
	equal(prey.role, "oni")
	equal(oni.role, "runner")
	equal(countOni(match), 1, "鬼の数")
	equal(match:speedOf(prey), 0, "交代直後の速さ")
	-- 触れたままでも、3秒はやり返せない
	local clock = 0
	while not find(match:step(0.05, bodies), "tag") do
		clock += 0.05
		assert(clock < 5, "ずっとやり返せない")
	end
	assert(clock > Config.Tag.noTagBack - 0.15, `やり返しが早い {clock}`)
end)

test("捕獲：高い所の相手と、開始前・結果のあいだは成立しない", function()
	local match, bodies = playing(), farApart()
	local oni = match:oni()
	local prey = match.slots[oni.id % 6 + 1]
	bodies[prey.id] = { x = bodies[oni.id].x, y = 1.6 + Config.Tag.height + 0.1, z = 36, moving = false }
	equal(find(match:step(0.1, bodies), "tag"), nil, "高い所")
	bodies[prey.id].y = 1.6
	match.phase, match.left = "result", 5
	equal(find(match:step(0.1, bodies), "tag"), nil, "結果のあいだ")
	match.phase, match.left = "countdown", 5
	equal(find(match:step(0.1, bodies), "tag"), nil, "開始前")
end)

test("スタミナ：5秒で切れ、15まで戻ると、また走れる", function()
	local match, bodies = playing(), farApart()
	local slot = match.slots[match:oni().id % 6 + 1]
	match:join(1, "人")
	slot.wantsRun = true
	bodies[slot.id].moving = true
	match:step(0.1, bodies)
	equal(match:speedOf(slot), Config.Move.run, "走る速さ")
	for _ = 1, 50 do
		match:step(0.1, bodies)
	end
	equal(match:speedOf(slot), Config.Move.walk, "切れたあと")
	for _ = 1, 18 do
		match:step(0.1, bodies)
	end
	equal(match:speedOf(slot), Config.Move.run, "戻ったあと")
end)

-- 人が鬼の試合。user 1 が鬼の席にいる
local function humanOni()
	local match, bodies = playing(), farApart()
	local oni = match:oni()
	oni.userId, oni.name = 1, "人"
	match:step(0, bodies)
	return match, bodies, oni
end

test("代行：鬼の人が10秒動かないと AI が代わり、操作すると戻る", function()
	local match, bodies, oni = humanOni()
	match:step(9.9, bodies)
	equal(oni.autopilot, false, "9.9秒")
	equal(find(match:step(0.2, bodies), "autopilot").id, oni.id, "10.1秒")
	equal(oni.autopilot, true)
	bodies[oni.id].moving = true
	match:step(1, bodies)
	equal(oni.autopilot, true, "AI が動かしても、代行は続く")
	match:setWantsRun(1, true)
	equal(oni.autopilot, false, "走るボタンで戻る")
	equal(oni.wantsRun, true, "そのまま走れる")
	assert(find(match:step(0.1, bodies), "autopilot"), "知らせがない")
end)

test("代行：動いている鬼と、止まっている逃げる側と、AI には働かない", function()
	local match, bodies, oni = humanOni()
	local still = match.slots[oni.id % 6 + 1]
	still.userId = 2
	bodies[oni.id].moving = true
	for _ = 1, 30 do
		equal(find(match:step(1, bodies), "autopilot"), nil)
	end
	oni.userId = nil
	bodies[oni.id].moving = false
	for _ = 1, 30 do
		equal(find(match:step(1, bodies), "autopilot"), nil)
	end
end)

test("代行：だれかを捕まえるか、ラウンドが終わると、体を返す", function()
	local match, bodies, oni = humanOni()
	match:step(10.1, bodies)
	equal(oni.autopilot, true)
	bodies[oni.id % 6 + 1] = table.clone(bodies[oni.id])
	assert(find(match:step(0.1, bodies), "tag"), "捕まえていない")
	equal(oni.autopilot, false, "捕まえたあと")

	match, bodies, oni = humanOni()
	match:step(10.1, bodies)
	match:step(90, bodies)
	equal(match.phase, "result")
	equal(oni.autopilot, false, "ラウンドのあと")
end)

test("参加：人は逃げているAIの席に入り、抜けるとAIに戻る", function()
	local match = playing()
	match:step(0, {})
	for user = 1, 5 do
		assert(match:join(user, "人" .. user))
	end
	equal(match:oni().userId, nil, "5人までは、鬼の席に入らない")
	assert(match:join(6, "人6"))
	equal(match:oni().userId, 6, "6人目")
	assert(match:oni().frozen > 0, "来てすぐ動けてしまう")
	equal(#match:step(0, {}), 6, "席の入れ替わり")

	local role = match:oni().role
	local seat = match:oni().id
	match:leave(6)
	equal(match.slots[seat].userId, nil)
	equal(match.slots[seat].role, role, "役は引き継ぐ")
	equal(find(match:step(0, {}), "seat").id, seat)
end)

test("参加：満員なら待ち、空いた順に入る", function()
	local match = playing()
	for user = 1, 6 do
		match:join(user, "人" .. user)
	end
	equal(match:join(7, "人7"), false)
	equal(match:join(8, "人8"), false)
	match:leave(7)
	match:leave(3)
	equal(#match.waiting, 0, "待ち")
	local found = false
	for _, slot in match.slots do
		found = found or slot.userId == 8
	end
	assert(found, "8人目が入っていない")
end)

test("ホー先生：前は見え、後ろ・遠く・建物の裏は見えない", function()
	local owl = Owl.new(Stage)
	owl.x, owl.z, owl.view = -38, -10, -math.pi / 2 -- 倉庫の南で、北を向く
	assert(owl:canSee({ x = -38, z = -15 }), "目の前")
	assert(not owl:canSee({ x = -38, z = 0 }), "後ろ")
	assert(not owl:canSee({ x = -38, z = -34 }), "倉庫の裏")
	owl.x, owl.z, owl.view = -58, 38, 0
	assert(not owl:canSee({ x = 0, z = 38 }), "遠く")
end)

test("ホー先生：巡回して元の場所へ戻り、視界の表示と判定が一致する", function()
	local owl, random = Owl.new(Stage), seeded(21)
	local laps, last = 0, owl.waypoint
	for _ = 1, 60 * 120 do
		owl:step(1 / 60)
		assert(Geometry.isFree(Stage, owl, 1.5), "物にめりこんだ")
		if owl.waypoint ~= last then
			laps += if owl.waypoint == 1 then 1 else 0
			last = owl.waypoint
		end
		local p = { x = (random() - 0.5) * 118, z = (random() - 0.5) * 78 }
		local angle = math.atan2(p.z - owl.z, p.x - owl.x)
		local d = Geometry.dist(owl, p)
		if d > 1 then
			local shown = math.abs(Geometry.angleDiff(angle, owl.view)) <= Config.Owl.viewHalfAngle
				and d <= Geometry.sightDistance(Stage, owl, angle, Config.Owl.viewRange)
			equal(shown, owl:canSee(p), `表示と判定 ({p.x}, {p.z})`)
		end
	end
	assert(laps >= 2, "巡回していない")
end)

test("移動の確認：走るのは通し、瞬間移動と空中浮遊は戻す", function()
	local dt = 1 / 60
	local function run(speed, from)
		local g, p = MoveGuard.reset(from), { x = from.x, y = from.y, z = from.z }
		for _ = 1, 60 * 3 do
			p.x += speed * dt
			if not MoveGuard.step(g, p, Config.Move.run, Stage, dt) then
				return false
			end
		end
		return true
	end
	assert(run(Config.Move.run, { x = -50, y = 1.6, z = 36 }), "ふつうに走った")
	assert(not run(Config.Move.run * 2, { x = -59, y = 1.6, z = 36 }), "2倍の速さ")
	assert(not run(0, { x = 0, y = 30, z = 36 }), "空中")
end)

-- AIだけで回す模擬運転
local function simulate(seed, seconds)
	local random = seeded(seed)
	local match, owl = Match.new(Stage, random), Owl.new(Stage)
	local bodies, minds = {}, {}
	local stats = { rounds = 0, tags = 0, seen = 0, frames = 0, worstStuck = 0, perRound = {} }
	local dt, clock = 1 / 30, 0
	while clock < seconds do
		for _, event in match:step(dt, bodies) do
			if event.type == "roundStart" then
				for id, p in event.spawns do
					bodies[id] = { x = p.x, y = 1.6, z = p.z, moving = false }
					minds[id] = { memory = {}, wait = random() * Config.Brain.think, still = 0 }
				end
				stats.now = 0
			elseif event.type == "tag" then
				stats.tags += 1
				stats.now += 1
			elseif event.type == "roundEnd" then
				stats.rounds += 1
				table.insert(stats.perRound, stats.now)
			end
		end
		owl:step(dt)
		for id, mind in minds do
			local me = bodies[id]
			mind.wait -= dt
			if mind.wait <= 0 then
				mind.wait += Config.Brain.think
				mind.goal, match.slots[id].wantsRun = Brain.think(match, nav, id, bodies, mind.memory)
			end
			local speed, moved = match:speedOf(match.slots[id]), false
			if mind.goal and speed > 0 then
				local d = Geometry.dist(me, mind.goal)
				if d > 0.5 then
					local step = math.min(d, speed * dt)
					local dx, dz = (mind.goal.x - me.x) / d * step, (mind.goal.z - me.z) / d * step
					-- 芯の半幅1.2で壁に当て、当たらない向きにだけ滑る
					if Geometry.isFree(Stage, { x = me.x + dx, z = me.z }, 1.2) then
						me.x += dx
						moved = moved or math.abs(dx) > 1e-3
					end
					if Geometry.isFree(Stage, { x = me.x, z = me.z + dz }, 1.2) then
						me.z += dz
						moved = moved or math.abs(dz) > 1e-3
					end
					mind.still = if moved then 0 else mind.still + dt
					stats.worstStuck = math.max(stats.worstStuck, mind.still)
				end
			end
			me.moving = moved
			stats.frames += 1
			stats.seen += if owl:canSee(me) then 1 else 0
		end
		clock += dt
	end
	return stats
end

test("模擬運転：AIだけで10ラウンド回り、捕獲が起き、立ち往生しない", function()
	local stats = simulate(99, 10 * 101 + 1)
	local low, high = math.huge, 0
	for _, n in stats.perRound do
		low, high = math.min(low, n), math.max(high, n)
	end
	print(
		string.format(
			"     %dラウンド、交代 平均%.1f回（最少%d、最多%d）、視界に入っている割合 %.0f%%、最長の立ち往生 %.1f秒",
			stats.rounds,
			stats.tags / stats.rounds,
			low,
			high,
			stats.seen / stats.frames * 100,
			stats.worstStuck
		)
	)
	equal(stats.rounds, 10, "ラウンド")
	assert(low >= 1, "だれも捕まらないラウンドがある")
	assert(stats.worstStuck < 1, "立ち往生")
end)

print(`\n成功 {passed}、失敗 {failed}`)
process.exit(if failed > 0 then 1 else 0)
