-- 画面の部品。紙・テープ・ボタン・文字など、元の style.css の見た目を GUI の四角で作る。
-- 座標はすべて仮の画素（Kit.layout が実際の画面の大きさへ合わせる）。置き方は自分で計算するので、自動の並べ替えは使わない。
local Shapes = require("./Shapes")

local Kit = {}
local hex = Shapes.hex

Kit.INK, Kit.PAPER, Kit.CELL, Kit.DEEP = "#2b2233", "#fff8ea", "#f0e4cd", "#e4d5b8"
Kit.RED, Kit.GREEN, Kit.MARK, Kit.BUTTON = "#a3202c", "#1a6b3c", "#ffe14d", "#d3303b"

local FAMILY = "rbxasset://fonts/families/Nunito.json" -- 丸い書体。日本語は Roblox の標準の字になる
local FONT = Font.new(FAMILY, Enum.FontWeight.ExtraBold)
local PLAIN = Font.new(FAMILY, Enum.FontWeight.Bold)
local EM = 1.08 -- 元の font-size に掛けて TextSize にする

function Kit.color(c: any): Color3
	return if type(c) == "string" then hex(c) else c
end

-- 文字の幅の見積もり（1em = size）。本物の幅が分からなくても並べられるよう、少し広めに数える
local function advance(code: number): number
	if code >= 0x1F000 then
		return 1.25
	elseif code == 0xFE0F or code == 0x200D then
		return 0
	elseif code >= 0x2190 then
		return 1.02
	elseif code == 32 then
		return 0.3
	elseif code >= 65 and code <= 90 then
		return 0.7
	elseif code >= 97 and code <= 122 then
		return 0.56
	elseif code >= 48 and code <= 57 then
		return 0.6
	end
	return 0.42
end
function Kit.measure(str: string, size: number): number
	local w = 0
	for _, code in utf8.codes(str) do
		w += advance(code)
	end
	return w * size * EM
end
-- 折り返したときの行数。日本語は字ごと、英語は単語ごとに折り返す
function Kit.lines(str: string, size: number, wide: number): number
	local n = 0
	for _, row in string.split(str, "\n") do
		n += 1
		local x, word = 0, 0
		for _, code in utf8.codes(row) do
			local a = advance(code) * size * EM
			if code == 32 or code >= 0x2E80 then
				word = 0
			else
				word += a
			end
			if x + a > wide then
				n += 1
				x = if word < wide * 0.8 then word else 0
			end
			x += a
		end
	end
	return n
end
Kit.LEADING = 1.24

-- ---- 四角と文字

-- o: { w, h, color, alpha（不透明さ）, turn, ax, ay, z, clip, round, name, class }
function Kit.box(parent: Instance?, x: number, y: number, o: any): any
	local f = Instance.new(o.class or "Frame") :: any
	f.Name = o.name or "Box"
	f.BorderSizePixel = 0
	f.AnchorPoint = Vector2.new(o.ax or 0, o.ay or 0)
	f.Position = UDim2.fromOffset(x, y)
	f.Size = UDim2.fromOffset(o.w, o.h)
	f.BackgroundTransparency = if o.color then 1 - (o.alpha or 1) else 1
	if o.color then
		f.BackgroundColor3 = Kit.color(o.color)
	end
	f.Rotation = o.turn or 0
	f.ZIndex = o.z or 1
	f.ClipsDescendants = o.clip == true
	if o.round then
		Kit.round(f, o.round)
	end
	f.Parent = parent
	return f
end
function Kit.round(f: Instance, r: number)
	local c = Instance.new("UICorner")
	c.CornerRadius = if r >= 999 then UDim.new(1, 0) else UDim.new(0, r)
	c.Parent = f
	return f
end
function Kit.stroke(f: Instance, color: any, width: number, border: boolean?)
	local s = Instance.new("UIStroke")
	s.Color = Kit.color(color)
	s.Thickness = width
	s.LineJoinMode = if border then Enum.LineJoinMode.Miter else Enum.LineJoinMode.Round
	s.ApplyStrokeMode = if border then Enum.ApplyStrokeMode.Border else Enum.ApplyStrokeMode.Contextual
	s.Parent = f
	return s
end

