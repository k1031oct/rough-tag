-- 試合の状態を、毎回送れる大きさに詰める。サーバーが encode し、端末が decode する。
-- ここに無い項目（だれがだれを恨んでいるか、AIの考えなど）は、端末には渡らない。
local Characters = require("../Logic/Characters")

local IDS = Characters.CHARACTER_IDS
local function index(list)
	local out = {}
	for i, v in list do
		out[v] = i
	end
	return out
end
-- 1バイトの番号で送る名前。0 は「なし」
local NAMES = {
	who = IDS,
	role = { "runner", "oni", "out" },
	phase = { "countdown", "play", "over" },
	zone = { "bush", "canopy", "puddle", "pond", "sandbox", "mat", "wax", "spring", "stream", "gust" },
	lock = { "stun", "fall", "stiff", "penalty", "count", "held", "grab", "seized" },
	-- 犯則と、犯則によらない動き
	act = {
		"punch",
		"slide",
		"sand",
		"kick",
		"rocket",
		"trap",
		"phase",
		"lure",
		"reach",
		"burrow",
		"double",
		"slide2",
		"decoy",
		"roll",
		"cloud",
		"wriggle",
		"taunt",
		"seize",
		"hurl",
		"shield",
		"dive",
		"pitch",
		"lob",
		"shoved",
		"sprint",
		"flung",
		"chute",
		"vaulted",
		"skid",
	},
	slot = {
		"punch",
		"slide",
		"sand",
		"kick",
		"special",
		"taunt",
		"seize",
		"rocket",
		"trap",
		"phase",
		"lure",
		"reach",
		"lob",
	},
}
local NUMBER = {}
for k, list in NAMES do
	NUMBER[k] = index(list)
end

local LIMIT = 4096
local out = buffer.create(LIMIT)
local at = 0
local function u8(v: number)
	buffer.writeu8(out, at, math.clamp(math.round(v), 0, 255))
	at += 1
end
local function u16(v: number)
	buffer.writeu16(out, at, math.clamp(math.round(v), 0, 65535))
	at += 2
end
local function u32(v: number)
	buffer.writeu32(out, at, v)
	at += 4
end
local function f32(v: number)
	buffer.writef32(out, at, v)
	at += 4
end
local function name(kind: string, v: string?)
	local n = if v == nil then 0 else NUMBER[kind][v]
	assert(n, `送れない名前：{kind} {v}`)
	u8(n)
end
local function flags(...)
	local n = 0
	for i = 1, select("#", ...) do
		if select(i, ...) then
			n += 2 ^ (i - 1)
		end
	end
	u16(n)
end
local LONG = 65 -- 「終わりのない」行動不能（掴まれている間など）
local function time(v: number) -- 1ミリ秒きざみ、65秒まで
	u16(math.min(v, LONG) * 1000)
end
local function brief(v: number) -- 0.02秒きざみ、5秒まで
	u8(math.ceil(v * 50))
end
local function dir(d)
	f32(math.atan2(d.y, d.x))
end

local source: buffer
local function ru8()
	at += 1
	return buffer.readu8(source, at - 1)
end
local function ru16()
	at += 2
	return buffer.readu16(source, at - 2)
end
local function ru32()
	at += 4
	return buffer.readu32(source, at - 4)
end
local function rf32()
	at += 4
	return buffer.readf32(source, at - 4)
end
local function rname(kind: string)
	return NAMES[kind][ru8()]
end
local function rflags(n: number)
	local bits = ru16()
	local list = table.create(n, false)
	for i = 1, n do
		list[i] = bit32.btest(bits, 2 ^ (i - 1))
	end
	return table.unpack(list)
end
local function rtime()
	local v = ru16() / 1000
	return if v >= LONG then math.huge else v
end
local function rbrief()
	return ru8() / 50
end
local function rdir()
	local a = rf32()
	return { x = math.cos(a), y = math.sin(a) }
end

