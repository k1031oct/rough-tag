-- 表情。目は左右1枚ずつ、口は鼻先に1枚、頭に貼り付く小さな板へ描く（元の textures.js の EYES と MOUTHS）。
local Ink = require("./Ink")
local Scene = require("./Scene")

local Face = {}
Face.MOODS = { "normal", "foul", "dizzy", "scared", "happy", "angry" }
local RX, RY = 18, 16.4 -- 頭の玉の大きさ
local INK = "#241c2e"
local oval, curve, rect = Ink.oval, Ink.curve, Ink.rect

-- 目に映る空の光。両目とも同じ側（左上）に入れる
local function shine(c, s: number, y: number)
	oval(c, -0.7 * s, y - 1 * s, 0.85 * s, 0.95 * s, "#ffffff")
	oval(c, 0.8 * s, y + 0.9 * s, 0.38 * s, 0.4 * s, "#ffffff", 0.75)
end
-- 線分。k: 右目 1 / 左目 -1（x は外側が正）
local function arc(c, k: number, points: { number }, width: number, color, alpha: number?)
	local p = table.clone(points)
	for i = 1, #p, 2 do
		p[i] *= k
	end
	curve(c, p, width, color, alpha)
end
-- まぶたの線（x=-8 で y0、x=8 で y1）より下だけを残した楕円。縦の細い帯で塗る
local function under(c, k: number, x: number, y: number, rx: number, ry: number, color, y0: number, y1: number)
	local n = math.ceil(rx * 2.4)
	local w = rx * 2 / n
	for i = 0, n - 1 do
		local dx = -rx + (i + 0.5) * w
		local half = ry * math.sqrt(1 - (dx / rx) ^ 2)
		local top = math.max(y - half, y0 + (y1 - y0) * (x + dx + 8) / 16)
		local bottom = y + half
		if bottom > top then
			rect(c, k * (x + dx), (top + bottom) / 2, w * 1.15, bottom - top, color)
		end
	end
end

local EYES = {}
function EYES.normal(c, k, o)
	if o.calm == "dot" then
		oval(c, 0, 0, 2.5, 3, o.line)
		oval(c, 0.2 * k, 1.2, 1.7, 1.3, "#966eaa", 0.35)
		shine(c, 1, 0)
	elseif o.calm == "line" then
		arc(c, k, { -4, -0.4, 0, 2.2, 4, 0.2 }, 1.9, o.line)
	else
		under(c, k, 0, 0, 4.7, 4.5, "#ffffff", -1.2, 0.4)
		under(c, k, -0.2, 0.9, 2.3, 2.7, INK, -1.2, 0.4)
		shine(c, 0.7, 0.9)
		arc(c, k, { -4.9, -0.9, 5.1, 0.1 }, 1.8, o.line)
	end
	if o.brow then
		arc(c, k, { -3, -6.2, 0, -7, 3.4, -5.8 }, 1.7, o.brow)
	end
end
-- 悪い顔：重いまぶたの半目。全キャラ共通の記号
function EYES.foul(c, k, o)
	under(c, k, 0, 0.6, 5.8, 5.2, "#ffffff", 1.2, -2.4)
	under(c, k, -1.4, 1.4, 2.7, 3, INK, 1.2, -2.4)
	oval(c, -0.6 * k, 0.9, 0.8, 0.8, "#ffffff")
	arc(c, k, { -6.2, 1, 6.4, -2.6 }, 2.6, o.line)
	arc(c, k, { -5.6, -3.6, 6, -7.2 }, 1.7, o.line)
end
function EYES.dizzy(c, k, o)
	if o.white then
		oval(c, 0, 0, 6.2, 6.4, "#ffffff")
	end
	local p = {}
	for a = 0, 15.4, 0.7 do
		table.insert(p, math.cos(a * k) * a * 0.36)
		table.insert(p, math.sin(a) * a * 0.36)
	end
	curve(c, p, 1.5, INK)
end
function EYES.scared(c, k, o)
	oval(c, 0, 0, 5.8, 7, if o.white then "#ffffff" else INK)
	oval(c, 0, 0, 5, 6.2, "#ffffff")
	oval(c, 0, 0.6, 1.7, 2, INK)
	arc(c, k, { -4.6, -10, 0, -9.4, 5.2, -7 }, 1.6, o.line)