-- o: { w, h, size, color, align = left|center|right, valign = top|middle, edge = 縁の色, wrap, plain, fit, z, turn, alpha, ax, ay }
-- fit: 幅に入らないときは、入るまで字を小さくする
function Kit.text(parent: Instance?, str: string, x: number, y: number, o: any): TextLabel
	local size = o.size
	if o.fit and not o.wrap then
		size = math.min(size, size * o.w / math.max(1, Kit.measure(str, size)))
	end
	local h = o.h or size * Kit.LEADING * (if o.wrap then Kit.lines(str, size, o.w) else 1)
	local t = Kit.box(
		parent,
		x,
		y,
		{ class = "TextLabel", w = o.w, h = h, z = o.z, turn = o.turn, ax = o.ax, ay = o.ay, name = "Text" }
	)
	t.FontFace = if o.plain then PLAIN else FONT
	t.Text = str
	t.TextSize = math.min(100, size * EM)
	t.TextColor3 = Kit.color(o.color or Kit.INK)
	t.TextTransparency = 1 - (o.alpha or 1)
	t.TextWrapped = o.wrap == true
	t.TextXAlignment = if o.align == "center"
		then Enum.TextXAlignment.Center
		elseif o.align == "right" then Enum.TextXAlignment.Right
		else Enum.TextXAlignment.Left
	t.TextYAlignment = if o.valign == "top" then Enum.TextYAlignment.Top else Enum.TextYAlignment.Center
	if o.edge then
		Kit.stroke(t, o.edge, math.max(1.5, size / 9))
	end
	return t
end

-- 斜めに切った板。細い横帯を少しずつずらして重ねる
export type Slab = { frame: Frame, set: (value: number) -> (), paint: (color: any) -> () }
function Kit.slab(parent: Instance?, x: number, y: number, w: number, h: number, color: any, slant: number, z: number?): Slab
	local holder = Kit.box(parent, x, y, { w = w, h = h, z = z, name = "Slab" })
	local n = math.max(2, math.ceil(h / 2.5))
	local rows = {}
	for i = 0, n - 1 do
		local shift = slant * (1 - 2 * (i + 0.5) / n)
		table.insert(
			rows,
			Kit.box(holder, shift, i * h / n, { w = w, h = h / n + (if i < n - 1 then 0.8 else 0), color = color })
		)
	end
	local last = 1
	return {
		frame = holder,
		-- 左から何割まで塗るか
		set = function(value: number)
			value = math.clamp(value, 0, 1)
			if math.abs(value - last) < 0.002 then
				return
			end
			last = value
			for _, r in rows do
				r.Size = UDim2.fromOffset(w * value, r.Size.Y.Offset)
			end
		end,
		paint = function(c: any)
			local c3 = Kit.color(c)
			if rows[1].BackgroundColor3 ~= c3 then
				for _, r in rows do
					r.BackgroundColor3 = c3
				end
			end
		end,
	}
end

-- ---- 画面の大きさ。仮の画素で W×H の板を、実際の画面いっぱいに広げる
-- o: { 幅, 高さ（基準）, 最小と最大の倍率 }
function Kit.layout(gui: Instance, o: any)
	local root = Kit.box(gui, 0, 0, { w = 100, h = 100, name = o.name, z = o.z })
	local scale = Instance.new("UIScale")
	scale.Parent = root
	local at = { root = root, W = 960, H = 540, scale = 1, full = 960, tall = 540, left = 0 }
	-- left, right: 端末の角や切り欠きに隠れる幅
	function at.resize(w: number, h: number, left: number?, right: number?)
		left, right = left or 0, right or 0
		at.full, at.tall, at.left = w, h, left
		w -= left + right
		local k = math.clamp(math.min(w / o.w, h / o.h), o.min, o.max)
		at.scale, at.W, at.H = k, w / k, h / k
		scale.Scale = k
		root.Position = UDim2.fromOffset(left, 0)
		root.Size = UDim2.fromOffset(at.W, at.H)
	end
	-- 画面の中の割合（0〜1）を、板の上の位置にする
	function at.point(p)
		return { x = (p.x * at.full - at.left) / at.scale, y = p.y * at.tall / at.scale, front = p.front }
	end
	-- 板の上の四角を、画面の中の割合にする
	function at.window(x: number, y: number, w: number, h: number)
		local k = at.scale
		return { x = (x * k + at.left) / at.full, y = y * k / at.tall, w = w * k / at.full, h = h * k / at.tall }
	end
	return at
end

-- 親をたどって、板の中での位置を求める（スクロールの分も引く）。回転は無視する
function Kit.rect(f: GuiObject, root: Instance): (number, number, number, number)
	local w, h = f.Size.X.Offset, f.Size.Y.Offset
	local x, y = 0, 0
	local at: any = f
	while at and at ~= root and at:IsA("GuiObject") do
		x += at.Position.X.Offset - at.AnchorPoint.X * at.Size.X.Offset
		y += at.Position.Y.Offset - at.AnchorPoint.Y * at.Size.Y.Offset
		at = at.Parent
		if at and at ~= root and at:IsA("ScrollingFrame") then
			x -= at.CanvasPosition.X
			y -= at.CanvasPosition.Y
		end
	end
	return x, y, w, h
