-- 題名のロゴ。紙をはさみで切ったような文字を、線の並びから組み立てる（元の logo.js）。
-- 「o」は顔になっていて、悪だくみの間だけ悪い顔に替わる。
local Ink = require("./Ink")
local Kit = require("./Kit")

local INK, YELLOW, RED = "#2b2233", "#ffe14d", "#e0303d"

-- 線：{太さ, x, y, x, y, ...}。文字は 100×100 の枠に置く（y は下向き）。wide: 次の文字までの幅
local GLYPHS = {
	R = {
		wide = 88,
		lines = { { 25, 14, -2, 17, 103 }, { 22, 12, 9, 56, 11, 69, 32, 54, 55, 16, 58 }, { 24, 42, 54, 77, 103 } },
	},
	U = { wide = 98, lines = { { 25, 12, -4, 15, 68, 34, 92, 64, 89, 80, 66, 83, -5 } } },
	G = { wide = 100, lines = { { 24, 86, 14, 44, 7, 14, 32, 14, 70, 40, 94, 82, 87, 82, 53, 50, 55 } } },
	H = { wide = 96, lines = { { 25, 13, -4, 16, 104 }, { 25, 78, -6, 80, 102 }, { 22, 16, 53, 78, 47 } } },
	T = { wide = 88, lines = { { 25, -2, 12, 94, 5 }, { 26, 46, 10, 49, 104 } } },
	a = { wide = 90, lines = { { 21, 70, 40, 34, 36, 13, 60, 25, 90, 68, 80 }, { 23, 71, 28, 74, 104 } } },
	g = {
		wide = 88,
		lines = { { 21, 70, 38, 34, 35, 14, 56, 24, 84, 68, 76 }, { 23, 71, 26, 69, 104, 48, 122, 10, 114 } },
	},
	r = { wide = 66, lines = { { 23, 15, 27, 18, 102 }, { 21, 18, 54, 38, 38, 62, 37 } } },
	u = { wide = 86, lines = { { 22, 13, 28, 16, 74, 32, 91, 66, 82 }, { 23, 69, 25, 71, 103 } } },
	h = { wide = 88, lines = { { 24, 14, -8, 18, 102 }, { 22, 20, 56, 44, 38, 65, 48, 69, 103 } } },
	["鬼"] = {
		wide = 112,
		horns = true,
		lines = {
			{ 13, 50, 0, 44, 16 },
			{ 12, 17, 13, 21, 66 },
			{ 12, 12, 18, 88, 15, 82, 66 },
			{ 10, 50, 17, 50, 62 },
			{ 10, 20, 40, 82, 38 },
			{ 12, 19, 62, 84, 61 },
			{ 13, 39, 62, 34, 84, 4, 106 },
			{ 13, 57, 62, 57, 94, 68, 105, 112, 103 },
			{ 8, 82, 66, 74, 81 },
			{ 8, 71, 82, 94, 80 },
			{ 8, 87, 71, 98, 89 },
		},
	},
	["こ"] = { wide = 102, lines = { { 19, 14, 18, 48, 13, 86, 21 }, { 20, 19, 56, 17, 82, 42, 96, 92, 90 } } },
	["ご"] = {
		wide = 112,
		lines = {
			{ 19, 10, 20, 44, 16, 78, 24 },
			{ 20, 17, 57, 15, 83, 40, 97, 92, 90 },
			{ 11, 84, -8, 93, 12 },
			{ 11, 101, -14, 110, 5 },
		},
	},
	["っ"] = { wide = 98, lines = { { 19, 4, 54, 48, 40, 82, 50, 86, 74, 64, 94, 30, 101 } } },
	o = {
		wide = 104,
		at = { 51, 64 },
		size = 1,
		edge = { 50, 24, 84, 31, 100, 62, 86, 95, 49, 105, 14, 97, 0, 64, 15, 34 },
	},
	O = {
		wide = 112,
		at = { 54, 50 },
		size = 1.16,
		edge = { 52, -8, 92, 6, 109, 49, 95, 92, 53, 108, 12, 95, -2, 51, 11, 10 },
	},
}
local TILT = { -5, 4, -3, 5, -4 }
local DROP = { 3, -4, 4, -3, 5 }