local function writeActor(a)
	f32(a.x)
	f32(a.y)
	f32(a.z)
	f32(a.vz)
	f32(a.top)
	f32(a.vel.x)
	f32(a.vel.y)
	dir(a.face)
	u16(a.stamina * 600)
	u16(a.infamy * 600)
	name("role", a.role)
	name("zone", a.zone)
	flags(
		a.air,
		a.climbing,
		a.carried,
		a.moving,
		a.dashing,
		a.exhausted,
		a.bare,
		a.downed,
		a.lock ~= nil,
		a.motion ~= nil,
		a.gesture ~= nil,
		a.seizing ~= nil,
		a.holding ~= nil
	)
	for _, k in
		{
			"infamyHold",
			"guard",
			"blind",
			"wobble",
			"tossed",
			"slipGuard",
			"spun",
			"slippery",
			"emote",
			"again",
			"hiding",
		}
	do
		brief(a[k])
	end
	if a.lock then
		name("lock", a.lock.kind)
		time(a.lock.left)
	end
	if a.motion then
		local m = a.motion
		name("act", m.kind)
		dir(m.dir)
		time(m.left)
		u16(m.speed)
		u8((if m.foul then 1 else 0) + (if m.foul and m.foul.hit then 2 else 0))
	end
	if a.gesture then
		local g = a.gesture
		name("act", g.kind)
		time(g.left)
		dir(g.face or a.face)
		u16(g.length or 0)
	end
	if a.seizing then
		name("who", a.seizing.id)
		time(a.seizing.left)
		brief(a.seizing.age)
	end
	if a.holding then
		name("who", a.holding)
	end
	local n = 0
	for _, v in a.cooldown do
		n += if v > 0 then 1 else 0
	end
	u8(n)
	for k, v in a.cooldown do
		if v > 0 then
			name("slot", k)
			time(v)
		end
	end
end

local function readActor(id: string)
	local a = {
		id = id,
		x = rf32(),
		y = rf32(),
		z = rf32(),
		vz = rf32(),
		top = rf32(),
		vel = { x = rf32(), y = rf32() },
		face = rdir(),
		stamina = ru16() / 600,
		infamy = ru16() / 600,
		role = rname("role"),
		zone = rname("zone"),
		cooldown = {},
		isPlayer = false,
	} :: any
	local lock, motion, gesture, seizing, holding
	a.air, a.climbing, a.carried, a.moving, a.dashing, a.exhausted, a.bare, a.downed, lock, motion, gesture, seizing, holding =
		rflags(13)
	for _, k in
		{
			"infamyHold",
			"guard",
			"blind",
			"wobble",
			"tossed",
			"slipGuard",
			"spun",
			"slippery",
			"emote",
			"again",
			"hiding",
		}
	do
		a[k] = rbrief()
	end
	a.lureGuard, a.heckled = 0, 0
	if lock then
		a.lock = { kind = rname("lock"), left = rtime() }
	end
	if motion then
		a.motion = { kind = rname("act"), dir = rdir(), left = rtime(), speed = ru16() }
		local foul = ru8()
		if foul > 0 then
			-- 端末の先読み用。seen にしておくと、評価や悪名には数えられない（それはサーバーだけが決める）
			a.motion.foul =
				{ kind = a.motion.kind, by = id, hit = foul >= 2, done = false, seen = true, credited = true }
		end
	end
	if gesture then
		a.gesture = { kind = rname("act"), left = rtime(), face = rdir(), length = ru16() }
		if a.gesture.length == 0 then
			a.gesture.length = nil
		end
	end
	if seizing then
		a.seizing = { id = rname("who"), left = rtime(), age = rbrief() }
	end
	if holding then
		a.holding = rname("who")
	end
	for _ = 1, ru8() do
		local k = rname("slot")
		a.cooldown[k] = rtime()
	end
	return a
end

local Codec = {}

