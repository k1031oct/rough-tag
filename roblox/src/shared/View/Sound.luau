-- 効果音とBGMの出口（元の audio.js と music.js）。
-- 元のゲームは波形をその場で合成していた。Roblox では、
--   1. SoundFiles に番号があれば、元の音を書き出したファイルを鳴らす
--   2. なければ、Roblox に入っている短い音の高さを変えて、同じ音程と長さで鳴らす
local ContentProvider = game:GetService("ContentProvider")
local SoundService = game:GetService("SoundService")
local Files = require("./SoundFiles")
local Music = require("./Music")

local LEVELS = { 0, 0.3, 0.6, 1 } -- 音量：なし・小・中・大
-- 代わりに使う音と、そのままの速さで鳴らしたときの高さ（Hz）。高さは耳で合わせた目安
local SAMPLE = {
	sine = { id = "rbxasset://sounds/electronicpingshort.wav", hz = 1050, gain = 3.2 },
	triangle = { id = "rbxasset://sounds/electronicpingshort.wav", hz = 1050, gain = 3.6 },
	square = { id = "rbxasset://sounds/electronicpingshort.wav", hz = 1050, gain = 4 },
	sawtooth = { id = "rbxasset://sounds/electronicpingshort.wav", hz = 1050, gain = 4 },
	tick = { id = "rbxasset://sounds/clickfast.wav", hz = 1700, gain = 5 },
}
local MAX = 40 -- 同時に鳴らす数
-- Roblox の版によって拡張子が違うことがあるので、読めなかったら、もう一方に替える
task.spawn(function()
	local asked = {}
	for _, o in SAMPLE do
		if asked[o.id] == nil then
			asked[o.id] = o.id
			local probe = Instance.new("Sound")
			probe.SoundId = o.id
			ContentProvider:PreloadAsync({ probe }, function(id: string, status: Enum.AssetFetchStatus)
				if status == Enum.AssetFetchStatus.Failure and asked[id] then
					asked[id] = string.gsub(id, "%.wav$", ".mp3")
				end
			end)
			probe:Destroy()
		end
	end
	for _, o in SAMPLE do
		o.id = asked[o.id]
	end
end)

local Sound = {}
local folder = Instance.new("Folder")
folder.Name = "Sounds"
folder.Parent = SoundService

local volume = 3
local clock = 0
local waiting = {} -- これから鳴らす音
local live = {}
local free = {}

function Sound.setVolume(v: number)
	volume = v
end

local function tone(kind: string, from: number, to: number, dur: number, vol: number?, delay: number?, music: boolean?)
	if LEVELS[volume + 1] == 0 or #waiting + #live >= MAX then
		return
	end
	table.insert(waiting, {
		at = clock + (delay or 0),
		sample = SAMPLE[kind],
		from = from,
		to = to,
		dur = dur,
		vol = vol or 0.12,
		music = music,
	})
end

local function begin(o)
	local s = table.remove(free)
	if not s then
		s = Instance.new("Sound")
		s.Parent = folder
	end
	s.SoundId = o.sample.id
	s.PlaybackSpeed = math.clamp(o.from / o.sample.hz, 0.05, 4)
	s.Volume = o.vol * o.sample.gain * LEVELS[volume + 1]
	s.TimePosition = 0
	s:Play()
	o.sound, o.age = s, 0
	table.insert(live, o)
end

local function sprite(name: string, k: number?): boolean
	local span = Files.SPRITE[name]
	if Files.sfx == "" or not span then
		return false
	end
	local s = Instance.new("Sound")
	s.SoundId = Files.sfx
	s.PlaybackRegionsEnabled = true
	s.PlaybackRegion = NumberRange.new(span[1], span[2])
	s.Volume = LEVELS[volume + 1] / Files.GAIN * (k or 1)
	s.PlayOnRemove = false
	s.Parent = folder
	s:Play()
	task.delay(span[2] - span[1] + 0.5, function()
		s:Destroy()
	end)
	return true
end

