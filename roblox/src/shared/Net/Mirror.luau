-- 端末の側の試合。サーバーから届く状態を並べて、画面に出す状態を作る。
--   ほかのキャラ … 少し前の時刻（DELAY）を、2つの状態の間から作る
--   自分        … 押した入力をその場で同じ規則に通し（先読み）、届いた状態を正として、まだ届いていない入力を足し直す
-- 判定は何もしない。先読みは自分の体の動きだけで、触れた・見られたなどはサーバーの知らせを待つ。
local Acts = require("../Logic/Acts")
local Codec = require("./Codec")
local Config = require("../Logic/Config")
local Fouls = require("../Logic/Fouls")
local List = require("../Logic/List")
local Terrain = require("../Logic/Terrain")
local World = require("../Logic/World")

local STEP = World.STEP
local DELAY = 0.1 -- 届くのが遅れても途切れないための、ゆとり（秒）
local SNAP = 70 -- 先読みとこれ以上ずれたら、なめらかに直さず、すぐ合わせる（px）
local KEEP = 90 -- 覚えておく入力の数（1.5秒ぶん）

-- 自分の体が動くだけの犯則。ほかは、サーバーで起きてから見える
local MOVES = List.set({ "slide", "double", "slide2", "roll", "dive", "rocket", "phase", "burrow", "taunt" })
-- 先読みで先に起こす知らせ。サーバーから同じ物が届いても、二度は出さない
local EARLY =
	List.set({ "jump", "landed", "emote", "rustle", "wade", "chute", "drift", "spring", "fling", "slip", "drop", "dunk", "land" })
-- この間は相手に動かされている。先読みせず、ほかのキャラと同じに見せる
local LED = List.set({ "held", "grab", "seized" })

local Mirror = {}
Mirror.__index = Mirror

function Mirror.new()
	return setmetatable({ snaps = {}, sent = {}, seq = 0, offset = nil, off = { x = 0, y = 0, z = 0 } }, Mirror)
end

-- ラウンドの始まり。info: { id, stage（Stages の1つ）, me = 自分のキャラ or nil, perks, loadout, auto = AI が代わっているか }
function Mirror:start(info)
	self.info = info
	self.snaps, self.sent, self.offset = {}, {}, nil
	self.off = { x = 0, y = 0, z = 0 }
	self.me = nil
	self.pending = {} -- まだ見せていない知らせ { tick, list }
	self.base = info.stage.obstacles
	self.stage = List.merge(info.stage, { obstacles = table.clone(self.base) })
	self.result = nil
	self.seat = info.me
end
-- 同じラウンドの中で、席や持ち物が変わった
function Mirror:reseat(me, perks, loadout)
	if self.info then
		self.info.me, self.info.perks, self.info.loadout = me, perks, loadout
		self.me, self.sent = nil, {}
	end
end

-- AI が代わりに動かし始めた・本人に戻った。代わっている間は先読みせず、ほかのキャラと同じに見せる
function Mirror:drive(auto: boolean)
	if self.info and self.info.auto ~= auto then
		self.info.auto = auto
		self.off = { x = 0, y = 0, z = 0 }
	end
end

local function dress(self, a)
	a.isPlayer = true
	a.perks = List.merge(Config.NO_PERKS, self.info.perks or {})
	a.loadout = self.info.loadout or { runner = Config.RUNNER_KIT, oni = {}, out = {} }
	a.stats = { fouls = 0, unseenFouls = 0, penalties = 0, taunts = 0, tricks = 0 }
	a.trickWait = {}
	return a
end
local function find(actors, id)
	return List.find(actors, function(a)
		return a.id == id
	end)
end

local FAR = { x = -1e6, y = -1e6, view = 0, heading = 0 }
-- 自分だけを1歩進める。戻り値は起きた知らせ
local function advance(self, a, input, snap, clock)
	local others = self.others
	local w = {
		mode = "live",
		stage = self.stage,
		actors = others,
		referee = FAR,
		traps = {},
		props = {},
		clouds = {},
		decoys = {},
		trinkets = {},
		phase = snap.phase,
		clock = clock,
		events = {},
	}
	others[self.at] = a
	World.tickTimers(a, STEP)
	if input.foul and not MOVES[Fouls.slotKind(w, a, input.foul)] then
		input = List.merge(input, { foul = false })
	end
	World.act(w, a, input, STEP)
	return w.events
