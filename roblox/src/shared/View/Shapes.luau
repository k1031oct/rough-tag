-- 基本形状の部品。元のゲームの shapes.js と同じ呼び方で、Roblox の部品（箱・玉・円柱・くさび）の寸法を返す。
-- 長さはロジックの px。部品の実体は Scene.luau が作る。
-- 元のゲームは頂点から形を作るが、ここでは持ち込む素材を使わず、標準の部品の組み合わせで近い輪郭にする。
export type Piece = { shape: string, color: Color3, cf: CFrame, size: Vector3, glow: boolean?, alpha: number? }
type V3 = { number }

local Shapes = {}
local D = math.pi / 180
local UP = CFrame.Angles(0, 0, math.pi / 2) -- 円柱は X が軸なので、Y を軸にする

-- build の間だけ、部品の色を map（元の色 → 新しい色）で置き換え、乳白色を混ぜる
local tint: { [string]: string }? = nil
local milk = 0
local MILK = Color3.fromHex("#fff1e6")
function Shapes.tinted(map, build, soft: number?)
	tint, milk = map, soft or 0
	local ok, result = pcall(build)
	tint, milk = nil, 0
	if not ok then
		error(result, 0)
	end
	return result
end

local cache: { [string]: Color3 } = {}
function Shapes.hex(s: string): Color3
	local c = cache[s]
	if not c then
		local body = string.sub(s, 2)
		if #body == 3 then
			body = string.gsub(body, ".", "%0%0")
		end
		c = Color3.fromHex(body)
		cache[s] = c
	end
	return c
end
local function paint(color: any): Color3
	local s = color
	if type(s) == "string" then
		s = Shapes.hex((tint and tint[s]) or s)
	end
	return if milk > 0 then s:Lerp(MILK, milk) else s
end
Shapes.paint = paint

-- rot は角度（度、X→Y→Z の順）か、向きの CFrame
local function place(at: V3?, rot: any): CFrame
	local p = if at then CFrame.new(at[1], at[2], at[3]) else CFrame.identity
	if rot == nil then
		return p
	end
	if type(rot) == "table" then
		return p * CFrame.Angles(rot[1] * D, rot[2] * D, rot[3] * D)
	end
	return p * rot
end
local function piece(shape: string, color: any, cf: CFrame, x: number, y: number, z: number): Piece
	return { shape = shape, color = paint(color), cf = cf, size = Vector3.new(math.abs(x), math.abs(y), math.abs(z)) }
end
local ONE = { 1, 1, 1 }

function Shapes.ball(color, r: V3, at: V3?, rot: any?, _seg: number?)
	return piece("Ball", color, place(at, rot), r[1] * 2, r[2] * 2, r[3] * 2)
end

function Shapes.box(color, size: V3, at: V3?, rot: any?, _round: number?)
	return piece("Block", color, place(at, rot), size[1], size[2], size[3])
end

-- 半球。ふせた形は下半分が必ず何かに埋まるので玉で代用し、受け皿（上向き）は半球に収まる平たい玉にする
function Shapes.dome(color, r: number, at: V3?, rot: any?, scale: V3?)
	local s = scale or ONE
	local cf = place(at, rot)
	if type(rot) == "table" and rot[1] == 180 then
		return piece("Ball", color, cf * CFrame.new(0, r * s[2] * 0.5, 0), r * s[1] * 2, r * s[2], r * s[3] * 2)
	end
	return piece("Ball", color, cf, r * s[1] * 2, r * s[2] * 2, r * s[3] * 2)
end

-- カプセル。長いものは玉を3つ重ねて、先の丸さを残す
function Shapes.pill(color, r: number, len: number, at: V3?, rot: any?, scale: V3?, _seg: any?): any
	local s = scale or ONE
	local cf = place(at, rot)
	local x, z = r * s[1] * 2, r * s[3] * 2
	if len < r * 2.2 or r < 1.3 then
		return piece("Ball", color, cf, x * 1.06, (len + r * 2) * s[2], z * 1.06)
	end
	local out = { piece("Ball", color, cf, x * 1.04, (len + r * 1.4) * s[2], z * 1.04) }
	for _, k in { -1, 1 } do
		table.insert(out, piece("Ball", color, cf * CFrame.new(0, k * len * 0.34 * s[2], 0), x, (len * 0.32 + r * 2) * s[2], z))
	end
	return out
end

function Shapes.tube(color, r0: number, r1: number, h: number, at: V3?, rot: any?, scale: V3?, _seg: number?)
	local s = scale or ONE
	local d = (r0 + r1) * (s[1] + s[3]) / 2
	return piece("Cylinder", color, place(at, rot) * UP, h * s[2], d, d)
end

-- 四角すい。half: 底面の半分の幅
local function pyramid(out, color, cf: CFrame, half: number, h: number, sx: number, sz: number)
	for i = 0, 3 do
		local x, z = half * (if i % 2 == 0 then sx else sz), half * (if i % 2 == 0 then sz else sx)
		table.insert(
			out,
			piece("CornerWedge", color, cf * CFrame.Angles(0, i * math.pi / 2, 0) * CFrame.new(-x / 2, 0, z / 2), x, h, z)
		)
	end
end

