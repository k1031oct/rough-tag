-- 平らな絵を、GUI の四角と角丸だけで描く。元のゲームの canvas の代わり（顔・HUD・地面の印に使う）。
-- 座標は「原点からの長さ × unit ピクセル」。y は下が正。
local Shapes = require("./Shapes")

local Ink = {}

export type Pen = { frame: GuiObject, unit: number, ox: number, oy: number, z: number }

function Ink.pen(frame: GuiObject, unit: number, ox: number, oy: number, z: number?): Pen
	return { frame = frame, unit = unit, ox = ox, oy = oy, z = z or 1 }
end

local function color3(c: any): Color3
	return if type(c) == "string" then Shapes.hex(c) else c
end
local function shape(p: Pen, x: number, y: number, w: number, h: number, color: any, alpha: number?, turn: number?): Frame
	local f = Instance.new("Frame")
	f.BorderSizePixel = 0
	f.AnchorPoint = Vector2.new(0.5, 0.5)
	f.Position = UDim2.fromOffset(p.ox + x * p.unit, p.oy + y * p.unit)
	f.Size = UDim2.fromOffset(w * p.unit, h * p.unit)
	f.BackgroundColor3 = color3(color)
	f.BackgroundTransparency = 1 - (alpha or 1)
	f.Rotation = turn or 0
	f.ZIndex = p.z
	f.Parent = p.frame
	p.z += 1
	return f
end
local function round(f: Frame)
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(1, 0)
	c.Parent = f
	return f
end

function Ink.rect(p: Pen, x: number, y: number, w: number, h: number, color: any, alpha: number?, turn: number?)
	return shape(p, x, y, w, h, color, alpha, turn)
end
function Ink.oval(p: Pen, x: number, y: number, rx: number, ry: number, color: any, alpha: number?)
	return round(shape(p, x, y, rx * 2, ry * 2, color, alpha))
end
function Ink.line(p: Pen, x0: number, y0: number, x1: number, y1: number, width: number, color: any, alpha: number?)
	local dx, dy = x1 - x0, y1 - y0
	return round(
		shape(
			p,
			(x0 + x1) / 2,
			(y0 + y1) / 2,
			math.sqrt(dx * dx + dy * dy) + width,
			width,
			color,
			alpha,
			math.deg(math.atan2(dy, dx))
		)
	)
end

local function bezier(a, b, c, d, e, f, n: number, out)
	for i = 1, n do
		local t = i / n
		local u = 1 - t
		table.insert(out, { u * u * a + 2 * u * t * c + t * t * e, u * u * b + 2 * u * t * d + t * t * f })
	end
end
-- points: { x0, y0, 制御x, 制御y, x1, y1 } なら曲線、それ以外は折れ線
function Ink.curve(p: Pen, points: { number }, width: number, color: any, alpha: number?)
	local list = { { points[1], points[2] } }
	if #points == 6 then
		bezier(points[1], points[2], points[3], points[4], points[5], points[6], 7, list)
	else
		for i = 3, #points, 2 do
			table.insert(list, { points[i], points[i + 1] })
		end
	end
	for i = 2, #list do
		Ink.line(p, list[i - 1][1], list[i - 1][2], list[i][1], list[i][2], width, color, alpha)
	end
end
-- 閉じた形：始点と、続く曲線（制御点と終点）の一覧。縦の細い帯で塗り、縁を線で引く
function Ink.blob(
	p: Pen,
	start: { number },
	curves: { { number } },
	fill: any,
	line: any,
	width: number,
	columns: number?,
	lap: number?
)
	local list = { start }
	for _, c in curves do
		local from = list[#list]
		if #c == 2 then
			table.insert(list, c)
		else
			bezier(from[1], from[2], c[1], c[2], c[3], c[4], 8, list)
		end
	end
	local lo, hi = math.huge, -math.huge
	for _, q in list do
		lo, hi = math.min(lo, q[1]), math.max(hi, q[1])
	end
	local n = columns or 16
	local w = (hi - lo) / n
	for i = 0, n - 1 do
		local x = lo + (i + 0.5) * w
		local top, bottom = math.huge, -math.huge
		for k = 1, #list do
			local a, b = list[k], list[k % #list + 1]
			if (a[1] <= x) ~= (b[1] <= x) then
				local y = a[2] + (b[2] - a[2]) * (x - a[1]) / (b[1] - a[1])
				top, bottom = math.min(top, y), math.max(bottom, y)
			end
		end
		if bottom > top then
			shape(p, x, (top + bottom) / 2, w * (lap or 1.12), bottom - top, fill)
		end
	end
	for k = 1, #list do
		local a, b = list[k], list[k % #list + 1]
		Ink.line(p, a[1], a[2], b[1], b[2], width, line)
	end
end

return Ink
