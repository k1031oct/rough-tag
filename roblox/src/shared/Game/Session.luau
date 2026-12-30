-- サーバーで動く、試合の進行。だれが入っているか、ラウンドの循環、成績とポイント。
-- Roblox の機能には触れないので、Lune の試験でもそのまま動く（つなぐのは server/Main）。
--   ・ラウンドは止まらずに繰り返す。3ラウンドで1プレイ、次のプレイでステージが変わる
--   ・席は6つ＝キャラ6体。人がいない席は AI が動かし、入る・抜けるは、ラウンドの途中でもその場で入れ替わる
--   ・入っただけでは席に着かない。「あそぶ」を押した人（playing）から、空いた席に着く
--   ・記録（ポイント、持ち物、シーズン）は save に持つ。読み書きは Vault と server/Main が受け持つ
local Characters = require("../Logic/Characters")
local Config = require("../Logic/Config")
local Cosmetics = require("../View/Cosmetics")
local Economy = require("../Meta/Economy")
local List = require("../Logic/List")
local Match = require("../Logic/Match")
local Profile = require("../Meta/Profile")
local Season = require("../Meta/Season")
local Shop = require("../Meta/Shop")
local Stages = require("../Logic/Stages")
local World = require("../Logic/World")

local IDS = Characters.CHARACTER_IDS
local ROUNDS = Config.SPEC.rounds
local STEP = World.STEP

local TIME = {
	over = 1.3, -- 決着のあと、次の画面に移るまで（元と同じ）
	rest = 12, -- ラウンドの合間。結果を見て、次の準備をする
	final = 16, -- 3ラウンドが終わったあとの、成績とポイント
	idle = 10, -- 人の鬼がこの時間なにもしなければ、AI が代わりに動かす
	present = 30, -- このくらい自分で動かしていないと、そのラウンドの成績は付かない
}
local BUFFER = 2 -- 入力をこれだけ溜めてから使い始める。届き方のむらを吸収する
local CROWDED = 7 -- これより溜まったら、2歩ぶんをまとめて使って追いつく
local NOTHING = { x = 0, y = 0 }

local Session = {}
Session.__index = Session
Session.TIME = TIME