-- round: いまのラウンドの通し番号 / tick: ラウンドの始まりからの歩数
function Codec.encode(world, round: number, tick: number): buffer
	at = 0
	u16(round % 65536)
	u32(tick)
	name("phase", world.phase)
	f32(world.clock)
	time(math.max(0, world.countdown))
	f32(world.timeLeft)
	local h = world.referee
	f32(h.x)
	f32(h.y)
	f32(h.view)
	name("who", h.markedId)
	for _, a in world.actors do
		writeActor(a)
	end
	local g = world.grab
	name("who", g and g.oniId)
	if g then
		name("who", g.preyId)
		f32(g.t)
		f32(g.at)
		f32(g.width)
	end
	u8(#world.traps)
	for _, t in world.traps do
		name("who", t.owner)
		f32(t.x)
		f32(t.y)
		f32(t.z)
		brief(math.max(0, t.arm))
	end
	u8(#world.clouds)
	for _, c in world.clouds do
		f32(c.x)
		f32(c.y)
		f32(c.z or 0)
		brief(math.max(0, c.left))
	end
	u8(#world.decoys)
	for _, d in world.decoys do
		name("who", d.owner)
		name("role", if d.side == "oni" then "oni" else "runner")
		f32(d.x)
		f32(d.y)
		f32(d.z or 0)
	end
	u8(#world.props)
	for _, p in world.props do
		f32(p.x)
		f32(p.y)
		dir(p.dir)
		brief(math.max(0, p.left))
		u8(if p.box then 1 else 0)
	end
	u8(#world.trinkets)
	for _, t in world.trinkets do
		u16(t.id)
		name("who", t.owner)
		f32(t.x)
		f32(t.y)
		f32(t.z)
		u8(if t.foul then 1 else 0)
	end
	local b = buffer.create(at)
	buffer.copy(b, 0, out, 0, at)
	return b
end

function Codec.decode(b: buffer)
	source, at = b, 0
	local s = {
		roundId = ru16(),
		tick = ru32(),
		mode = "live",
		phase = rname("phase"),
		clock = rf32(),
		countdown = rtime(),
		timeLeft = rf32(),
		actors = {},
		traps = {},
		clouds = {},
		decoys = {},
		props = {},
		trinkets = {},
		lobs = {},
		events = {},
		noTagBack = 0,
	} :: any
	s.referee = { x = rf32(), y = rf32(), view = rf32(), markedId = rname("who") }
	for i, id in IDS do
		s.actors[i] = readActor(id)
	end
	local oniId = rname("who")
	if oniId then
		s.grab = { oniId = oniId, preyId = rname("who"), t = rf32(), at = rf32(), width = rf32() }
	end
	for i = 1, ru8() do
		s.traps[i] = { owner = rname("who"), x = rf32(), y = rf32(), z = rf32(), arm = rbrief() }
	end
	for i = 1, ru8() do
		s.clouds[i] = { x = rf32(), y = rf32(), z = rf32(), left = rbrief() }
	end
	for i = 1, ru8() do
		s.decoys[i] = { owner = rname("who"), side = rname("role"), x = rf32(), y = rf32(), z = rf32() }
	end
	for i = 1, ru8() do
		s.props[i] = { x = rf32(), y = rf32(), dir = rdir(), left = rbrief(), still = ru8() == 1 }
	end
	for i = 1, ru8() do
		s.trinkets[i] = { id = ru16(), owner = rname("who"), x = rf32(), y = rf32(), z = rf32(), foul = ru8() == 1 }
	end
	return s
end

-- 入力：1歩ぶんを4バイトに詰める。向きは端末の先読みでも同じ値になるよう、詰めた後の値を使う
local BITS = { "dash", "jump", "press", "emote" }
local FOUL = NAMES.slot
function Codec.packInput(i): buffer
	local b = buffer.create(4)
	buffer.writei8(b, 0, math.clamp(math.round(i.x * 127), -127, 127))
	buffer.writei8(b, 1, math.clamp(math.round(i.y * 127), -127, 127))
	local n = 0
	for k, name in BITS do
		n += if i[name] then 2 ^ (k - 1) else 0
	end
	buffer.writeu8(b, 2, n)
	buffer.writeu8(b, 3, i.foul and NUMBER.slot[i.foul] or 0)
	return b
end
function Codec.unpackInput(b: buffer, o: number)
	local n = buffer.readu8(b, o + 2)
	local i = {
		x = math.max(-1, buffer.readi8(b, o) / 127),
		y = math.max(-1, buffer.readi8(b, o + 1) / 127),
		foul = FOUL[buffer.readu8(b, o + 3)],
	} :: any
	for k, name in BITS do
		i[name] = bit32.btest(n, 2 ^ (k - 1))
	end
	return i
end

-- まだ届いたと分かっていない入力を、まとめて送る：[ラウンド u16][最初の番号 u32][入力 4バイト]…
Codec.MAX_INPUTS = 24
function Codec.packInputs(round: number, first: number, list: { buffer }): buffer
	local b = buffer.create(6 + #list * 4)
	buffer.writeu16(b, 0, round % 65536)
	buffer.writeu32(b, 2, first)
	for k, i in list do
		buffer.copy(b, 6 + (k - 1) * 4, i, 0, 4)
	end
	return b
end
-- 端末から来た物は、形がおかしければ捨てる
function Codec.unpackInputs(b: any)
	if type(b) ~= "buffer" then
		return nil
	end
	local n = (buffer.len(b) - 6) / 4
	if n < 1 or n ~= math.floor(n) or n > Codec.MAX_INPUTS then
		return nil
	end
	local list = {}
	for k = 1, n do
		list[k] = Codec.unpackInput(b, 6 + (k - 1) * 4)
	end
	return buffer.readu16(b, 0), buffer.readu32(b, 2), list
end

return Codec