end

-- ---- 紙

local TAPE = "#f4d684"
function Kit.tape(parent: Instance, x: number, y: number, w: number, h: number, turn: number, color: any?)
	local t = Kit.box(
		parent,
		x,
		y,
		{ w = w, h = h, color = color or TAPE, alpha = 0.85, turn = turn, ax = 0.5, ay = 0.5, z = 9, name = "Tape" }
	)
	for _, k in { 0, 1 } do
		Kit.box(t, k * (w - 2), 0, { w = 2, h = h, color = "#ffffff", alpha = 0.28 })
	end
	return t
end
function Kit.pin(parent: Instance, x: number, y: number, color: string, dark: string, size: number?)
	local s = size or 19
	Kit.box(parent, x + 2, y + 5, { w = s, h = s, color = "#2b1432", alpha = 0.35, round = 999, ax = 0.5, ay = 0.5, z = 8 })
	local p = Kit.box(parent, x, y, { w = s, h = s, color = dark, round = 999, ax = 0.5, ay = 0.5, z = 9, name = "Pin" })
	Kit.box(p, s * 0.45, s * 0.43, { w = s * 0.74, h = s * 0.74, color = color, round = 999, ax = 0.5, ay = 0.5 })
	Kit.box(
		p,
		s * 0.35,
		s * 0.3,
		{ w = s * 0.26, h = s * 0.26, color = "#ffffff", alpha = 0.75, round = 999, ax = 0.5, ay = 0.5 }
	)
end
-- 紙の罫線。gap ごとに引く
function Kit.rule(f: any, gap: number, color: any, alpha: number, across: boolean?)
	local w, h = f.Size.X.Offset, f.Size.Y.Offset
	for y = gap, h - 1, gap do
		Kit.box(f, 0, y, { w = w, h = 1, color = color, alpha = alpha, z = 0 })
	end
	if across then
		for x = gap, w - 1, gap do
			Kit.box(f, x, 0, { w = 1, h = h, color = color, alpha = alpha, z = 0 })
		end
	end
end
-- しま模様の縁
function Kit.stripes(f: any, y: number, h: number, a: string, b: string, step: number)
	local w = f.Size.X.Offset
	Kit.box(f, 0, y, { w = w, h = h, color = b, z = 0 })
	for x = 0, w - 1, step * 2 do
		Kit.box(f, x, y, { w = math.min(step, w - x), h = h, color = a, z = 0 })
	end
end

-- 影の付いた紙。戻り値は紙と、影も含めた入れ物。傾きは入れ物に付く
-- o: { w, h, color, turn, flat（影なし）, clip, ax, ay, z }
function Kit.paper(parent: Instance?, x: number, y: number, o: any): (any, any)
	local holder =
		Kit.box(parent, x, y, { w = o.w, h = o.h, turn = o.turn, ax = o.ax, ay = o.ay, z = o.z, name = o.name or "Paper" })
	if not o.flat then
		Kit.box(holder, 4, 7, { w = o.w - 8, h = o.h, color = "#2b1432", alpha = 0.2 })
		Kit.box(holder, 1, 3, { w = o.w - 2, h = o.h, color = "#2b1432", alpha = 0.22 })
	end
	local f = Kit.box(holder, 0, 0, { w = o.w, h = o.h, color = o.color or Kit.PAPER, clip = o.clip, z = 2, name = "Sheet" })
	return f, holder
end

-- 縦に積む欄。中身を先に並べてから、合計の高さを使う
function Kit.stack(parent: any, x: number, y: number, w: number, gap: number)
	local s = { y = y, w = w }
	function s.gap(n: number)
		s.y += n
	end
	function s.text(str: string, o: any): any
		o.w = o.w or w
		local t = Kit.text(parent, str, x + (o.dx or 0), s.y, o)
		s.y += t.Size.Y.Offset + gap
		return t
	end
	function s.room(h: number): number
		local at = s.y
		s.y += h + gap
		return at
	end
	return s
end