end
function EYES.happy(c, k, o)
	arc(c, k, { -4.6, 2, 0, -7.6, 4.6, 2 }, 2.4, o.line)
end
function EYES.angry(c, k)
	oval(c, 0, 0.8, 4, 4.4, INK)
	oval(c, 0.6 * k, -0.4, 1.2, 1.2, "#ff5a45")
	arc(c, k, { -6.4, -2.6, 6.6, -8.4 }, 3.4, "#1d4a36")
end

local MOUTHS = {}
function MOUTHS.normal(c, kind)
	if kind == "o" then
		oval(c, 0, 0.42, 0.13, 0.15, "#8c2a3e")
	elseif kind == "flat" then
		curve(c, { -0.2, 0.4, 0.2, 0.42 }, 0.09, INK)
	elseif kind == "frown" then
		curve(c, { -0.24, 0.5, 0, 0.3, 0.24, 0.5 }, 0.09, INK)
	else
		curve(c, { -0.28, 0.32, -0.14, 0.52, 0, 0.34 }, 0.085, INK)
		curve(c, { 0, 0.34, 0.14, 0.52, 0.28, 0.32 }, 0.085, INK)
	end
end
MOUTHS.angry = MOUTHS.normal
-- ニヤリ：片側へつり上がった大きな口と歯
function MOUTHS.foul(c)
	Ink.blob(
		c,
		{ -0.7, 0.16 },
		{ { 0, 0.5, 0.86, -0.16 }, { 0.56, 0.94, -0.06, 0.8 }, { -0.5, 0.68, -0.7, 0.16 } },
		"#ffffff",
		INK,
		0.1
	)
	for _, t in { { -0.3, 0.36, 0.72 }, { 0.02, 0.38, 0.82 }, { 0.34, 0.28, 0.76 }, { 0.62, 0.08, 0.5 } } do
		curve(c, { t[1], t[2], t[1], t[3] }, 0.05, INK)
	end
end
function MOUTHS.dizzy(c)
	curve(c, { -0.44, 0.5, -0.22, 0.34, 0, 0.5, 0.22, 0.34, 0.44, 0.5 }, 0.09, INK)
end
function MOUTHS.scared(c)
	local path = {}
	for i = 0, 4 do
		table.insert(path, { -0.46 + i * 0.23, if i % 2 ~= 0 then 0.22 else 0.32 })
	end
	for i = 0, 4 do
		table.insert(path, { 0.46 - i * 0.23, if i % 2 ~= 0 then 0.62 else 0.72 })
	end
	Ink.blob(c, { -0.46, 0.7 }, path, "#7a2438", INK, 0.09)
end
function MOUTHS.happy(c)
	Ink.blob(
		c,
		{ -0.6, 0.22 },
		{ { 0, 0.4, 0.6, 0.22 }, { 0.42, 0.96, 0, 0.96 }, { -0.42, 0.96, -0.6, 0.22 } },
		"#8c2a3e",
		INK,
		0.09
	)
	oval(c, 0, 0.78, 0.26, 0.13, "#ff8fa0")
end

local function board(group, cf: CFrame, w: number, h: number, unit: number, folder: Instance): SurfaceGui
	local part = Instance.new("Part")
	part.Anchored, part.CanCollide, part.CanTouch, part.CanQuery, part.CastShadow = true, false, false, false, false
	part.Transparency = 1
	part.Size = Vector3.new(w, h, 0.2) * Scene.U
	part.Parent = folder
	local gui = Instance.new("SurfaceGui")
	gui.Face = Enum.NormalId.Front
	gui.SizingMode = Enum.SurfaceGuiSizingMode.FixedSize
	gui.CanvasSize = Vector2.new(w * unit, h * unit)
	gui.LightInfluence = 0.85
	gui.MaxDistance = 400
	gui.Parent = part
	Scene.hold(group, part, cf, Vector3.new(w, h, 0.2))
	return gui