-- 円すい。小さくて尖った物（角・くちばし・耳）は、底を埋めた細長い玉。4角はピラミッド、大きい物は8角の星形のすいで代用する
function Shapes.cone(color, r: number, h: number, at: V3?, rot: any?, scale: V3?, seg: number?): any
	local s = scale or ONE
	local cf = place(at, rot)
	h *= s[2]
	if s[3] < 0.2 then -- 薄い三角の旗
		local w, d = r * s[1], math.max(0.6, r * s[3] * 2)
		return {
			piece("Wedge", color, cf * CFrame.new(-w / 2, 0, 0) * CFrame.Angles(0, math.pi / 2, 0), d, h, w),
			piece("Wedge", color, cf * CFrame.new(w / 2, 0, 0) * CFrame.Angles(0, -math.pi / 2, 0), d, h, w),
		}
	end
	local out = {}
	local half = r * 0.7071
	if seg == 4 then
		pyramid(out, color, cf * CFrame.Angles(0, math.pi / 4, 0), half, h, s[1], s[3])
	elseif r < 7 then
		return piece("Ball", color, cf * CFrame.new(0, -h * 0.5, 0), r * 2 * s[1], h * 2, r * 2 * s[3])
	else
		pyramid(out, color, cf, half * 1.08, h, s[1], s[3])
		pyramid(out, color, cf * CFrame.Angles(0, math.pi / 4, 0), half * 1.08, h, s[1], s[3])
	end
	return out
end

-- 輪。短い円柱をつないで作る
function Shapes.ring(color, r: number, t: number, at: V3?, rot: any?, scale: V3?, _arc: number?): any
	local s = scale or ONE
	local cf = place(at, rot)
	local n = math.clamp(math.round(r * 1.1), 8, 18)
	local out = {}
	for i = 0, n - 1 do
		local a, b = i / n * math.pi * 2, (i + 1) / n * math.pi * 2
		local p = Vector3.new(math.cos(a) * r * s[1], math.sin(a) * r * s[2], 0)
		local q = Vector3.new(math.cos(b) * r * s[1], math.sin(b) * r * s[2], 0)
		local d = q - p
		local mid = (p + q) / 2
		table.insert(
			out,
			piece(
				"Cylinder",
				color,
				cf * CFrame.new(mid.X, mid.Y, 0) * CFrame.Angles(0, 0, math.atan2(d.Y, d.X)),
				d.Magnitude + t * 0.9,
				t * 2,
				t * 2
			)
		)
	end
	return out
end
-- 体に巻く輪（スカーフ・つば・襟）。穴は体に隠れるので、平たい玉1つにする
function Shapes.band(color, r: number, t: number, at: V3?, rot: any?, scale: V3?)
	local s = scale or ONE
	return piece("Ball", color, place(at, rot), (r + t) * 2 * s[1], (r + t) * 2 * s[2], t * 2.7 * s[3])
end

-- 葉のかたまり：芯の玉と、表面のこぶ。元は小さな葉を1枚ずつ植えている
function Shapes.leafy(color: string, r: V3, at: V3, n: number?, size: number?, _seg: number?): any
	local base = paint(color)
	local count = math.clamp(math.round((n or 90) / 26), 1, 9)
	local k = size or 7
	local bumps = {}
	local function rnd(i: number, q: number)
		local v = math.sin(i * 127.1 + q * 311.7 + at[1] * 3.1 + at[3] * 1.7) * 43758.5
		return v - math.floor(v)
	end
	local function toned(v: number)
		return Color3.new(math.min(1, base.R * v), math.min(1, base.G * v), math.min(1, base.B * v))
	end
	for i = 0, count - 1 do
		local y = 1 - (1.72 * (i + 0.5)) / count
		if count == 1 then
			y = 0
		end
		local a = i * 2.39996 + rnd(i, 1) * 0.6
		local q = if count == 1 then 0 else math.sqrt(math.max(0, 1 - y * y))
		local lump = if count == 1 then 1 else 0.44 + rnd(i, 5) * 0.12
		local p =
			Vector3.new(at[1] + math.cos(a) * q * r[1] * 0.68, at[2] + y * r[2] * 0.68, at[3] + math.sin(a) * q * r[3] * 0.68)
		local grow = k * 0.35
		table.insert(bumps, {
			shape = "Ball",
			color = toned((0.92 + rnd(i, 6) * 0.2) * (0.9 + 0.16 * y)),
			cf = CFrame.new(p) * CFrame.Angles(0, rnd(i, 2) * 6, 0),
			size = Vector3.new(r[1] * lump + grow, r[2] * lump + grow, r[3] * lump + grow) * 2,
		})
	end
	local core =
		{ shape = "Ball", color = toned(0.86), cf = CFrame.new(at[1], at[2], at[3]), size = Vector3.new(r[1], r[2], r[3]) * 1.92 }
	return { core, bumps }
end

-- 五角の星。中心から5本の腕を出す
function Shapes.star(color, r: number, at: V3?, rot: any?, depth: number?): any
	local cf = place(at, rot)
	local out = {}
	local w = r * 0.62
	for i = 0, 4 do
		local arm = cf * CFrame.Angles(0, 0, i * math.pi * 0.4)
		for _, k in { -1, 1 } do
			table.insert(
				out,
				piece(
					"Wedge",
					color,
					arm * CFrame.new(k * w / 4, r * 0.62, 0) * CFrame.Angles(0, -k * math.pi / 2, 0),
					depth or r * 0.5,
					r * 0.92,
					w / 2
				)
			)
		end
	end
	table.insert(out, piece("Cylinder", color, cf * CFrame.Angles(0, math.pi / 2, 0), depth or r * 0.5, r * 0.9, r * 0.9))
	return out
end

function Shapes.translate(p: any, x: number, y: number, z: number)
	p.cf = CFrame.new(x, y, z) * p.cf
	return p
end

-- 入れ子の一覧を、部品の一覧にほどく
function Shapes.merge(list: any, out: { Piece }?): { Piece }
	local flat = out or {}
	if list == nil then
		return flat
	end
	if list.shape then
		table.insert(flat, list)
		return flat
	end
	for _, item in list do
		Shapes.merge(item, flat)
	end
	return flat
end

return Shapes