-- random: 0以上1未満の乱数 / clock: いまの時刻（UNIX 秒）
function Session.new(random: () -> number, clock: () -> number)
	local self = setmetatable({
		random = random,
		clock = clock,
		people = {}, -- 人 → 記録（入った順は order）
		order = {},
		seats = {}, -- キャラ → 人
		looks = {}, -- キャラ → 着せ替え
		out = {}, -- 送る知らせ { to = 人 or nil（全員）, kind, data }
		roundId = 0,
		roundNo = 0, -- 1プレイの中の何ラウンド目か
		stageNo = math.floor(random() * #Stages.STAGE_IDS),
		grudges = {},
		lastOniId = nil,
		phase = "round", -- round / rest / final
		left = 0,
	}, Session)
	self:newSet()
	self:newRound()
	return self
end

function Session:send(to, kind: string, data)
	table.insert(self.out, { to = to, kind = kind, data = data })
end

-- ---- 人と記録

-- 記録のうち、持っていないスキンは普段の色に直した姿
local function ownLook(save, id: string)
	local look = Cosmetics.cleanLook(id, save.looks[id])
	return if Cosmetics.unlocked(id, Cosmetics.skinOf(id, look), save.owned) then look else List.merge(look, { skin = "normal" })
end

-- saved: 保存されていた記録（なければ nil） / kept: 抜けたあとも残るか
function Session:join(who, name: string, saved, kept: boolean?)
	if self.people[who] then
		return
	end
	local save = Profile.clean(saved)
	save.lastChar = save.lastChar or IDS[math.floor(self.random() * #IDS) + 1]
	self.people[who] = {
		who = who,
		name = name,
		save = save,
		results = {},
		queue = {},
		ack = 0,
		idle = 0,
		active = 0,
		away = false,
		playing = false,
	}
	table.insert(self.order, who)
	self:send(who, "kept", kept == true)
	self:send(who, "profile", save)
	self:announce(who)
end

function Session:leave(who)
	local person = self.people[who]
	if not person then
		return
	end
	self:stand(person)
	self.people[who] = nil
	table.remove(self.order, table.find(self.order, who))
	self:announce(nil)
end

-- 席を立つ。あとは AI が引き継ぎ、待っている人がいればその人が座る
function Session:stand(person)
	person.playing = false
	person.results = {}
	if person.seat then
		self.seats[person.seat] = nil
		World.setHuman(self.world, person.seat, nil)
		person.seat, person.auto = nil, nil
		self:seatWaiting()
	end
end

local function actorOf(world, id)
	return List.find(world.actors, function(a)
		return a.id == id
	end)
end

function Session:human(person)
	return { perks = Shop.perksOf(person.save), common = person.save.common }
end

-- 動かし手を決める。離れている（メニューを開いている）人や、動かない鬼は、AI が代わる
function Session:drive(person, auto: boolean)
	person.auto = auto
	World.setHuman(self.world, person.seat, if auto then nil else self:human(person))
end

-- 空いている（AI の）席へ、待っている人を入れる。選んでいたキャラを優先し、なるべく鬼でない席にする
function Session:seatWaiting()
	for _, who in self.order do
		local person = self.people[who]
		if person.seat or not person.playing then
			continue
		end
		local function free(id, runner)
			return not self.seats[id] and (not runner or actorOf(self.world, id).role == "runner")
		end
		local want = person.save.lastChar
		local seat = (free(want, true) and want)
			or List.find(IDS, function(id)
				return free(id, true)
			end)
			or (free(want) and want)
			or List.find(IDS, function(id)
				return free(id)
			end)
		if not seat then
			return -- 満員。空くまで待つ
		end
		person.seat = seat
		person.queue, person.idle, person.active = {}, 0, 0
		self.seats[seat] = who
		self.looks[seat] = ownLook(person.save, seat)
		-- 成績は、入ってからの分だけを数える
		local a = actorOf(self.world, seat)
		a.stats = { fouls = 0, unseenFouls = 0, penalties = 0, taunts = 0, tricks = 0 }
		a.catches, a.caughtAt = 0, nil
		a.spell = if self.world.phase == "play" then Config.SPEC.roundTime - self.world.timeLeft else a.spell
		self:drive(person, person.away)
	end
end

-- 席の様子。だれがどのキャラか、姿、選んでいるエモート
function Session:roster()
	local list = {}
	for _, id in IDS do
		local who = self.seats[id]
		local person = who and self.people[who]
		list[id] = {
			look = self.looks[id],
			name = person and person.name or nil,
			who = who,
			auto = person ~= nil and person.auto or nil,
			taunt = person and person.save.equip.taunt or "tongue",
			express = person and person.save.equip.express or "wave",
		}
	end
	return list
end

-- ラウンドの様子を伝える。to が nil なら全員へ
function Session:announce(to)
	for _, who in if to then { to } else self.order do
		local person = self.people[who]
		local a = person.seat and actorOf(self.world, person.seat)
		self:send(who, "round", {
			id = self.roundId,
			no = self.roundNo,
			of = ROUNDS,
			stage = self.stageId,
			phase = self.phase,
			left = self.left,
			roster = self:roster(),
			me = person.seat,
			playing = person.playing,
			auto = person.auto,
			perks = a and a.perks or nil,
			-- AI が代わっている間も、戻ったときに使える物を見せる
			loadout = { runner = Config.RUNNER_KIT, oni = { person.save.common }, out = {} },
			marks = List.map(person.results, function(r)
				return r.outcome == "escaped"
			end),
		})
	end
end

-- ---- ラウンド

function Session:newSet()
	self.stageNo = self.stageNo % #Stages.STAGE_IDS + 1
	self.stageId = Stages.STAGE_IDS[self.stageNo]
	self.roundNo = 0
	self.grudges = {}
	-- AIのキャラは、プレイのたびにスキンとアクセサリーを抽選する
	for _, id in IDS do
		self.looks[id] = Cosmetics.randomLook(id, self.random)
	end
	for _, person in self.people do
		person.results = {}
	end
end

function Session:newRound()
	self.roundId += 1
	self.roundNo += 1
	self.tick = 0
	self.phase = "round"
	self.left = 0
	-- キャラを替えたい人は、空いていればここで替わる。先に来た人から選べる
	local wish = {}
	for _, who in self.order do
		local person = self.people[who]
		if person.seat then
			table.insert(wish, person)
		end
	end
	self.seats = {}
	local rest = {}
	for _, person in wish do
		local id = person.save.lastChar
		if self.seats[id] then
			table.insert(rest, person)
		else
			person.seat = id
			self.seats[id] = person.who
		end
	end
	for _, person in rest do
		person.seat = if self.seats[person.seat]
			then List.find(IDS, function(id)
				return not self.seats[id]
			end)
			else person.seat
		self.seats[person.seat] = person.who
	end
	local humans = {}
	for id, who in self.seats do
		local person = self.people[who]
		person.queue, person.idle, person.active, person.auto = {}, 0, 0, person.away
		self.looks[id] = ownLook(person.save, id)
		humans[id] = if person.away then nil else self:human(person)
	end
	self.oniId = self.nextOniId or Match.drawOni(self.random, self.lastOniId)
	self.nextOniId = nil
	self.lastOniId = self.oniId
	self.world = World.createWorld({
		seed = math.floor(self.random() * 2 ^ 31),
		mode = "live",
		oniId = self.oniId,
		grudges = self.grudges,
		humans = humans,
		stage = Stages.STAGES[self.stageId],
	})
	self:announce(nil)
end

-- ラウンドが終わった。人ごとの成績を付け、3ラウンド目なら、ポイントとシーズンを進める
function Session:endRound()
	local result = self.world.result
	self.grudges = result.grudges
	self.nextOniId = Match.drawOni(self.random, self.lastOniId)
	local final = self.roundNo >= ROUNDS
	self.phase = if final then "final" else "rest"
	self.left = TIME[self.phase]
	for _, who in self.order do
		local person = self.people[who]
		local r = person.seat and person.active >= TIME.present and result.reports[person.seat] or nil
		if r then
			table.insert(person.results, r)
		end
		local foes = {}
		for id, to in self.grudges do
			if to == person.seat and id ~= person.seat then
				table.insert(foes, id)
			end
		end
		local news = { result = r, nextOniId = self.nextOniId, foes = foes, left = self.left, final = nil }
		if final and #person.results > 0 then
			news.final = self:settle(person)
		end
		self:send(who, self.phase, news)
		if news.final then
			person.results = {}
			self:send(who, "profile", person.save)
		end
	end
	if final then
		self:newSet() -- 次のプレイの場所を、合間の画面で見せる
	end
	self:announce(nil)
end

function Session:settle(person)
	local save = person.save
	local e = Match.evaluate("live", person.results)
	-- ポイントを足してから、シーズンを進める（報酬のポイントも同じ残高に入る）
	local paid = Economy.payout(e, Shop.gainsOf(save))
	local pass = Season.advance(List.merge(save, { points = save.points + paid.total }), e.stars, self.clock())
	List.assign(save, pass.change)
	local key = `live/{person.seat}`
	local better = e.score > (save.best[key] and save.best[key].points or 0)
	if better then
		save.best[key] = { points = e.score, stars = e.stars }
	end
	return {
		seat = person.seat,
		stage = self.stageId,
		rounds = #person.results,
		eval = e,
		paid = paid,
		best = better,
		xp = pass.xp,
		gained = pass.gained,
		points = save.points,
	}
end

-- ---- 入力

-- 端末からまとめて届いた入力。使い終わった物と、もう持っている物は捨てる
function Session:input(who, roundId: number, first: number, list)
	local person = self.people[who]
	if not person or not person.seat or roundId ~= self.roundId % 65536 then
		return
	end
	-- 新しいラウンドや席でも、番号は続きから数える
	local newest = person.queue[#person.queue]
	local after = if newest then newest.seq else person.ack
	for k, i in list do
		local seq = first + k - 1
		if seq > after then
			table.insert(person.queue, { seq = seq, input = i })
			after = seq
		end
	end
	while #person.queue > 60 do
		table.remove(person.queue, 1)
	end
end

-- このステップで使う入力。足りなければ、直前の向きのまま進める
local function take(person)
	local q = person.queue
	if person.starved and #q < BUFFER then
		return person.last or NOTHING
	end
	person.starved = false
	local n = if #q > CROWDED then 2 else 1
	local use
	for _ = 1, n do
		local e = table.remove(q, 1)
		if not e then
			break
		end
		person.ack = e.seq
		-- まとめるときも、押した瞬間の操作は落とさない
		use = if use
			then List.merge(e.input, {
				jump = use.jump or e.input.jump,
				press = use.press or e.input.press,
				emote = use.emote or e.input.emote,
				foul = e.input.foul or use.foul,
			})
			else e.input
	end
	if not use then
		person.starved = true
		return person.last or NOTHING
	end
	person.last = { x = use.x, y = use.y, dash = use.dash }
	return use
end

local function busy(i)
	return i.x ~= 0 or i.y ~= 0 or i.jump or i.press or i.foul or i.emote or i.dash
end

-- 1/60秒ぶん進める。戻り値は、この間に起きた知らせ（なければ nil）
function Session:step()
	if self.phase ~= "round" then
		self.left -= STEP
		if self.left <= 0 then
			self:newRound()
		end
		return nil
	end
	local world = self.world
	if world.phase == "over" then
		self.left += STEP
		if self.left >= TIME.over then
			self:endRound()
		end
		return nil
	end
	local inputs = {}
	for id, who in self.seats do
		local person = self.people[who]
		local input = take(person)
		local a = actorOf(world, id)
		if busy(input) then
			person.idle = 0
			if person.auto and not person.away then
				self:drive(person, false)
				self:announce(nil)
			end
		elseif a.role == "oni" and world.phase == "play" and not a.lock and not person.auto then
			person.idle += STEP
			if person.idle >= TIME.idle then
				self:drive(person, true)
				self:announce(nil)
			end
		end
		if not person.auto then
			person.active += STEP
			inputs[id] = input
		end
	end
	World.step(world, inputs, STEP)
	self.tick += 1
	if world.phase == "over" then
		self.left = 0
		local outcomes = {}
		for id, r in world.result.reports do
			outcomes[id] = r.outcome
		end
		self:send(nil, "over", { id = self.roundId, outcomes = outcomes })
	end
	return if #world.events > 0 then world.events else nil
end

-- ---- メニューからの頼みごと。端末から来る値はすべて疑う

local ASK = {}
-- 遊び始める・やめてタイトルへ戻る
function ASK.play(self, person, on)
	if (on == true) == person.playing then
		return
	end
	if on == true then
		person.playing, person.away = true, false
		self:seatWaiting()
	else
		self:stand(person)
	end
	self:announce(nil)
end
-- メニューを開いた・閉じた。開いている間は AI が代わる
function ASK.away(self, person, on)
	person.away = on == true
	if person.seat and self.phase == "round" and person.auto ~= person.away then
		person.idle = 0
		self:drive(person, person.away)
		self:announce(nil)
	end
end
-- 次のラウンドから使うキャラ
function ASK.char(_, person, id)
	if List.includes(IDS, id) then
		person.save.lastChar = id
	end
end
-- 鬼のときに使う共通犯則
function ASK.common(self, person, kind)
	if List.includes(Config.ONI_FOULS, kind) then
		person.save.common = kind
		if self.phase ~= "round" then
			self:announce(person.who)
		end
	end
end
local function good(shelf, id)
	return type(shelf) == "string" and type(id) == "string" and Shop.SHELVES[shelf] and Shop.itemOf(shelf, id) ~= nil
end
function ASK.buy(_, person, shelf, id)
	if not good(shelf, id) then
		return
	end
	local swap = Shop.offer(person.save, shelf, id).swap
	local bought = Shop.buy(person.save, shelf, id)
	if bought then
		List.assign(person.save, bought)
		if not swap then -- 買った物はそのまま使えるようにする。スキルは、枠が空いているときだけ
			List.assign(person.save, Shop.equip(person.save, shelf, id))
		end
	end
end
function ASK.equip(_, person, shelf, id)
	local change = good(shelf, id) and Shop.equip(person.save, shelf, id)
	if change then
		List.assign(person.save, change)
	end
end
-- 着せ替え。持っていない色は受け付けない
function ASK.look(_, person, id, skin, accessory)
	if not List.includes(IDS, id) or type(skin) ~= "string" or type(accessory) ~= "string" then
		return
	end
	local look = Cosmetics.cleanLook(id, { skin = skin, accessory = accessory })
	if Cosmetics.unlocked(id, Cosmetics.skinOf(id, look), person.save.owned) then
		person.save.looks = List.merge(person.save.looks, { [id] = look })
	end
end

-- 音量と言葉
function ASK.setting(_, person, name, value)
	if name == "volume" and List.includes({ 0, 1, 2, 3 }, value) then
		person.save.volume = value
	elseif name == "lang" and (value == "ja" or value == "en") then
		person.save.lang = value
	end
end

function Session:ask(who, what, ...)
	local person = self.people[who]
	local act = type(what) == "string" and ASK[what]
	if not person or not act then
		return
	end
	act(self, person, ...)
	if what ~= "away" and what ~= "play" and what ~= "setting" then
		self:send(who, "profile", person.save)
	end
end

return Session