-- 折れ線を、太さのある帯でなぞる。grow: 縁取りで太らせる分。曲がり角は丸ではなく、四角い継ぎ目で埋める
local function trace(p, line, color, grow: number, dx: number, dy: number)
	local n = #line
	local width = line[1] + grow
	for i = 2, n - 3, 2 do
		local x0, y0, x1, y1 = line[i] + dx, line[i + 1] + dy, line[i + 2] + dx, line[i + 3] + dy
		local l = math.sqrt((x1 - x0) ^ 2 + (y1 - y0) ^ 2)
		local k = width * (1.06 - 0.12 * (i - 2) / math.max(1, n - 3)) -- 先へ行くほど少し細く
		local turn = math.deg(math.atan2(y1 - y0, x1 - x0))
		Ink.rect(p, (x0 + x1) / 2, (y0 + y1) / 2, l + grow, k, color, 1, turn)
		if i > 2 then
			-- 継ぎ目：前の線との間の向きにした四角
			local px, py = line[i - 2] + dx, line[i - 1] + dy
			local a = math.atan2(y0 - py, x0 - px)
			local b = math.atan2(y1 - y0, x1 - x0)
			local m = math.atan2(math.sin(a) + math.sin(b), math.cos(a) + math.cos(b))
			Ink.rect(p, x0, y0, k * 0.72, k * 0.98, color, 1, math.deg(m))
		end
	end
end
-- 多角形を横の帯で塗る
local function fill(p, edge, color, grow: number, dx: number, dy: number)
	local cx, cy, n = 0, 0, #edge / 2
	for i = 1, #edge, 2 do
		cx += edge[i] / n
		cy += edge[i + 1] / n
	end
	local pts = {}
	for i = 1, #edge, 2 do
		local x, y = edge[i] - cx, edge[i + 1] - cy
		local l = math.sqrt(x * x + y * y)
		table.insert(pts, { cx + x * (1 + (grow / 2 - 3) / l) + dx, cy + y * (1 + (grow / 2 - 3) / l) + dy })
	end
	Ink.blob(p, pts[1], { table.unpack(pts, 2) }, color, color, 7, 20, 1.5)
end

local function face(p, g, sly: boolean)
	local s = g.size
	local function at(x, y)
		return g.at[1] + x * s, g.at[2] + y * s
	end
	local function rect(x, y, w, h, color, turn)
		local cx, cy = at(x + w / 2, y + h / 2)
		Ink.rect(p, cx, cy, w * s, h * s, color, 1, turn)
	end
	if not sly then
		rect(-27, -6, 15, 7, INK)
		rect(12, -6, 15, 7, INK)
		rect(-5, 13, 10, 9, INK)
		rect(-37, 8, 12, 7, "#ff9d5c")
		rect(25, 8, 12, 7, "#ff9d5c")
		return
	end
	local function poly(xy, color, k)
		local pts = {}
		for i = 1, #xy, 2 do
			local x, y = at(xy[i] * k, xy[i + 1])
			table.insert(pts, { x, y })
		end
		Ink.blob(p, pts[1], { table.unpack(pts, 2) }, color, color, 1.5, 12, 1.4)
	end
	for _, k in { 1, -1 } do
		poly({ -36, -9, -11, 1, -18, 11, -32, 8 }, "#ffffff", k)
		poly({ -40, -23, -5, -7, -9, 1, -41, -12 }, INK, k)
		poly({ -25, -4, -15, 0, -18, 8, -25, 7 }, INK, k)
	end
	poly({ -27, 16, 2, 21, 32, 9, 22, 32, -6, 36 }, INK, 1)
	poly({ -19, 21, 2, 25, 23, 18, 17, 27, -5, 30 }, "#ffffff", 1)
end

local Logo = {}
function Logo.drawable(text: string): boolean
	for _, code in utf8.codes(text) do
		if not GLYPHS[utf8.char(code)] then
			return false
		end
	end
	return true
end