-- 細長い中身を送れる欄
function Kit.scroll(parent: any, x: number, y: number, w: number, h: number, tall: number)
	local f = Kit.box(parent, x, y, { class = "ScrollingFrame", w = w, h = h, clip = true, name = "Leaf" })
	f.CanvasSize = UDim2.fromOffset(0, tall)
	f.ScrollBarThickness = if tall > h + 1 then 6 else 0
	f.ScrollBarImageColor3 = hex("#8a7a86")
	f.ScrollingDirection = Enum.ScrollingDirection.Y
	f.ScrollingEnabled = tall > h + 1
	f.ElasticBehavior = Enum.ElasticBehavior.Never
	return f
end

-- ---- 動き。毎コマ Kit.step を呼ぶ

local moves = {}
-- fn(k): k は 0〜1。終わったら done を呼ぶ
function Kit.animate(time: number, fn: (number) -> (), done: (() -> ())?, delay: number?)
	table.insert(moves, { age = -(delay or 0), time = time, fn = fn, done = done })
	fn(0)
end
-- 画面を作り直すとき、前の画面の動きを打ち切る
function Kit.stop()
	table.clear(moves)
end
function Kit.step(dt: number)
	for _, m in table.clone(moves) do
		m.age += dt
		if m.age >= m.time then
			table.remove(moves, table.find(moves, m))
			m.fn(1)
			if m.done then
				m.done()
			end
		elseif m.age > 0 then
			m.fn(m.age / m.time)
		end
	end
end
-- cubic-bezier(.2, 1.5, .5, 1) に近い、行き過ぎて戻る動き
function Kit.spring(k: number): number
	local s = 1.7
	local t = k - 1
	return t * t * ((s + 1) * t + s) + 1
end

-- ---- ボタンと選択位置（元の画面と同じく、矢印キーとコントローラーで、押した向きの一番近いボタンへ動く）

local Pages = {}
Pages.__index = Pages
function Kit.page(root: any)
	return setmetatable({ root = root, buttons = {}, focus = nil, ringed = false }, Pages)
end

-- o: { id, w, h, text, size, color, ink, turn, area, press, disabled, hover（指したときの色）, flat, plain（影なし）, align, float }
-- 戻り値の sheet に、好きな物を重ねられる
function Pages:button(parent: any, x: number, y: number, o: any)
	local color = if o.disabled then "#ddd1bb" else o.color or Kit.PAPER
	local sheet, holder =
		Kit.paper(parent, x, y, { w = o.w, h = o.h, color = color, turn = o.turn, flat = o.flat, name = o.id, z = o.z })
	local label
	if o.text then
		local pad = o.pad or 8
		label = Kit.text(sheet, o.text, pad, 0, {
			w = o.w - pad * 2,
			h = o.h,
			size = o.size or 17,
			color = if o.disabled then Kit.INK else o.ink or Kit.INK,
			align = o.align or "center",
			fit = true,
			z = 3,
		})
	end
	local hit = Kit.box(holder, 0, 0, { class = "TextButton", w = o.w, h = o.h, z = 20, name = "Hit" })
	hit.Text = ""
	hit.AutoButtonColor = false
	hit.Selectable = false
	local zoom = Instance.new("UIScale")
	zoom.Parent = sheet
	local b = {
		id = o.id,
		holder = holder,
		sheet = sheet,
		label = label,
		area = o.area,
		disabled = o.disabled == true,
		turn = o.turn or 0,
	}
	local base = Kit.color(color)
	function b.press()
		if not b.disabled and o.press then
			self.focus = b.id
			o.press()
		end
	end
	function b.hover(on: boolean)
		if b.disabled then
			return
		end
		sheet.BackgroundColor3 = if on then Kit.color(o.hover or "#fff0b8") else base
		if not o.flat then
			holder.Rotation = b.turn + (if on then -1 else 0)
			zoom.Scale = if on then 1.03 else 1
		end
		if on and o.enter then
			o.enter()
		end
	end
	hit.Activated:Connect(b.press)
	hit.MouseEnter:Connect(function()
		b.hover(true)
	end)
	hit.MouseLeave:Connect(function()
		b.hover(false)
	end)
	table.insert(self.buttons, b)
	return b
end
-- 選んでいる物：蛍光ペンの黄色と、左（または上）の赤い線
function Kit.marked(sheet: any, top: boolean?)
	local w, h = sheet.Size.X.Offset, sheet.Size.Y.Offset
	Kit.box(sheet, 0, 0, { w = if top then w else 6, h = if top then 6 else h, color = Kit.BUTTON, z = 2 })
end

function Pages:find(id: any)
	for _, b in self.buttons do
		if b.id == id then
			return b
		end
	end
	return nil
end
function Pages:clear()
	self.buttons = {}
	if self.ring then
		self.ring:Destroy()
		self.ring = nil
	end