end
-- 玉の表面の点に、外向きの板を置く向き
local function tangent(rx: number, ry: number, rz: number, around: number, down: number, out: number): CFrame
	local p = Vector3.new(math.sin(around) * math.cos(down) * rx, -math.sin(down) * ry, math.cos(around) * math.cos(down) * rz)
	local n = Vector3.new(p.X / (rx * rx), p.Y / (ry * ry), p.Z / (rz * rz)).Unit
	return CFrame.lookAt(p + n * out, p + n * (out + 10))
end

-- look: { white: 白目を敷く, line: 線の色, brow: 眉の色, beak: くちばし, calm, mouth, eyeX, eyeY }
-- 戻り値：表情を切り替える関数
function Face.attach(head, look, push: number, muzzle: any?, folder: Instance): (string) -> ()
	local sheets: { [string]: { Frame } } = {}
	local function sheet(gui: SurfaceGui, mood: string): Frame
		local f = Instance.new("Frame")
		f.Name = mood
		f.BackgroundTransparency = 1
		f.Position = UDim2.fromOffset(0, 0)
		f.Size = UDim2.fromScale(1, 1)
		f.Visible = false
		f.Parent = gui
		sheets[mood] = sheets[mood] or {}
		table.insert(sheets[mood], f)
		return f
	end
	local rx, ry, rz = RX * (1 + (push - 1) * 0.6), RY * 1.03, RY * push
	local W, UNIT = 21, 12
	for _, k in { 1, -1 } do
		local ex, ey = look.eyeX or 8.8, look.eyeY or 0.4
		local gui = board(head, tangent(rx, ry, rz, ex * k / RX, ey / RY, 0.35), W, W, UNIT, folder)
		for _, mood in Face.MOODS do
			local f = sheet(gui, mood)
			local size = if mood == "foul" then 1.28 else 1 -- 悪い顔だけ、目がかっと大きくなる
			local pen = Ink.pen(f, UNIT * size, W * UNIT / 2, W * UNIT / 2)
			EYES[mood](pen, k, look)
			local c = Ink.pen(f, UNIT, W * UNIT / 2, W * UNIT / 2, 40)
			if mood == "normal" and not look.beak then
				oval(c, 5.2 * k, 5, 2.7, 1.6, "#ff7882", 0.4)
			elseif mood == "happy" then
				oval(c, 4.6 * k, 3.2, 2.8, 1.7, "#ff6e82", 0.6)
			end
			if look.beak and mood == "foul" then
				curve(c, { -3.8 * k, 6, 1.2 * k, 6.6, 2.6 * k, 1.4 }, 1.5, look.line)
			elseif look.beak and mood == "happy" then
				curve(c, { -3.8 * k, 4.6, -0.8 * k, 5.6, 0.2 * k, 2.2 }, 1.3, look.line)
			end
			if mood == "scared" and k == 1 then
				oval(c, 5.8, -5.8, 1.6, 2.4, "#8fd4ff")
			end
		end
	end
	if muzzle then
		local size, at = muzzle[1], muzzle[2]
		local mx, my, mz = size[1] * 1.05, size[2] * 1.05, size[3] * 1.05
		local cf = CFrame.new(at[1], at[2], at[3]) * tangent(mx, my, mz, 0, 0.36, 0.3)
		local unit = 60
		local w, h = 2.1, 1.7
		-- 幅 1 が、鼻先の玉の横幅のほぼ端になる
		local gui = board(head, cf, w * mx * 0.95, h * my * 0.86, unit * w / (w * mx * 0.95), folder)
		gui.CanvasSize = Vector2.new(w * unit, h * unit)
		for _, mood in Face.MOODS do
			local f = sheet(gui, mood)
			MOUTHS[mood](
				Ink.pen(f, unit * (if mood == "foul" then 1.12 else 1), w * unit / 2, h * unit / 2 - 0.42 * unit),
				look.mouth
			)
		end
	end
	local now: string? = nil
	return function(mood: string)
		if mood == now or not sheets[mood] then
			return
		end
		for _, f in (now and sheets[now]) or {} do
			f.Visible = false
		end
		now = mood
		for _, f in sheets[mood] do
			f.Visible = true
		end
	end
end
return Face
