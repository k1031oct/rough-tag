-- サーバーの進行（Session）と、端末の写し（Mirror）を、遅れて届く通信ごしにつないだ試験。
--   lune run tests/session [net|menu|crowd]   部分ごとに分けて、同時に走らせられる
local part = require("@lune/process").args[1]
local function want(name)
	return part == nil or part == name
end
local Engine = require("./lib/engine")
local e = Engine.new()
local Session = e.load("shared/Game/Session")
local Mirror = e.load("shared/Net/Mirror")
local Codec = e.load("shared/Net/Codec")
local Stages = e.load("shared/Logic/Stages")
local List = e.load("shared/Logic/List")
local createRng = e.load("shared/Logic/Rng").createRng

local STEP = 1 / 60
local function ok(text)
	print("ok   " .. text)
end
local random = createRng(77)
local noise = createRng(5)

-- 通信の代用：片道 60〜100ミリ秒、状態と入力は 5% が失われる
local now = 0
local wire = {}
local function post(loss, fn)
	if loss and noise() < 0.05 then
		return
	end
	table.insert(wire, { at = now + 0.06 + noise() * 0.04, fn = fn })
end
local function deliver()
	local later = {}
	local due = {}
	for _, m in wire do
		table.insert(if m.at <= now then due else later, m)
	end
	wire = later
	for _, m in due do
		m.fn()
	end
end

local s = Session.new(random, function()
	return 1798600000
end)
local clients = {}
local biggest, sent, bytes = 0, 0, 0

local function newClient(who)
	local c = { who = who, mirror = Mirror.new(), log = {}, seen = {}, jumps = 0, off = 0, worst = 0, n = 0 }
	clients[who] = c
	return c
end
local function hear(c, kind, data)
	c.log[kind] = data
	if kind == "round" then
		if not c.mirror.info or c.mirror.info.id ~= data.id then
			c.mirror:start({
				id = data.id,
				stage = Stages.STAGES[data.stage],
				me = data.me,
				perks = data.perks,
				loadout = data.loadout,
			})
		elseif c.mirror.info.me ~= data.me then
			c.mirror:reseat(data.me, data.perks, data.loadout)
		end
	elseif kind == "over" then
		c.mirror.result = { outcomes = data.outcomes }
	end
end
local function flush()
	for _, m in s.out do
		for who, c in clients do
			if m.to == nil or m.to == who then
				post(false, function()
					hear(c, m.kind, m.data)
				end)
			end
		end
	end
	s.out = {}
end

-- 1/60秒。play(c) は、その端末の入力を返す
local cpu = 0
local function tick(play)
	now += STEP
	deliver()
	local t = os.clock()
	local events = s:step()
	cpu += os.clock() - t
	flush()
	local round, at = s.roundId, s.tick
	if events then
		for _, c in clients do
			post(false, function()
				if c.mirror.info and c.mirror.info.id == round then
					c.mirror:hear(at, events)
				end
			end)
		end
	end
	if s.phase == "round" and s.tick % 2 == 0 and s.tick ~= s.lastSent then
		s.lastSent = s.tick
		local b = Codec.encode(s.world, s.roundId, s.tick)
		biggest = math.max(biggest, buffer.len(b))
		sent += 1
		bytes += buffer.len(b)
		for who, c in clients do
			local person = s.people[who]
			local ack = person and person.ack or 0
			post(true, function()
				c.mirror:push(b, ack, now)
			end)
		end
	end
	for who, c in clients do
		c.early = c.mirror:step(play and play(c) or { x = 0, y = 0 })
		local box = s.tick % 2 == 0 and c.mirror:outbox()
		if box then
			post(true, function()
				s:input(who, Codec.unpackInputs(box))
			end)
		end
		c.view = c.mirror:view(now, STEP)
		if c.view then
			for _, ev in c.view.events do
				c.seen[ev.type] = (c.seen[ev.type] or 0) + 1
			end
		end
	end
end
local function run(seconds, play, each)
	for _ = 1, math.floor(seconds * 60) do
		tick(play)
		if each then
			each()
		end
	end
end
local function oni()
	return List.find(s.world.actors, function(a)
		return a.role == "oni"
	end)
end
local function actor(id)
	return List.find(s.world.actors, function(a)
		return a.id == id
	end)
end

run(5)
ok("人がいなくても、AI 6体で進む")