end

local function copy(a)
	local b = table.clone(a)
	for _, k in { "vel", "face", "lock", "motion", "gesture", "seizing", "cooldown" } do
		if a[k] then
			b[k] = table.clone(a[k])
		end
	end
	if b.motion and b.motion.foul then
		b.motion.foul = table.clone(b.motion.foul)
	end
	return b
end

-- 届いた状態を受け取る。ack: サーバーが使い終わった、自分の入力の番号 / now: 端末の時計（秒）
function Mirror:push(b: buffer, ack: number, now: number): boolean
	local s = Codec.decode(b)
	if not self.info or s.roundId ~= self.info.id % 65536 then
		return false
	end
	local last = self.snaps[#self.snaps]
	if last and s.tick <= last.tick then
		return false -- 順番が入れ替わって届いた古い物
	end
	local sample = s.tick * STEP - now
	self.offset = if self.offset == nil or math.abs(sample - self.offset) > 0.5
		then sample
		else self.offset + (sample - self.offset) * 0.1
	s.stage = self.stage
	table.insert(self.snaps, s)
	while #self.snaps > 30 do
		table.remove(self.snaps, 1)
	end

	self.stage.obstacles = table.clone(self.base)
	local r = Config.TUNE.propRadius
	for _, p in s.props do
		if p.still then
			table.insert(
				self.stage.obstacles,
				{ kind = "prop", x = p.x - r, y = p.y - r, w = r * 2, h = r * 2, tall = false, top = r * 2 }
			)
		end
	end

	-- 自分：届いた姿から、まだ使われていない入力をやり直す
	while self.sent[1] and self.sent[1].seq <= ack do
		table.remove(self.sent, 1)
	end
	if not self.info.me then
		self.me = nil
		return true
	end
	local others = {}
	for i, a in s.actors do
		if a.id == self.info.me then
			self.at = i
		end
		local o = table.clone(a)
		o.guard = 1 -- 先読みの中では、だれにも効かない
		o.stats = {}
		others[i] = o
	end
	self.others = others
	local a = dress(self, copy(s.actors[self.at]))
	local stage = self.stage
	for k, i in self.sent do
		Terrain.stepStage({ stage = stage, clock = s.clock + k * STEP, events = {} })
		advance(self, a, i.input, s, s.clock + k * STEP)
	end
	local was = self.me
	if was and not LED[a.lock and a.lock.kind] then
		local o = self.off
		o.x += was.x - a.x
		o.y += was.y - a.y
		o.z += was.z - a.z
		if o.x * o.x + o.y * o.y + o.z * o.z > SNAP * SNAP then
			o.x, o.y, o.z = 0, 0, 0
		end
	end
	self.me = a
	return true
end

-- 自分の入力を1歩ぶん進める（1/60秒ごとに呼ぶ）。戻り値は、すぐ見せる知らせ
function Mirror:step(input)
	local snap = self.snaps[#self.snaps]
	if not snap or not self.me then
		return {}
	end
	local packed = Codec.packInput(input)
	input = Codec.unpackInput(packed, 0)
	self.seq += 1
	table.insert(self.sent, { seq = self.seq, input = input, packed = packed })
	while #self.sent > KEEP do
		table.remove(self.sent, 1)
	end
	if snap.phase == "over" or self.info.auto then
		return {}
	end
	local clock = snap.clock + #self.sent * STEP
	Terrain.stepStage({ stage = self.stage, clock = clock, events = {} })
	local early = {}
	for _, e in advance(self, self.me, input, snap, clock) do
		if e.id == self.me.id and (EARLY[e.type] or e.type == "foul") then
			table.insert(early, e)
		end
	end
	return early
end

-- サーバーへ送る物。届いたと分かるまで、同じ入力を何度も入れておく（1つ失われても困らない）
function Mirror:outbox(): buffer?
	local n = #self.sent
	if n == 0 or not self.info then
		return nil
	end
	local from = math.max(1, n - Codec.MAX_INPUTS + 1)
	local list = {}
	for i = from, n do
		table.insert(list, self.sent[i].packed)
	end
	return Codec.packInputs(self.info.id, self.sent[from].seq, list)
end

-- サーバーの知らせ。画面の時刻が追いつくまで取っておく
function Mirror:hear(tick: number, list)
	if self.pending then
		table.insert(self.pending, { tick = tick, list = list })
	end
end

local function mix(a, b, k)
	return a + (b - a) * k
end
local function turn(a, b, k)
	return a + (b - a + math.pi) % (math.pi * 2) * k - math.pi * k
end
local function blend(p, q, k)
	local a = table.clone(if k < 0.5 then p else q)
	-- 離れた所へ飛んだときは、間をつながない
	if math.abs(p.x - q.x) + math.abs(p.y - q.y) < 160 then
		a.x, a.y = mix(p.x, q.x, k), mix(p.y, q.y, k)
		a.z = if q.z then mix(p.z, q.z, k) else nil
	end
	if p.face then
		local r = turn(math.atan2(p.face.y, p.face.x), math.atan2(q.face.y, q.face.x), k)
		a.face = { x = math.cos(r), y = math.sin(r) }
	end
	return a
end

-- 画面に出す試合の状態と、いま見せる知らせ。まだ何も届いていなければ nil
function Mirror:view(now: number, dt: number)
	local snaps = self.snaps
	if #snaps == 0 then
		return nil
	end
	local tick = (now + self.offset - DELAY) / STEP
	local p, q = snaps[1], snaps[1]
	for i = 1, #snaps do
		q = snaps[i]
		if q.tick >= tick then
			break
		end
		p = q
	end
	local k = if q.tick > p.tick then math.clamp((tick - p.tick) / (q.tick - p.tick), 0, 1) else 0
	local w = table.clone(q)
	w.clock = mix(p.clock, q.clock, k)
	w.timeLeft = mix(p.timeLeft, q.timeLeft, k)
	w.referee = table.clone(q.referee)
	w.referee.x, w.referee.y = mix(p.referee.x, q.referee.x, k), mix(p.referee.y, q.referee.y, k)
	w.referee.view = turn(p.referee.view, q.referee.view, k)
	w.actors = {}
	for i, a in q.actors do
		w.actors[i] = blend(p.actors[i], a, k)
		w.actors[i].loadout = { runner = {}, oni = {}, out = {} }
		w.actors[i].stats = {}
	end
	w.trinkets, w.props = table.clone(q.trinkets), table.clone(q.props)
	for i, o in q.trinkets do
		local was = p.trinkets[i]
		if was and was.id == o.id then
			w.trinkets[i] = blend(was, o, k)
		end
	end
	if #p.props == #q.props then
		for i, o in q.props do
			w.props[i] = blend(p.props[i], o, k)
		end
	end
	w.result = if w.phase == "over" then self.result else nil

	local o = self.off
	local fade = math.exp(-12 * dt)
	o.x, o.y, o.z = o.x * fade, o.y * fade, o.z * fade
	local mine = self.info.me and find(w.actors, self.info.me)
	if mine then
		local a = self.me
		if a and not self.info.auto and not LED[a.lock and a.lock.kind] then
			a = table.clone(a)
			a.role = mine.role -- 鬼の交代は、ほかのキャラと同じ時刻に見せる
			a.x += o.x
			a.y += o.y
			a.z += o.z
			w.actors[table.find(w.actors, mine)] = a
		else
			dress(self, mine)
		end
	end
	-- あがきの印は、いま押したらサーバーで使われる時刻に合わせる（通信の遅れで損をしない）
	local newest = snaps[#snaps]
	if newest.grab and newest.grab.preyId == self.info.me then
		w.grab = table.clone(newest.grab)
		w.grab.t += #self.sent * STEP
	end
	Terrain.stepStage({ stage = self.stage, clock = w.clock, events = {} })

	local due = {}
	while self.pending[1] and self.pending[1].tick <= tick do
		for _, e in table.remove(self.pending, 1).list do
			local own = e.id == self.info.me and self.me ~= nil and not self.info.auto
			if not (own and (EARLY[e.type] or e.type == "foul" and MOVES[e.kind])) then
				table.insert(due, e)
			end
		end
	end
	w.events = due
	return w
end

-- いま試合の中で、本人として動けるか
function Mirror:active(): boolean
	return self.me ~= nil
end

Mirror.getOni = Acts.getOni
return Mirror
