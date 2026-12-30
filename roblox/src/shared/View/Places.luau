-- メニューの「場所」。ショップは校庭の売店、シーズンは廊下の掲示板、カスタマイズとキャラ選びは更衣室。
-- どれも、キャラの足元を原点、正面を +Z とした小さなセット。初めて開くときに作り、あとは出し入れするだけ。
local List = require("../Logic/List")
local CHARACTER_IDS = require("../Logic/Characters").CHARACTER_IDS
local PERSONA = require("./Persona").PERSONA
local Scene = require("./Scene")
local Shapes = require("./Shapes")
local Strings = require("../Meta/Strings")
local ball, box, pill, ring, tube = Shapes.ball, Shapes.box, Shapes.pill, Shapes.ring, Shapes.tube
local INK = "#2b2233"

-- 画面ごとの場所。inside: 屋内（校庭と空を消す） / lift: キャラの立つ高さ
local PLACES =
	{ stall = { inside = false }, board = { inside = true }, locker = { inside = true }, podium = { inside = false, lift = 20 } }

local function put(g, list, look)
	Scene.solid(list, g.folder, look, g.base)
end
-- 絵を貼る透明な板。正面が +Z を向く
local function sheet(g, w: number, h: number, at, rot): SurfaceGui
	local part = Scene.make(
		{
			shape = "Block",
			color = Color3.new(1, 1, 1),
			cf = g.base * CFrame.new(at[1], at[2], at[3]) * CFrame.Angles(rot[1], rot[2], rot[3]) * CFrame.Angles(0, math.pi, 0),
			size = Vector3.new(w, h, 0.2),
			alpha = 1,
		},
		g.folder,
		{ shadow = false }
	)
	local gui = Instance.new("SurfaceGui")
	gui.Face = Enum.NormalId.Front
	gui.SizingMode = Enum.SurfaceGuiSizingMode.FixedSize
	gui.CanvasSize = Vector2.new(math.min(1000, w * 6), math.min(1000, w * 6) * h / w)
	gui.LightInfluence = 0.6
	gui.Parent = part
	return gui
end

-- 上から下げた看板。その場所の名前を書く。キャラの頭に重ならないよう、左右どちらかに寄せて使う
local function hang(g, text: string, w: number, at, back: string)
	local h = 19
	local x, y, z = at[1], at[2], at[3]
	put(
		g,
		{
			box("#fff6e4", { w + 4, h + 4, 3 }, at),
			box("#4b5872", { 1.4, 60, 1.4 }, { x - w * 0.36, y + h / 2 + 30, z }),
			box("#4b5872", { 1.4, 60, 1.4 }, { x + w * 0.36, y + h / 2 + 30, z }),
		}
	)
	local gui = sheet(g, w, h, { x, y, z + 1.7 }, { 0, 0, 0 })
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundColor3 = Shapes.hex(back)
	label.BorderSizePixel = 0
	label.Text = text
	label.TextColor3 = Color3.new(1, 1, 1)
	label.Font = Enum.Font.GothamBlack
	label.TextScaled = true
	label.Parent = gui
	local pad = Instance.new("UIPadding")
	pad.PaddingLeft, pad.PaddingRight, pad.PaddingTop, pad.PaddingBottom =
		UDim.new(0.06, 0), UDim.new(0.06, 0), UDim.new(0.14, 0), UDim.new(0.14, 0)
	pad.Parent = label
end

-- 屋内の床・壁・腰板。wide は、横長の画面でも端が見えない広さ
local function room(p, arg)
	local floor = arg.floor
	local line = arg.line
	local wall = arg.wall
	local low = arg.low
	local trim = arg.trim
	local tile = if arg.tile == nil then 40 else arg.tile
	local wide = 1500
	table.insert(p, box(floor, { wide, 4, 700 }, { 0, -2.2, 160 }))
	table.insert(p, box(wall, { wide, 360, 8 }, { 0, 180, -84 }))
	table.insert(p, box(low, { wide, 46, 3 }, { 0, 23, -79 }))
	table.insert(p, box(trim, { wide, 4, 5 }, { 0, 47, -78.5 }))
	table.insert(p, box(trim, { wide, 6, 5 }, { 0, 3, -78 }))
	for x = -720, 720, tile do
		table.insert(p, box(line, { 1, 0.5, 700 }, { x, 0, 160 }))
	end