end
-- 選択位置の枠。キーボードかコントローラーを使っているときだけ見せる
function Pages:show(on: boolean?)
	if on ~= nil then
		self.ringed = on
	end
	if self.ring then
		self.ring:Destroy()
		self.ring = nil
	end
	local b = self:find(self.focus)
	if not b or not self.ringed then
		return
	end
	local w, h = b.holder.Size.X.Offset, b.holder.Size.Y.Offset
	local ring = Kit.box(b.holder, 0, 0, { w = w, h = h, z = 15, name = "Ring" })
	Kit.stroke(Kit.box(ring, -1, -1, { w = w + 2, h = h + 2 }), Kit.INK, 3, true)
	Kit.stroke(Kit.box(ring, -4, -4, { w = w + 8, h = h + 8 }), "#ffd21a", 3, true)
	self.ring = ring
end
function Pages:select(id: any)
	local b = self:find(id)
	if not b then
		return
	end
	self.focus = id
	-- 送れる欄の中なら、見える所まで送る
	local box: any = b.holder.Parent
	while box and box ~= self.root and not box:IsA("ScrollingFrame") do
		box = box.Parent
	end
	if box and box ~= self.root then
		local _, y, _, h = Kit.rect(b.holder, box)
		local top, tall = box.CanvasPosition.Y, box.Size.Y.Offset
		if y < top + 8 then
			box.CanvasPosition = Vector2.new(0, math.max(0, y - 8))
		elseif y + h > top + tall - 8 then
			box.CanvasPosition = Vector2.new(0, y + h - tall + 8)
		end
	end
	self:show()
	if b.enter then
		b.enter()
	end
end
function Pages:press()
	local b = self:find(self.focus)
	if b then
		b.press()
	else
		self:move(0, 1)
	end
end
function Pages:move(dx: number, dy: number)
	local from = self:find(self.focus)
	if not from then
		for _, b in self.buttons do
			if not b.disabled then
				self:select(b.id)
				return
			end
		end
		return
	end
	local function mid(b)
		local x, y, w, h = Kit.rect(b.holder, self.root)
		return x + w / 2, y + h / 2
	end
	local x, y = mid(from)
	local best, cost = nil, math.huge
	for _, b in self.buttons do
		if b == from or b.disabled then
			continue
		end
		local bx, by = mid(b)
		local along = (bx - x) * dx + (by - y) * dy
		local side = math.abs((bx - x) * dy) + math.abs((by - y) * dx)
		if along < 14 then
			continue -- 漂うボタンの上下のずれは、別の段とみなさない
		end
		-- 左右キーは、同じ段の隣か、一覧と説明の間だけを動く。導線へは上キーで移る
		if dx ~= 0 and from.area then
			if b.area == from.area then
				if side > 30 then
					continue
				end
			elseif b.area == "header" or from.area == "header" then
				continue
			end
		end
		local far = along + side * 0.6 + (if dx ~= 0 and side > 30 then 5000 else 0)
		if far < cost then
			best, cost = b, far
		end
	end
	if best then
		self:select(best.id)
	end
end

-- ---- 紙の差し替え：書き直す直前の紙を上に重ね、それだけをめくって捨てる（元の paper.js）
-- turn: 冊子のページをめくる / lift: 画鋲で留めた紙を上へめくる / slip: 札を抜き取る。way: 1なら次へ、-1なら前へ
function Kit.flyAway(copy: any, kind: string, way: number)
	local x, y = copy.Position.X.Offset, copy.Position.Y.Offset
	local w, h = copy.Size.X.Offset, copy.Size.Y.Offset
	local turn = copy.Rotation
	for _, o in copy:GetDescendants() do
		if o:IsA("TextButton") then
			o:Destroy()
		end
	end
	copy.ZIndex = 30
	local function gone()
		copy:Destroy()
	end
	if kind == "turn" then
		copy.ClipsDescendants = true
		Kit.animate(0.3, function(k)
			local left = 1 - k * k
			copy.Size = UDim2.fromOffset(w * left, h)
			copy.Position = UDim2.fromOffset(if way > 0 then x else x + w * (1 - left), y)
		end, gone)
	elseif kind == "lift" then
		copy.ClipsDescendants = true
		Kit.animate(0.3, function(k)
			copy.Size = UDim2.fromOffset(w, h * (1 - k * k))
		end, gone)
	else
		Kit.animate(0.26, function(k)
			local e = k * k
			copy.Position = UDim2.fromOffset(x + way * 36 * e, y + (h * 0.62 + 260) * e)
			copy.Rotation = turn + way * 9 * e
		end, gone)
	end
end

return Kit
