-- 画面の端に小さく出す、操作の案内（元の hints.js と gamepad.js の割り当て表）。
-- いまの画面で本当に使える操作だけを、最後に使った物（キーボード / マウス / タッチ / コントローラー）の言い方で並べる。
-- Esc は Roblox のメニューが使うので、戻るは BackSpace、一時停止は P にしてある。
local Hints = {}

-- 遊んでいる間の、コントローラーの割り当て
Hints.PLAY = {
	ButtonA = { "jump" },
	ButtonB = { "foul1" },
	ButtonX = { "foul0" },
	ButtonY = { "foul2" },
	ButtonL1 = { "taunt" },
	ButtonR1 = { "special" },
	ButtonL2 = { "dash" },
	ButtonR2 = { "seize" },
	ButtonSelect = { "emote" },
}
-- メニューだけの割り当て。page: ショップ・シーズン・カスタマイズの間を移る / part: いまの画面の中の分類を移る
Hints.FLIP = { ButtonL1 = { "page", -1 }, ButtonR1 = { "page", 1 }, ButtonL2 = { "part", -1 }, ButtonR2 = { "part", 1 } }
-- 画面の札に出すボタンの名前
Hints.PAD_KEY =
	{ foul0 = "X", foul1 = "B", foul2 = "Y", special = "RB", taunt = "LB", seize = "RT", jump = "A", dash = "LT", emote = "View" }
Hints.KEYS = {
	W = "up",
	Up = "up",
	S = "down",
	Down = "down",
	A = "left",
	Left = "left",
	D = "right",
	Right = "right",
	LeftShift = "dash",
	RightShift = "dash",
	Space = "jump",
	Q = "foul2",
	E = "special",
	F = "taunt",
	G = "seize",
	R = "emote",
	Z = "foul0",
	X = "foul1",
	C = "lookL",
	V = "lookR",
}
Hints.PLAY_KEYS = {
	foul0 = "Z",
	foul1 = "X",
	foul2 = "Q",
	special = "E",
	taunt = "F",
	seize = "G",
	emote = "R",
	dash = "Shift",
	jump = "Space",
}
local ARROWS = "← ↑ ↓ →"

-- 最後に使った物。遊んでいる間はキーボードとマウスを同時に使うので、どのキーでも切り替えると案内がちらつく。
-- マウスの代わりになるキー（Z・X・C・V・矢印）を使ったときだけ、キーボードだけの案内にする
Hints.START = { menu = "keys", play = "mouse" }
local SOLO = { Z = true, X = true, C = true, V = true, Up = true, Down = true, Left = true, Right = true }
function Hints.lastUsed(now, by: string, playing: boolean, code: string?)
	if by == "pad" or by == "touch" then
		return { menu = by, play = by }
	end
	local both = if now.play == "mouse" or now.play == "keys" then now.play else "mouse"
	return {
		menu = by,
		play = if not playing then both elseif by == "mouse" then "mouse" elseif code and SOLO[code] then "keys" else both,
	}
end

local function rows(list)
	local out = {}
	for _, r in list do
		if r[1] and #r[1] > 0 then
			table.insert(out, r)
		end
	end
	return out
end
-- can: その画面でできること。戻り値は { {キーの名前…}, 働き } の並び
function Hints.menu(how: string, can)
	local function at(o)
		return o[how] or {}
	end
	return rows({
		{ can.move and at({ keys = { ARROWS }, pad = { "lstick" } }), "pick" },
		{ at({ keys = { "Enter" }, mouse = { "click" }, touch = { "tap" }, pad = { "A" } }), "ok" },
		{ can.back and at({ keys = { "BackSpace" }, mouse = { "BackSpace" }, pad = { "B" } }), can.back },
		{ can.page and at({ pad = { "LB", "RB" } }), "page" },
		{ can.part and at({ pad = { "LT", "RT" } }), can.part },
		{ can.scroll and at({ mouse = { "wheel" }, touch = { "swipe" }, pad = { "rstick" } }), "scroll" },
	})
end
-- 遊んでいる間。犯則・あおり・掴むは、画面下の札（タッチではボタン）に出ているので、残りの操作だけを出す
function Hints.play(how: string)
	if how == "touch" then
		return { { { "swipe" }, "camera" }, { { "tapDash" }, "jump" } }
	end
	local pad = how == "pad"
	local function key(act)
		return { if pad then Hints.PAD_KEY[act] else Hints.PLAY_KEYS[act] }
	end
	return {
		{ { if pad then "lstick" elseif how == "keys" then ARROWS else "W A S D" }, "move" },
		{ if pad then { "rstick" } elseif how == "keys" then { "C", "V" } else { "mouse" }, "camera" },
		{ key("dash"), "dash" },
		{ key("jump"), "jump" },
		{ key("emote"), "emote" },
		{ { if pad then "Menu" else "P" }, "pause" },
	}
end
return Hints