end

-- 陰の板：片側（下）へ向かって濃くなる色を、壁や床に重ねる
local function fade(g, color: Color3, alpha: number, size, at, rot)
	local f = Instance.new("Frame")
	f.Size = UDim2.fromScale(1, 1)
	f.BorderSizePixel = 0
	f.BackgroundColor3 = color
	local k = Instance.new("UIGradient")
	k.Rotation = 90
	k.Transparency = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 1),
		NumberSequenceKeypoint.new(0.55, 1 - alpha * 0.3),
		NumberSequenceKeypoint.new(1, 1 - alpha),
	})
	k.Parent = f
	f.Parent = sheet(g, size[1], size[2], at, rot or { 0, 0, 0 })
end
-- 窓から差す光：格子の形の明るい板を、床と壁に重ねる
local function sunbeam(g, at, rot, scale: number)
	local base = CFrame.new(at[1], at[2], at[3]) * CFrame.Angles(rot[1], rot[2], rot[3])
	local list = {}
	for _, q in { { -1, -1 }, { 0, -1 }, { 1, -1 }, { -1, 1 }, { 0, 1 }, { 1, 1 } } do
		local p = box(
			"#fff0c4",
			{ 21 * scale, 30 * scale, 0.2 },
			{ (q[1] * 24 + q[2] * 7) * scale, q[2] * 17 * scale, 0 },
			{ 0, 0, -12 }
		)
		p.cf = base * p.cf
		table.insert(list, p)
	end
	put(g, list, { alpha = 0.86, material = Enum.Material.Neon, shadow = false })
end
-- 屋内の空気：壁の上と、壁と床の境目を暗くする
local function mood(g, color: Color3)
	fade(g, color, 0.5, { 1500, 150 }, { 0, 118, -76.8 }) -- 壁の下半分
	fade(g, color, 0.42, { 1500, 70 }, { 0, 0.6, -42 }, { math.pi / 2, math.pi, 0 })
end