-- 横 wide に収まるロゴを置く。戻り値：{ height, sly(on), slam() }
function Logo.create(parent: any, title: string, wide: number)
	local k = wide / 540
	local rows = string.split(title, " ")
	local letters = {}
	local function width(text)
		local n = 0
		for _, code in utf8.codes(text) do
			n += GLYPHS[utf8.char(code)].wide
		end
		return n
	end
	local scales = { math.min(1.12, 440 / width(rows[1])), math.min(1.3, 506 / width(rows[2])) }
	local second = 42 + 104 * scales[1]
	local function row(text, color, y, scale)
		local x, i = 14, 0
		for _, code in utf8.codes(text) do
			i += 1
			local g = GLYPHS[utf8.char(code)]
			table.insert(letters, {
				g = g,
				x = x,
				y = y + DROP[(i - 1) % 5 + 1] * scale,
				turn = TILT[(i - 1) % 5 + 1],
				scale = scale,
				color = color,
			})
			x += g.wide * scale
		end
	end
	row(rows[1], YELLOW, 22, scales[1])
	row(rows[2], "#ffffff", second + 20, scales[2])
	local height = (second + 20 + (if string.find(rows[2], "g") then 136 else 118) * scales[2] + 24) * k
	local holder = Kit.box(parent, 0, 0, { w = wide, h = height, name = "Logo" })
	local calm, sly, zooms = {}, {}, {}
	-- 奥から、縁取り → 赤い影 → 文字
	for layer = 1, 3 do
		for i, l in letters do
			local u = l.scale * k
			local box = Kit.box(holder, (l.x + 50 * l.scale + 8) * k, (l.y + 50 * l.scale + 12) * k, {
				w = 100 * u,
				h = 100 * u,
				ax = 0.5,
				ay = 0.5,
				turn = l.turn,
				z = layer,
			})
			local zoom = Instance.new("UIScale")
			zoom.Parent = box
			zooms[i] = zooms[i] or {}
			table.insert(zooms[i], { zoom = zoom, box = box })
			local p = Ink.pen(box, u, 0, 0)
			local function letter(color, grow, dx, dy)
				if l.g.edge then
					fill(p, l.g.edge, color, grow, dx, dy)
				else
					for _, line in l.g.lines do
						trace(p, line, color, grow, dx, dy)
					end
				end
			end
			if layer < 3 and l.g.horns then
				local c, w = if layer == 1 then INK else RED, if layer == 1 then 20 else 0
				trace(p, { 14, 14, 6, 9, -16 }, c, w, 0, 0)
				trace(p, { 14, 84, 6, 92, -18 }, c, w, 0, 0)
			end
			if layer == 1 then
				letter(INK, 22, 0, 0)
				letter(INK, 22, 5, 8)
			elseif layer == 2 then
				letter(RED, 0, 5, 8)
			else
				letter(l.color, 0, 0, 0)
				if l.g.edge then
					for _, bad in { false, true } do
						local f = Kit.box(box, 0, 0, { w = 100 * u, h = 100 * u, z = 60 })
						f.Visible = not bad
						face(Ink.pen(f, u, 0, 0), l.g, bad)
						table.insert(if bad then sly else calm, f)
					end
				end
			end
		end
	end
	local shown = false
	return {
		frame = holder,
		height = height,
		sly = function(on: boolean)
			if on == shown then
				return
			end
			shown = on
			for _, f in calm do
				f.Visible = not on
			end
			for _, f in sly do
				f.Visible = on
			end
			if on then
				Kit.animate(0.48, function(t)
					local s = math.sin(t * 6 * math.pi)
					holder.Rotation = -4 + s
					holder.Position = UDim2.fromOffset(holder:GetAttribute("X") + s * 5, holder:GetAttribute("Y") - s * 3)
				end)
			end
		end,
		-- 1文字ずつ叩きつけられるように現れる
		slam = function()
			for i, list in zooms do
				for _, z in list do
					z.box.Visible = false
				end
				Kit.animate(0.34, function(t)
					for _, z in list do
						z.box.Visible = t > 0
						z.zoom.Scale = 2.6 - 1.6 * Kit.spring(t)
						z.box.Rotation = letters[i].turn + 14 * (1 - Kit.spring(t))
					end
				end, nil, i * 0.06 + 0.1)
			end
		end,
	}
end
return Logo
