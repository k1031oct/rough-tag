-- 元の music.js の移植。譜面を読み、鳴らす順の音の列に直す。
local List = require("../Logic/List")
-- BGM。曲はこのゲームのために書いた譜面で、鳴らすのは Sound。
-- 譜面：1小節は8分音符8つ。「e5:2」は e5 を2つ分、長さを省くと1つ分、r は休み。小節は | で区切る。
-- 伴奏は、コード（小節の中を , で半分に割れる）と8文字の型から作る。
--   bass … R:根音 5:五度 / comp … x:和音 0〜2:和音の中の1音 / tick … t:拍子木
local MENU_A =
	`e5 r g5 e5 c5:3 r | b4 r d5 e5 g4:3 r | a4 c5 r f5:2 e5 d5 c5 | e5:2 c5:2 d5:3 r | e5 r g5 e5 c5:3 r | a4 r c5 d5 e5:3 r | f5:2 d5 a4 b4:2 d5:2 | c5:4 r:4`
local MENU_B =
	`r a5 r a5 g5 f5 c5:2 | r g5 r g5 f5 d5 b4:2 | e5:2 g5:2 b5:2 g5:2 | a5:3 e5 c5:4 | f5 r a4 c5 f5:2 e5:2 | d5 r b4 d5 g5:3 f5 | e5 g5 r e5 c5 d5 r e5 | d5:4 r:4`
local PLAY_A =
	`d5 b4 d5 r g5 r d5 r | e5 c5 e5 r g5 r e5 r | d5 r b4 g4 a4 b4 r d5 | a4:3 r f#4 a4 d5 r | d5 b4 d5 r g5 r d5 r | e5 r e5 f#5 g5 r e5 c5 | d5 c5 a4 r f#4 a4 c5 r | b4 g4 r g4 g4:2 r:2`
local PLAY_B =
	`r e5 g5 r b5:2 a5 g5 | r c5 e5 r g5:2 f#5 e5 | d5 r d5 e5 d5 b4 g4 r | a4 b4 a4 r f#4:3 r | r e5 g5 r b5:2 a5 g5 | a5 r e5 c#5 e5:2 a4 r | f#5:2 e5 d5 a4 r d5 e5 | f#5 r d5 r a4 r:3`
local PLAY_C =
	`g5:3 e5 c5:2 e5:2 | f#5:3 d5 a4:2 d5:2 | d5 r f#5 r b5 r a5 f#5 | g5:3 e5 b4:4 | c5 e5 r g5 e5 r c5 r | d5 f#5 r a5 f#5 r d5 r | g5 r d5 b4 d5 r b4 a4 | g4 r d5 r g5 r:3`
local RESULT =
	`c5:2 a4 c5 f5:3 r | e5:2 c5 e5 a4:3 r | d5:2 bb4 d5 f5:2 d5:2 | c5:3 d5 e5:3 r | c5:2 a4 c5 f5:2 g5:2 | a5:3 f5 d5:3 r | bb4:2 d5:2 e5:2 g5:2 | f5:5 r:3 | r d5 f5 d5 bb5:3 a5 | g5:2 e5:2 c5:3 r | r c5 e5 c5 a5:3 g5 | f5:2 d5:2 a4:3 r | bb4 r d5 r g5:2 f5 d5 | e5 r c5 r g4:2 bb4:2 | a4:2 c5:2 f5:4 | r:8`
local PLAY_AC = "G C G D G C D G"

-- swing: 裏拍を遅らせる分（8分音符に対する割合）
local SONGS = {
	menu = {
		bpm = 96,
		swing = 0.28,
		wave = "triangle",
		lead = 0.085,
		bass = "R...5...",
		comp = "..x...xx",
		tick = "..t...t.",
		chords = "C Em F C,G C Am Dm,G C F G Em Am F G C G",
		melody = { MENU_A, MENU_B },
	},
	play = {
		bpm = 120,
		swing = 0.1,
		wave = "square",
		lead = 0.036,
		bass = "R..R5.R.",
		comp = "..x.x.x.",
		tick = "t.t.t.tt",
		chords = `{PLAY_AC} Em C G D Em A D D {PLAY_AC} C D Bm Em C D G G`,
		melody = { PLAY_A, PLAY_B, PLAY_A, PLAY_C },
	},
	result = {
		bpm = 84,
		swing = 0.12,
		wave = "sine",
		lead = 0.095,
		bass = "R...5...",
		comp = "01212121",
		tick = "........",
		chords = "F Am Bb C F Dm Gm,C F Bb C Am Dm Gm C F F",
		melody = { RESULT },
	},
}