local BUILD = {
	-- 結果画面の表彰台。どのステージの上にも置ける
	podium = function(g)
		local p, shiny = {}, {}
		table.insert(p, box("#d8343f", { 92, 16, 62 }, { 0, 8, 0 }, nil, 2))
		table.insert(p, box("#fff6e4", { 98, 4, 68 }, { 0, 18, 0 }, nil, 1.5))
		table.insert(p, box("#a3202c", { 112, 5, 80 }, { 0, 2.5, 0 }, nil, 1.5))
		for _, k in { -1, 1 } do
			table.insert(p, tube("#fff6e4", 2, 2.6, 66, { k * 74, 33, -20 }, nil, nil, 10))
			table.insert(shiny, ball("#ffd04a", { 4.4, 4.4, 4.4 }, { k * 74, 68, -20 }, nil, 12))
			for i = 0, 2 do
				table.insert(
					p,
					ball(
						({ "#ef5b50", "#ffd04a", "#4f9be6" })[(i + k + 1) % 3 + 1],
						{ 10, 12, 10 },
						{ k * (74 + (i - 1) * 9), 82 + (if i == 1 then 14 else 0), -20 + i * 2 },
						nil,
						16
					)
				) -- 風船
			end
		end
		table.insert(shiny, Shapes.star("#ffd04a", 7.5, { 0, 9, 31.6 }, nil, 2))
		put(g, p)
		put(g, shiny, { reflect = 0.06 })
	end,
	-- 校庭の売店：しま模様のひさし、カウンター、パンと牛乳
	stall = function(g)
		local p = {}
		local shiny, bulbs, glass = {}, {}, {}
		local back, front = -92, -46
		table.insert(p, box("#d99a5c", { 168, 96, 4 }, { 0, 48, back }))
		table.insert(p, box("#c07f45", { 4, 96, 46 }, { -82, 48, back + 23 }))
		table.insert(p, box("#c07f45", { 4, 96, 46 }, { 82, 48, back + 23 }))
		table.insert(p, box("#e9b878", { 172, 36, 8 }, { 0, 18, front }, nil, 1.5))
		table.insert(p, box("#fff1d6", { 180, 5, 18 }, { 0, 38, front + 1 }, nil, 1.5))
		for i = -4, 4 do
			table.insert(
				p,
				box(if i % 2 ~= 0 then "#d8343f" else "#fff6e4", { 15, 24, 1.5 }, { i * 18.6, 18, front + 5 }, nil, 0.6)
			)
		end
		for _, x in { -84, 84 } do
			table.insert(p, box("#8f5a38", { 6, 104, 6 }, { x, 52, front + 6 }, nil, 1.5))
		end
		for _, y in { 58, 80 } do
			table.insert(p, box("#8f5a38", { 160, 3, 14 }, { 0, y, back + 9 }))
		end
		for i = 0, 11 do
			-- ひさし
			local color = if i % 2 ~= 0 then "#fff6e4" else "#d8343f"
			local x = -88 + i * 16
			table.insert(p, box(color, { 16, 3, 66 }, { x, 107, -56 }, { 17, 0, 0 }))
			table.insert(p, tube(color, 8, 8, 3, { x, 97.5, -24 }, { 90, 0, 0 }))
			table.insert(p, box(color, { 16, 9, 3 }, { x, 101, -24.4 }))
		end
		-- 棚とカウンターの品物
		for i = 0, 8 do
			local x = -68 + i * 17
			table.insert(shiny, tube(({ "#ff8a3c", "#5fd18a", "#6fb4f0" })[i % 3 + 1], 4, 4, 11, { x, 87, back + 10 }))
			table.insert(shiny, tube("#ffffff", 2, 2.4, 4, { x, 94, back + 10 }))
			table.insert(
				p,
				box(
					({ "#ffd23f", "#ff9db0", "#a8e0c4", "#c9a4f2" })[i % 4 + 1],
					{ 11, 14, 7 },
					{ x, 66.5, back + 10 },
					{ 0, i * 23, 0 },
					1
				)
			)
		end
		for _, v in { { -70, 0 }, { -56, 2 }, { -63, -5 } } do
			local x = v[1]
			local z = v[2]
			table.insert(p, ball("#e2a04e", { 8, 5.4, 6 }, { x, 45, front + z }))
			table.insert(p, ball("#c97f33", { 6, 1.6, 2 }, { x, 49.6, front + z })) -- パン
		end
		for i = 0, 2 do
			-- 牛乳びん
			table.insert(shiny, tube("#ffffff", 3.6, 4, 11, { 50 + i * 10, 46, front - i % 2 * 4 }))
			table.insert(shiny, tube("#ffffff", 2.4, 3.4, 5, { 50 + i * 10, 53, front - i % 2 * 4 }))
			table.insert(shiny, tube("#3f7fd0", 2.8, 2.8, 2, { 50 + i * 10, 56, front - i % 2 * 4 }))
		end
		-- 手前の木箱と、のぼり
		table.insert(p, box("#c98f5c", { 30, 20, 24 }, { 64, 10, -14 }, { 0, -14, 0 }, 1))
		table.insert(p, box("#8f5a38", { 31, 3, 25 }, { 64, 6, -14 }, { 0, -14, 0 }))
		table.insert(p, box("#8f5a38", { 31, 3, 25 }, { 64, 15, -14 }, { 0, -14, 0 }))
		for i = 0, 6 do
			table.insert(
				shiny,
				ball(
					if i % 3 ~= 0 then "#ff5a45" else "#8fd05a",
					{ 5.4, 5.2, 5.4 },
					{ 54 + i % 4 * 6.6, 22 + (if i > 3 then 4 else 0), -19 + i % 2 * 9 }
				)
			)
		end
		-- 板の継ぎ目、豆電球のひも、値札、あめのびん、積んだ箱、黒板
		for x = -70, 70, 20 do
			table.insert(p, box("#b97b42", { 1, 92, 0.6 }, { x, 48, back + 2.3 }))
		end
		for y = 8, 34 - 1e-9, 9 do
			table.insert(p, box("#c99358", { 172, 0.8, 0.6 }, { 0, y, front + 4.2 }))
		end
		for i = 0, 12 do
			local k = (i + 0.5) / 13
			local y = 92 - math.sin(k * math.pi * 3) ^ 2 * 6
			table.insert(
				bulbs,
				ball(
					({ "#ffe58a", "#ffb3a0", "#b8ecff" })[i % 3 + 1],
					{ 2.1, 2.7, 2.1 },
					{ -84 + k * 168, y - 2.6, -26 },
					nil,
					10
				)
			)
			table.insert(p, tube("#4b3b46", 0.8, 0.8, 2, { -84 + k * 168, y, -26 }, nil, nil, 6))
			table.insert(
				p,
				box("#4b3b46", { 13.4, 0.5, 0.5 }, { -84 + k * 168, y + 1, -26 }, { 0, 0, math.cos(k * math.pi * 6) * -14 })
			)
		end
		for i = 0, 8 do
			table.insert(p, box("#ffffff", { 9, 5, 0.6 }, { -68 + i * 17, 57, back + 17 }, { -8, 0, i % 3 * 3 - 3 }))
			table.insert(p, box("#d8343f", { 5, 1, 0.4 }, { -68 + i * 17, 57, back + 17.6 }, { -8, 0, i % 3 * 3 - 3 }))
		end
		for i = 0, 2 do
			-- あめのびん
			local x = -36 + i * 15
			for k = 0, 10 do
				table.insert(
					shiny,
					ball(
						({ "#ff6b7d", "#ffd23f", "#6fd0a0", "#8fb4ff" })[(k + i) % 4 + 1],
						{ 2, 2, 2 },
						{ x + math.cos(k * 2.4) * 2.8, 42.6 + math.floor(k / 4) * 3.2, front + 1 + math.sin(k * 2.4) * 2.8 },
						nil,
						8
					)
				)
			end
			table.insert(glass, tube("#ffffff", 5.6, 5.6, 13, { x, 47, front + 1 }, nil, nil, 16))
			table.insert(
				shiny,
				tube(({ "#d8343f", "#3f7fd0", "#38b28a" })[i + 1], 5, 5, 2.6, { x, 54.6, front + 1 }, nil, nil, 16)
			)
		end
		table.insert(p, box("#d99a5c", { 30, 22, 26 }, { -104, 11, -30 }, { 0, 12, 0 }, 1.5))
		table.insert(p, box("#e9b878", { 25, 18, 22 }, { -102, 31, -31 }, { 0, -9, 0 }, 1.5))
		table.insert(p, box("#fff6e4", { 26, 5, 0.6 }, { -104 + 3, 12, -16.6 }, { 0, 12, 0 }))
		table.insert(p, box("#8f5a38", { 27, 36, 3 }, { 104, 20, -26 }, { -12, -16, 0 }, 1))
		table.insert(p, box("#2f5a4a", { 23, 31, 1 }, { 103.6, 20.4, -24.2 }, { -12, -16, 0 }))
		for i = 0, 3 do
			table.insert(
				p,
				box(
					({ "#ffe14d", "#ffffff", "#ffffff", "#ffb9c6" })[i + 1],
					{ if i ~= 0 then 15 - i * 2 else 12, 1.4, 0.5 },
					{ 103.2, 30 - i * 6, -25.4 + i * 1.3 },
					{ -12, -16, 0 }
				)
			)
		end
		put(g, bulbs, { material = Enum.Material.Neon })
		put(g, glass, { alpha = 0.72 })
		put(g, p)
		put(g, shiny, { reflect = 0.06 })
		fade(g, Color3.fromRGB(60, 24, 20), 0.62, { 168, 44 }, { 0, 76, back + 2.8 }, { 0, 0, math.pi }) -- ひさしの下の暗がり
		hang(g, Strings.T.signs.stall, 38, { 39, 97, -20 }, "#d8343f")
	end,
	-- 廊下の掲示板：コルクの板に、紙とシールの台紙が貼ってある
	board = function(g)
		local p = {}
		local shiny = {}
		room(p, { floor = "#d79f63", line = "#b97f47", wall = "#f4e6cb", low = "#8fb98a", trim = "#5f8f63", tile = 34 })
		table.insert(p, box("#8f5a38", { 186, 102, 6 }, { 0, 80, -78 }, nil, 1.5))
		table.insert(p, box("#c99a63", { 176, 92, 3 }, { 0, 80, -74.6 }))
		-- 貼り紙。中身は線と図形だけの落書き
		local function note(x, y, w, h, color, turn, mark)
			local z = -72.4
			table.insert(p, box(color, { w, h, 0.8 }, { x, y, z }, { 0, 0, turn }))
			if mark == "lines" then
				for i = 0, 3 do
					table.insert(
						p,
						box(
							"#9a8fa8",
							{ w * (if i == 3 then 0.4 else 0.7), 1.3, 0.6 },
							{ x - (if i == 3 then w * 0.15 else 0), y + h * 0.22 - i * h * 0.17, z + 0.6 },
							{ 0, 0, turn }
						)
					)
				end
			end
			if mark == "sun" then
				table.insert(p, tube("#ff8a3c", w * 0.22, w * 0.22, 0.8, { x, y, z + 0.6 }, { 90, 0, 0 }))
			end
			if mark == "face" then
				for _, k in { -1, 1 } do
					table.insert(p, tube(INK, 1.8, 1.8, 0.8, { x + k * w * 0.18, y + 2, z + 0.7 }, { 90, 0, 0 }))
					table.insert(p, box(INK, { w * 0.3, 1.4, 0.8 }, { x, y - h * 0.2, z + 0.7 }))
				end
			end
			table.insert(
				shiny,
				ball(
					({ "#d8343f", "#3f7fd0", "#ffd23f" })[math.abs(List.round(x)) % 3 + 1],
					{ 2.2, 2.2, 1.8 },
					{ x, y + h * 0.42, z + 1.4 },
					nil,
					10
				)
			)
		end

		note(-66, 98, 34, 42, "#ffffff", 4, "lines")
		note(-70, 52, 26, 24, "#ffe14d", -6, "face")
		note(-36, 56, 28, 34, "#ffb9c6", 3, "sun")
		note(66, 100, 34, 38, "#bfe3ff", -4, "sun")
		note(70, 57, 30, 32, "#ffffff", 5, "lines")
		note(38, 54, 26, 24, "#b8f0c4", -3, "face")
		-- シールの台紙：10段階のシールの並び
		table.insert(p, box("#fff6e4", { 58, 30, 0.9 }, { 0, 84, -72 }))
		for i = 0, 9 do
			table.insert(
				shiny,
				Shapes.star(
					if i < 6 then "#ffc21a" else "#d9cfbd",
					4.2,
					{ -21 + i % 5 * 10.6, 90 - math.floor(i / 5) * 12, -70.8 },
					nil,
					1
				)
			)
		end
		-- 両わき：消火器と、植木鉢
		table.insert(shiny, pill("#d8343f", 7, 20, { 100, 18, -62 }))
		table.insert(shiny, tube("#2b2233", 2.6, 2.6, 6, { 100, 37, -62 }))
		table.insert(shiny, box("#2b2233", { 12, 2.4, 3 }, { 103, 40, -62 }))
		table.insert(p, tube("#c9704a", 13, 9, 20, { -78, 10, -48 }))
		for i = 0, 8 do
			table.insert(
				p,
				ball(
					if i % 2 ~= 0 then "#569c49" else "#74bd5c",
					{ 5, 15, 3.6 },
					{ -78 + math.cos(i * 0.7) * 8, 32 + i % 3 * 4, -48 + math.sin(i * 0.7) * 8 },
					{ math.sin(i * 0.7) * 26, 0, -math.cos(i * 0.7) * 26 },
					10
				)
			)
		end
		-- 紙の輪かざり、時計、かさ立て、ベンチ
		for i = 0, 26 do
			table.insert(
				p,
				ring(
					({ "#ef5b50", "#ffd04a", "#5fc48a", "#6fa9ea" })[i % 4 + 1],
					3.2,
					0.9,
					{ -117 + i * 9, 141 - math.sin(i % 9 / 9 * math.pi) * 9, -73 },
					{ if i % 2 ~= 0 then 60 else 0, if i % 2 ~= 0 then 0 else 40, 0 }
				)
			)
		end
		table.insert(p, tube("#5f8f63", 17, 17, 5, { 146, 118, -78 }, { 90, 0, 0 }, nil, 32))
		table.insert(p, tube("#ffffff", 14.4, 14.4, 5, { 146, 118, -77 }, { 90, 0, 0 }, nil, 32))
		table.insert(p, box(INK, { 1.8, 10, 1 }, { 146, 122, -73.8 }))
		table.insert(p, box(INK, { 7.6, 1.8, 1 }, { 149.4, 118, -73.8 }))
		table.insert(p, box("#c5794a", { 70, 4, 20 }, { -150, 22, -52 }, nil, 1.5))
		table.insert(p, box("#4b5872", { 4, 20, 15 }, { -176, 10, -52 }))
		table.insert(p, box("#4b5872", { 4, 20, 15 }, { -124, 10, -52 }))
		table.insert(p, box("#ffd04a", { 20, 15, 11 }, { -140, 32, -52 }, { 0, 14, 0 }, 3))
		table.insert(p, ring("#e09a10", 5, 1, { -140, 40, -52 }, { 0, 14, 0 }))
		table.insert(p, tube("#7a8aa5", 9, 8, 22, { 128, 11, -58 }, nil, nil, 18))
		for n, c in { "#d8343f", "#3f7fd0", "#ffd23f" } do
			local k = n - 1
			table.insert(p, tube(c, 2.6, 1, 34, { 124 + k * 4, 26, -58 + k % 2 * 4 }, { k * 5 - 5, 0, k * -6 + 6 }, nil, 10))
			table.insert(p, ring("#8f5a38", 2.4, 0.7, { 125 + k * 3 + (k - 1) * 3, 45, -58 + k % 2 * 4 }, nil, nil, math.pi))
		end
		note(4, 116, 30, 18, "#ffffff", -2, "lines")
		note(-6, 48, 24, 18, "#bfe3ff", 4, "face")
		put(g, p)
		put(g, shiny, { reflect = 0.06 })
		mood(g, Color3.fromRGB(40, 46, 24))
		sunbeam(g, { 44, 106, -70.6 }, { 0, 0, 0 }, 1.25)
		sunbeam(g, { 62, 0.7, 6 }, { -math.pi / 2, 0, 0.35 }, 1.5)
		hang(g, Strings.T.signs.board, 42, { -38, 100, -40 }, "#2f6b4f")
	end,
	-- 更衣室：6体のロッカー。扉の帯は、それぞれのキャラの色
	locker = function(g)
		local p = {}
		local shiny = {}
		room(p, { floor = "#a9cbd6", line = "#8db4c2", wall = "#e8eef2", low = "#6f9fb4", trim = "#4b7a91" })
		for z = -60, 260 - 1e-9, 40 do
			table.insert(p, box("#8db4c2", { 1500, 0.5, 1 }, { 0, 0, z }))
		end
		local W = 33
		List.forEach(CHARACTER_IDS, function(id, i)
			local x = (i - 2.5) * (W + 1)
			local open = i == 4
			local z = -62
			if not open then
				table.insert(p, box("#3f8f9f", { W, 112, 30 }, { x, 58, z }, nil, 1))
				table.insert(p, box("#57abb9", { W - 4, 104, 2 }, { x, 58, z + 15.4 }, nil, 0.8))
				for k = 0, 3 do
					table.insert(p, box("#2f7280", { W - 15, 1.8, 1 }, { x, 101 - k * 4.4, z + 16.6 }))
				end
				table.insert(shiny, box("#f0f4f6", { 2.6, 11, 3 }, { x + W / 2 - 6, 60, z + 17.4 }, nil, 0.8))
			else
				-- 開いたロッカー：中に帽子と上着
				table.insert(p, box("#2f7280", { W, 112, 2 }, { x, 58, z - 14 }))
				table.insert(p, box("#3f8f9f", { 2, 112, 30 }, { x - W / 2 + 1, 58, z }))
				table.insert(p, box("#3f8f9f", { 2, 112, 30 }, { x + W / 2 - 1, 58, z }))
				table.insert(p, box("#3f8f9f", { W, 3, 30 }, { x, 112.5, z }))
				table.insert(p, box("#3f8f9f", { W, 3, 30 }, { x, 3, z }))
				table.insert(p, box("#3f8f9f", { W, 2, 28 }, { x, 86, z }))
				table.insert(p, box("#57abb9", { 2, 108, 30 }, { x + W / 2 + 6, 58, z + 28 }, { 0, 24, 0 }, 0.8))
				table.insert(p, ball("#ffd23f", { 9, 7, 9 }, { x, 91, z + 2 }))
				table.insert(p, box("#ffd23f", { 14, 1.6, 9 }, { x, 88.4, z + 10 }, nil, 0.6))
				table.insert(p, box("#d8343f", { 22, 34, 9 }, { x, 58, z + 1 }, nil, 3))
				table.insert(p, box("#fff6e4", { 22.4, 5, 9.4 }, { x, 58, z + 1 }, nil, 1))
				table.insert(p, tube("#e8eef2", 1, 1, W - 4, { x, 80, z + 1 }, { 0, 0, 90 }))
			end
			if not open then
				table.insert(p, box(PERSONA[id].color, { W - 4, 11, 1.4 }, { x, 77, z + 16.6 }))
			end
			table.insert(p, box(PERSONA[id].color, { W, 5, 31 }, { x, 117, z }, nil, 1))
		end)
		-- 手前のベンチと、たたんだタオル、バケツ
		table.insert(p, box("#d99a5c", { 44, 5, 20 }, { 74, 22, -14 }, { 0, -8, 0 }, 1.5))
		table.insert(p, box("#4b5872", { 4, 20, 16 }, { 58, 10, -16 }, { 0, -8, 0 }))
		table.insert(p, box("#4b5872", { 4, 20, 16 }, { 90, 10, -11 }, { 0, -8, 0 }))
		table.insert(p, box("#ffffff", { 18, 5, 13 }, { 68, 27, -14 }, { 0, -14, 0 }, 2))
		table.insert(p, box("#ff9db0", { 17, 4, 12 }, { 68, 31.4, -14 }, { 0, -6, 0 }, 1.8))
		table.insert(shiny, ball("#ff8a3c", { 10, 10, 10 }, { -72, 10, -26 }))
		table.insert(shiny, ring("#2b2233", 10, 0.5, { -72, 10, -26 }, { 0, 30, 0 }))
		table.insert(shiny, ring("#2b2233", 10, 0.5, { -72, 10, -26 }, { 90, 0, 0 }))
		-- 扉のシール、棚の上の荷物、時計、上ばき、かべの鏡
		for _, v in { { -92, 48, "#ffd23f" }, { -20, 44, "#ff9db0" }, { 12, 62, "#8fd05a" }, { 86, 50, "#ffffff" } } do
			local x = v[1]
			local y = v[2]
			local c = v[3]
			table.insert(shiny, Shapes.star(c, 4, { x, y, -45 }, nil, 0.8))
		end
		table.insert(p, box("#c5794a", { 26, 15, 18 }, { -86, 127, -62 }, { 0, 10, 0 }, 3))
		table.insert(p, box("#ffd04a", { 22, 18, 17 }, { -50, 128.5, -64 }, { 0, -14, 0 }, 1))
		table.insert(p, ball("#ffffff", { 8.4, 8.4, 8.4 }, { 20, 128, -60 }))
		table.insert(p, box("#6f9bff", { 30, 11, 18 }, { 88, 125, -62 }, { 0, 6, 0 }, 3))
		table.insert(p, tube("#4b7a91", 16, 16, 5, { 146, 122, -78 }, { 90, 0, 0 }, nil, 32))
		table.insert(p, tube("#ffffff", 13.4, 13.4, 5, { 146, 122, -77 }, { 90, 0, 0 }, nil, 32))
		table.insert(p, box(INK, { 1.8, 10, 1 }, { 146, 126, -73.8 }))
		table.insert(p, box(INK, { 7.6, 1.8, 1 }, { 149.4, 122, -73.8 }))
		for _, v in { { -52, -30, 20 }, { -43, -28, 8 } } do
			local x = v[1]
			local z = v[2]
			local r = v[3]
			table.insert(p, ball("#ffffff", { 4, 3.4, 7.4 }, { x, 3.4, z }, { 0, r, 0 }, 12))
			table.insert(p, ball("#d8343f", { 3.6, 2.4, 3 }, { x + math.sin(r / 57) * 4, 3.6, z + 4.4 }, { 0, r, 0 }, 10))
		end
		table.insert(p, box("#d99a5c", { 34, 82, 4 }, { -134, 62, -76 }, nil, 1.5))
		table.insert(shiny, box("#cfe9f4", { 28, 76, 2 }, { -134, 62, -73.6 }))
		for i = -3, 3 do
			table.insert(p, box("#c3d2db", { 2, 170, 2 }, { i * 190, 135, -79 }))
		end
		put(g, p)
		put(g, shiny, { reflect = 0.06 })
		mood(g, Color3.fromRGB(18, 44, 66))
		fade(g, Color3.fromRGB(16, 40, 60), 0.55, { 206, 30 }, { 0, 0.8, -32 }, { math.pi / 2, math.pi, 0 }) -- ロッカーの足元
		sunbeam(g, { 30, 0.7, 14 }, { -math.pi / 2, 0, 0.35 }, 1.6)
		hang(g, Strings.T.signs.locker, 42, { 47, 104, -36 }, "#d8343f")
	end,
}

-- 出すのは1つだけ。nil ならすべてしまう。at: キャラの足元 { x, z }
local function createPlaces(parent: Instance)
	local made = {}
	local now = nil
	return {
		show = function(name: string?, at)
			local key = if name then `{name}/{at.x}/{at.z}` else nil
			if key == now then
				return
			end
			if now then
				made[now].Parent = nil
			end
			now = key
			if not key then
				return
			end
			if not made[key] then
				local folder = Instance.new("Folder")
				folder.Name = name :: string
				BUILD[name]({ folder = folder, base = CFrame.new(at.x, 0, at.z) })
				made[key] = folder
			end
			made[key].Parent = parent
		end,
	}
end

return { PLACES = PLACES, createPlaces = createPlaces }