-- [種類, 始まりの高さ, 終わりの高さ, 長さ, 大きさ, 遅れ]。others があれば、自分以外は小さく鳴らす
local NOTES = {
	start = { { "square", 520, 1040, 0.25 } },
	punch = { { "triangle", 260, 620, 0.12, 0.2 } },
	slide2 = { { "sawtooth", 900, 220, 0.3, 0.07 } },
	slide = { { "sawtooth", 700, 180, 0.3, 0.06 } },
	sand = { { "sawtooth", 1800, 500, 0.16, 0.05 } },
	kick = { { "triangle", 320, 90, 0.16, 0.22 } },
	rocket = { { "sawtooth", 160, 900, 0.45, 0.07 } },
	trap = { { "sine", 420, 180, 0.16, 0.16 } },
	phase = { { "sine", 300, 1200, 0.5, 0.08 }, { "sine", 310, 1240, 0.5, 0.06 } },
	lure = {
		{ "sine", 880, 704, 0.22, 0.14 },
		{ "sine", 700, 560, 0.22, 0.14, 0.22 },
		{ "sine", 880, 704, 0.22, 0.14, 0.44 },
	},
	reach = { { "triangle", 180, 760, 0.18, 0.18 } },
	burrow = { { "sawtooth", 130, 60, 0.4, 0.1 } },
	decoy = { { "square", 700, 1100, 0.08, 0.07 }, { "square", 900, 1400, 0.08, 0.07, 0.08 } },
	roll = { { "sawtooth", 240, 480, 0.4, 0.06 } },
	cloud = { { "sine", 190, 80, 0.4, 0.2 } },
	taunt = {
		{ "square", 620, 713, 0.09, 0.07 },
		{ "square", 520, 598, 0.09, 0.07, 0.11 },
		{ "square", 620, 713, 0.09, 0.07, 0.22 },
		{ "square", 520, 598, 0.09, 0.07, 0.33 },
	},
	seize = { { "square", 240, 170, 0.14, 0.12 } },
	hurl = { { "sawtooth", 220, 760, 0.22, 0.1 }, { "triangle", 500, 160, 0.3, 0.16, 0.12 } },
	pickup = { { "sine", 520, 900, 0.1, 0.14 } },
	pitch = { { "triangle", 420, 1100, 0.16, 0.14 } },
	spill = { { "sine", 1200, 700, 0.09, 0.08 }, { "sine", 900, 520, 0.09, 0.07, 0.1 } },
	shield = { { "square", 340, 680, 0.1, 0.1 }, { "triangle", 200, 90, 0.2, 0.2, 0.08 } },
	coin = { { "square", 988, 988, 0.07, 0.07 }, { "square", 1319, 1319, 0.22, 0.07, 0.07 } },
	dive = { { "sawtooth", 1500, 500, 0.3, 0.06 } },
	blow = { { "sine", 240, 620, 0.9, 0.05 }, { "sawtooth", 1500, 2300, 0.8, 0.012, 0.1 } },
	gush = { { "sawtooth", 300, 1400, 0.5, 0.03 } },
	fling = { { "triangle", 220, 1100, 0.3, 0.14 } },
	slip = { { "sine", 700, 1500, 0.12, 0.1 }, { "triangle", 200, 70, 0.2, 0.18, 0.3 } },
	grab = { { "square", 300, 200, 0.12, 0.1 }, { "square", 360, 240, 0.12, 0.1, 0.14 } },
	wriggle = {
		{ "triangle", 500, 600, 0.1, 0.16 },
		{ "triangle", 750, 900, 0.1, 0.16, 0.06 },
		{ "triangle", 1100, 1320, 0.1, 0.16, 0.12 },
	},
	hit = { { "square", 900, 200, 0.12 }, { "sine", 1300, 1900, 0.35, 0.08, 0.08 } },
	crash = { { "triangle", 160, 50, 0.25, 0.25 } },
	witness = { { "square", 660, 660, 0.09, 0.09 }, { "square", 660, 880, 0.18, 0.09, 0.12 } },
	penalty = { { "sawtooth", 440, 110, 0.6, 0.1 } },
	tag = { { "sine", 500, 900, 0.1, 0.18 }, { "sine", 700, 1200, 0.12, 0.15, 0.09 } },
	win = {
		{ "square", 523, 523, 0.18, 0.09 },
		{ "square", 659, 659, 0.18, 0.09, 0.12 },
		{ "square", 784, 784, 0.18, 0.09, 0.24 },
		{ "square", 1047, 1047, 0.18, 0.09, 0.36 },
	},
	lose = {
		{ "triangle", 392, 372, 0.25, 0.18 },
		{ "triangle", 330, 314, 0.25, 0.18, 0.18 },
		{ "triangle", 262, 249, 0.25, 0.18, 0.36 },
	},
	jump = { others = 1 / 6, { "sine", 280, 560, 0.14, 0.12 } },
	chute = { others = 0.3, { "sine", 900, 260, 0.4, 0.1 } },
	rustle = { others = 1 / 3, { "sawtooth", 2400, 1500, 0.07, 0.03 }, { "sawtooth", 2000, 1200, 0.07, 0.03, 0.09 } },
	spring = { others = 0.2, { "triangle", 160, 900, 0.2, 0.2 }, { "sine", 500, 1400, 0.25, 0.1, 0.08 } },
	wade = { others = 1 / 6, { "sine", 420, 180, 0.18, 0.12 } },
}
Sound.NOTES = NOTES
Sound.SFX = {}
for name, list in NOTES do
	Sound.SFX[name] = function(me: boolean?)
		local k = if list.others and not me then list.others else 1
		if sprite(name, k) then
			return
		end
		for _, n in ipairs(list) do
			tone(n[1], n[2], n[3], n[4], (n[5] or 0.12) * k, n[6])
		end
	end