local a = newClient(1)
s:join(1, "ひとり")
run(0.2)
assert(not s.people[1].seat, "あそぶ前に席に着いた")
s:ask(1, "play", true)
run(0.5)
assert(a.mirror.info and a.mirror.info.me and s.seats[a.mirror.info.me] == 1, "席に着いていない")
assert(a.view and #a.view.actors == 6, "状態が届いていない")
ok("途中参加：AI のいた席に入り、状態が届く")

-- でたらめに動き回り、先読みと正しい位置のずれを測る
local brain = createRng(9)
local hold = { x = 0, y = 0 }
local SLOTS = { "slide", "special", "punch", "sand", "taunt", "seize" }
local function wild(_)
	if brain() < 0.03 then
		local r = brain() * math.pi * 2
		hold = { x = math.cos(r), y = math.sin(r), dash = brain() < 0.4 }
	end
	return {
		x = hold.x,
		y = hold.y,
		dash = hold.dash,
		jump = brain() < 0.02,
		press = brain() < 0.05,
		foul = if brain() < 0.02 then SLOTS[1 + math.floor(brain() * #SLOTS)] else nil,
	}
end
if want("net") then
	-- 端末の先読みは、同じ番号の入力をサーバーが使い終えたときの位置と比べる
	local truth, guess = {}, {}
	local frames, far, sum, glide = 0, 0, 0, 0
	local last
	run(170, wild, function()
		local person = s.people[1]
		if s.phase ~= "round" or not person.seat then
			last = nil
			return
		end
		local real = actor(person.seat)
		truth[person.ack] = { real.x, real.y, real.lock ~= nil }
		local me = a.mirror.me
		if me then
			guess[a.mirror.seq] = { me.x, me.y }
		end
		local g = guess[person.ack]
		if g then
			local d = math.sqrt((g[1] - real.x) ^ 2 + (g[2] - real.y) ^ 2)
			frames += 1
			sum += d
			far += if d > 12 then 1 else 0
		end
		local mine = a.view and List.find(a.view.actors, function(o)
			return o.isPlayer
		end)
		if mine and last then
			glide = math.max(glide, math.sqrt((mine.x - last[1]) ^ 2 + (mine.y - last[2]) ^ 2))
		end
		last = mine and { mine.x, mine.y }
	end)
	print(
		string.format(
			"     先読みのずれ 平均 %.1fpx、12px を超えた割合 %.1f%%、1コマの最大の動き %.0fpx",
			sum / frames,
			far / frames * 100,
			glide
		)
	)
	assert(sum / frames < 6 and far / frames < 0.12, "先読みのずれが大きい")
	print(string.format("     状態の大きさ 平均 %.0f・最大 %d バイト", bytes / sent, biggest))
	assert(biggest <= 1000, "一度に送れる大きさ（1000バイト）を超えた")
	print(string.format("     サーバーの計算 1ステップ %.2f ミリ秒", cpu / (now * 60) * 1000))
	for _, k in { "start", "foul", "tag", "hit" } do
		assert((a.seen[k] or 0) > 0, k .. " の知らせが届いていない")
	end
	ok("通信の遅れと抜けがあっても、自分の動きはすぐに見え、サーバーの位置と合う")

	assert(a.log.rest and a.log.over, "ラウンドの結果が届いていない")
	run(250, wild)
	local f = a.log.final and a.log.final.final
	assert(f and f.eval.stars >= 1 and f.paid.total > 0 and f.points >= f.paid.total, "3ラウンドの成績")
	assert(a.log.profile.points == s.people[1].save.points)
	ok(
		`3ラウンドで1プレイ：星 {f.eval.stars}、スコア {f.eval.score}、{f.paid.total} ポイント、シール +{f.xp}`
	)
end

if want("menu") then
	-- ショップ
	s.people[1].save.points = 1000
	s:ask(1, "buy", "skill", "breath")
	s:ask(1, "buy", "skill", "breath")
	s:ask(1, "buy", "skin", "pyoko/ushi")
	s:ask(1, "buy", "nothing", "breath")
	s:ask(1, "look", "pyoko", "melon", "none") -- 持っていない
	s:ask(1, "common", "punch")
	s:ask(1, "equip", "taunt", "butt")
	s:ask(1, {}, 1)
	local save = s.people[1].save
	assert(save.points == 450 and save.equip.skills[1] == "breath" and save.looks.pyoko.skin == "ushi", "買い物")
	assert(save.common == "rocket" and save.equip.taunt == "tongue", "持っていない物・おかしな値が通った")
	ok("買い物と着せ替えは、サーバーが残高と持ち物を確かめる")

	-- 動かない鬼
	s:ask(1, "char", "hariki")
	while s.phase == "round" do
		tick()
	end
	run(13)
	assert(
		s.people[1].seat == "hariki" and actor("hariki").perks.regen == 1.5,
		"選んだキャラとスキルで始まらない"
	)
	ok("次のラウンドから、選んだキャラと、付けたスキルになる")
	local waited = 0
	while not s.people[1].auto do
		run(0.5)
		waited += 0.5
		assert(waited < 900, "代行が始まらない")
	end
	assert(oni().id == s.people[1].seat, "鬼でないのに代行")
	run(0.5, function()
		return { x = 1, y = 0 }
	end)
	assert(not s.people[1].auto, "操作しても戻らない")
	ok("動かない鬼は10秒で AI が代わり、操作すると戻る")

	s:ask(1, "away", true)
	assert(actor(s.people[1].seat).brain, "メニューの間に AI が代わらない")
	s:ask(1, "away", false)
	assert(not actor(s.people[1].seat).brain)
	ok("メニューを開いている間は AI が代わる")
end

if want("crowd") then
	for i = 2, 7 do
		newClient(i)
		s:join(i, "人" .. i)
		s:ask(i, "play", true)
	end
	run(1, wild)
	local seated = 0
	for _ in s.seats do
		seated += 1
	end
	assert(seated == 6 and not s.people[7].seat and clients[7].view, "満員の扱い")
	local seat = s.people[3].seat
	local spot = { actor(seat).x, actor(seat).y }
	s:leave(3)
	clients[3] = nil
	assert(s.people[7].seat == seat and actor(seat).x == spot[1], "待っていた人が入れない")
	run(60, wild)
	s:ask(4, "play", false)
	assert(not s.people[4].seat and #s.people[4].results == 0)
	run(60, wild)
	ok("やめるとその場で AI に替わる")
	ok("満員なら待ち、空くとその場から引き継ぐ。6人で2分続けても止まらない")
	print(
		string.format(
			"     サーバーの計算 1ステップ %.2f ミリ秒、状態の最大 %d バイト",
			cpu / (now * 60) * 1000,
			biggest
		)
	)
end

-- おかしな入力
assert(
	Codec.unpackInputs("x") == nil
		and Codec.unpackInputs(buffer.create(5)) == nil
		and Codec.unpackInputs(buffer.create(5000)) == nil
)
ok("形のおかしい入力は捨てる")
print("\nすべて成功")