-- 画面 → 曲。一時停止中と終了画面では止める（false）。ラウンドの合間は、メニューの曲でひと息つく
local SCENES = { play = "play", pause = false, bye = false, final = "result" }
local function songFor(state: string): string | false
	local s = SCENES[state]
	return if s == nil then "menu" else s
end

local BAR = 8
local NAMES = { c = 0, d = 2, e = 4, f = 5, g = 7, a = 9, b = 11 }
local SHIFT = { ["#"] = 1, b = -1, [""] = 0 }
local function hz(midi: number): number
	return 440 * 2 ^ ((midi - 69) / 12)
end

local function readBar(bar: string)
	local at, out = 0, {}
	for word in string.gmatch(bar, "%S+") do
		local name, len = string.match(word, "^([^:]+):?(%d*)$")
		local letter, mark, octave = string.match(name, "^([a-g])([#b]?)(%d)$")
		assert(letter or name == "r", `読めない音：{word}`)
		local note = {
			at = at,
			len = tonumber(len) or 1,
			midi = if letter then 12 * (tonumber(octave) + 1) + NAMES[letter] + SHIFT[mark] else nil,
		}
		at += note.len
		table.insert(out, note)
	end
	assert(at == BAR, `長さの合わない小節：{bar}`)
	return out
end

-- 譜面を、鳴らす順の音の列に直す。at と len は8分音符いくつ分か
local function arrange(song)
	local notes = {}
	local bars = 0
	for _, text in song.melody do
		for _, bar in string.split(text, "|") do
			for _, o in readBar(bar) do
				if o.midi then
					table.insert(notes, { part = "lead", at = bars * BAR + o.at, len = o.len, hz = hz(o.midi) })
				end
			end
			bars += 1
		end
	end
	for k, bar in string.split(song.chords, " ") do
		local halves = string.split(bar, ",")
		for i = 0, BAR - 1 do
			local letter, mark, minor = string.match(halves[math.floor(i * #halves / BAR) + 1], "^([A-G])([#b]?)(m?)$")
			local root = (NAMES[string.lower(letter)] + SHIFT[mark] + 12) % 12
			local at = (k - 1) * BAR + i
			local low = string.sub(song.bass, i + 1, i + 1)
			if low ~= "." then
				table.insert(
					notes,
					{ part = "bass", at = at, len = 1.6, hz = hz(36 + root + (if low == "5" then 7 else 0)) }
				)
			end
			-- 和音は、メロディの下の1オクターブに折りたたむ
			local chord = List.map({ 0, if minor ~= "" then 3 else 4, 7 }, function(n)
				return 55 + (root + n + 5) % 12
			end)
			table.sort(chord)
			local hit = string.sub(song.comp, i + 1, i + 1)
			if hit ~= "." then
				for _, m in if hit == "x" then chord else { chord[tonumber(hit) + 1] } do
					table.insert(notes, { part = "comp", at = at, len = 1.4, hz = hz(m) })
				end
			end
			if string.sub(song.tick, i + 1, i + 1) == "t" then
				table.insert(notes, { part = "tick", at = at, len = 0.2, hz = if i % 4 ~= 0 then 1500 else 1900 })
			end
		end
	end
	return {
		notes = List.sort(notes, function(a, b)
			return a.at - b.at
		end),
		steps = bars * BAR,
		step = 30 / song.bpm,
	}
end

return { SONGS = SONGS, songFor = songFor, arrange = arrange }