end
setmetatable(Sound.SFX, {
	__index = function()
		return function() end -- 音の決まっていない出来事
	end,
})

-- ---- BGM。同じ曲に戻ったら、止めた小節の頭から続ける

local BAR = 8
local PARTS = { bass = 0.1, comp = 0.022, tick = 0.014 }
local scores = {}
local deck = nil
local wanted: string | false = false
local quiet = 0 -- 前の曲が消えてから、次の曲を始めるまで
local kept = { name = nil, bar = 0 }
local file: Sound? = nil
local stopped = { name = "", at = 0 } -- ファイルの曲を止めた所

function Sound.scene(state: string)
	wanted = Music.songFor(state)
end

local function playFile(name: string | false): boolean
	local id = name and (Files :: any)[name] or ""
	if file and file.Name ~= name then
		stopped = { name = file.Name, at = file.TimePosition }
		file:Destroy()
		file = nil
	end
	if id == "" then
		return false
	end
	if not file then
		local s = Instance.new("Sound")
		s.Name = name :: string
		s.SoundId = id
		s.Looped = true
		s.TimePosition = if stopped.name == name then stopped.at else 0
		s.Parent = folder
		s:Play()
		file = s
	end
	(file :: Sound).Volume = LEVELS[volume + 1] / Files.GAIN
	return true
end

local function stepMusic(dt: number)
	if playFile(wanted) then
		return
	end
	if (deck and deck.name or false) ~= wanted then
		if deck then
			kept = {
				name = deck.name,
				bar = math.floor(math.max(0, deck.time) / deck.score.step % deck.score.steps / BAR),
			}
			quiet = 0.3
		end
		deck = nil
		if wanted and quiet <= 0 then
			local name = wanted :: string
			scores[name] = scores[name] or Music.arrange(Music.SONGS[name])
			local score = scores[name]
			local at = if kept.name == name then kept.bar * BAR else 0
			local first = 1
			while score.notes[first] and score.notes[first].at < at do
				first += 1
			end
			deck = { name = name, song = Music.SONGS[name], score = score, time = at * score.step, next = first, loop = 0 }
		end
		quiet -= dt
	end
	if not deck then
		return
	end
	deck.time += dt
	local score, song = deck.score, deck.song
	while true do
		local n = score.notes[deck.next]
		if not n then
			deck.next = 1
			deck.loop += 1
			continue
		end
		local at = deck.loop * score.steps + n.at + (if n.at % 2 == 1 then song.swing else 0)
		if at * score.step > deck.time then
			break
		end
		if n.part == "lead" then
			tone(song.wave, n.hz, n.hz, n.len * score.step, song.lead, 0, true)
		else
			tone(if n.part == "tick" then "tick" else "triangle", n.hz, n.hz, n.len * score.step, PARTS[n.part], 0, true)
		end
		deck.next += 1
	end
end

-- 毎コマ呼ぶ
function Sound.step(dt: number)
	clock += dt
	stepMusic(math.min(dt, 0.25))
	for i = #waiting, 1, -1 do
		if waiting[i].at <= clock then
			begin(table.remove(waiting, i))
		end
	end
	for i = #live, 1, -1 do
		local o = live[i]
		o.age += dt
		local k = o.age / o.dur
		if k >= 1 then
			o.sound:Stop()
			table.insert(free, o.sound)
			table.remove(live, i)
		else
			-- 高さは比で、大きさは指数で変わる（元の合成と同じ）
			o.sound.PlaybackSpeed = math.clamp(o.from * (o.to / o.from) ^ k / o.sample.hz, 0.05, 4)
			o.sound.Volume = o.vol * o.sample.gain * LEVELS[volume + 1] * (if o.music then 1 - k * 0.5 else 0.05 ^ k)
		end
	end
end

return Sound
