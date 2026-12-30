--!native
-- 部品をまとめて動かす小さな仕組み。元のゲームの three.js のグループ（位置・回転・拡大の入れ子）と同じ考え方で、
-- 計算した結果を、固定した部品へまとめて書き込む。物理は使わない。
local Workspace = game:GetService("Workspace")
local Shapes = require("./Shapes")

local Scene = {}
Scene.U = 1 / 8 -- 1px を何スタッドにするか
local U = Scene.U
local FAR = CFrame.new(0, -4000, 0)

local function vec(x: number, y: number, z: number)
	return { x = x, y = y, z = z }
end

export type Group = any

function Scene.group(parent: Group?): Group
	local g = {
		position = vec(0, 0, 0),
		rotation = vec(0, 0, 0),
		scale = vec(1, 1, 1),
		visible = true,
		children = {},
		pieces = {},
		shown = nil :: boolean?,
	}
	if parent then
		table.insert(parent.children, g)
	end
	return g
end
function Scene.set(v, x: number, y: number, z: number)
	v.x, v.y, v.z = x, y, z
end
function Scene.setAll(v, k: number)
	v.x, v.y, v.z = k, k, k
end

-- 部品の実体を作る
function Scene.make(p: Shapes.Piece, folder: Instance, look: any?): BasePart
	local part: BasePart
	if p.shape == "Wedge" then
		part = Instance.new("WedgePart")
	elseif p.shape == "CornerWedge" then
		part = Instance.new("CornerWedgePart")
	else
		part = Instance.new("Part")
		if p.shape == "Cylinder" then
			(part :: Part).Shape = Enum.PartType.Cylinder
		elseif p.shape == "Ball" then
			if math.abs(p.size.X - p.size.Y) < 0.01 and math.abs(p.size.X - p.size.Z) < 0.01 and not (look and look.soft) then
				(part :: Part).Shape = Enum.PartType.Ball
			else
				local mesh = Instance.new("SpecialMesh")
				mesh.MeshType = Enum.MeshType.Sphere
				mesh.Parent = part
			end
		end
	end
	part.Anchored = true
	part.CanCollide = false
	part.CanTouch = false
	part.CanQuery = false
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.Material = if p.glow then Enum.Material.Neon else (look and look.material) or Enum.Material.SmoothPlastic
	part.Color = p.color
	part.Transparency = p.alpha or (look and look.alpha) or 0
	part.Reflectance = (look and look.reflect) or 0
	part.CastShadow = not (look and look.shadow == false)
	part.Size = p.size * U
	part.CFrame = CFrame.new(p.cf.Position * U) * p.cf.Rotation
	part.Parent = folder
	return part
end

-- 動かない物：部品をそのまま置く。base は置く場所（px）
function Scene.solid(list: any, folder: Instance, look: any?, base: CFrame?): { BasePart }
	local out = {}
	for _, p in Shapes.merge(list) do
		if base then
			p.cf = base * p.cf
		end
		table.insert(out, Scene.make(p, folder, look))
	end
	return out
end

-- 動く物：グループに部品を付ける
function Scene.attach(group: Group, list: any, folder: Instance, look: any?)
	local soft = table.clone(look or {})
	soft.soft = true -- つぶれて玉でなくなることがある
	for _, p in Shapes.merge(list) do
		local part = Scene.make(p, folder, soft)
		Scene.hold(group, part, p.cf, p.size)
	end
end
function Scene.hold(group: Group, part: BasePart, cf: CFrame, size: Vector3)
	local x, y, z, a, b, c, d, e, f, g, h, i = cf:GetComponents()
	local isRod = part:IsA("Part") and (part :: Part).Shape == Enum.PartType.Cylinder
	table.insert(group.pieces, {
		part = part,
		size = size,
		rod = isRod,
		last = size,
		x = x,
		y = y,
		z = z,
		-- 列ベクトルに寸法を掛けておく
		a * size.X,
		d * size.X,
		g * size.X,
		b * size.Y,
		e * size.Y,
		h * size.Y,
		c * size.Z,
		f * size.Z,
		i * size.Z,
	})
end

local parts: { BasePart } = {}
local frames: { CFrame } = {}
local count = 0

local function hide(g: Group)
	if g.shown == false then
		return
	end
	g.shown = false
	for _, p in g.pieces do
		count += 1
		parts[count], frames[count] = p.part, FAR
	end
	for _, c in g.children do
		hide(c)
	end
end

-- m: 親の 3x3（列ごと）と位置
local function walk(
	g: Group,
	a: number,
	b: number,
	c: number,
	d: number,
	e: number,
	f: number,
	h: number,
	i: number,
	j: number,
	px: number,
	py: number,
	pz: number
)
	if not g.visible then
		hide(g)
		return
	end
	g.shown = true
	local t, r, s = g.position, g.rotation, g.scale
	px, py, pz = px + a * t.x + d * t.y + h * t.z, py + b * t.x + e * t.y + i * t.z, pz + c * t.x + f * t.y + j * t.z
	if r.x ~= 0 or r.y ~= 0 or r.z ~= 0 then
		local cx, sx, cy, sy, cz, sz = math.cos(r.x), math.sin(r.x), math.cos(r.y), math.sin(r.y), math.cos(r.z), math.sin(r.z)
		-- Rx * Ry * Rz の列
		local xx, xy, xz = cy * cz, cx * sz + sx * sy * cz, sx * sz - cx * sy * cz
		local yx, yy, yz = -cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz
		local zx, zy, zz = sy, -sx * cy, cx * cy
		local na, nb, nc = a * xx + d * xy + h * xz, b * xx + e * xy + i * xz, c * xx + f * xy + j * xz
		local nd, ne, nf = a * yx + d * yy + h * yz, b * yx + e * yy + i * yz, c * yx + f * yy + j * yz
		h, i, j = a * zx + d * zy + h * zz, b * zx + e * zy + i * zz, c * zx + f * zy + j * zz
		a, b, c, d, e, f = na, nb, nc, nd, ne, nf
	end
	a, b, c = a * s.x, b * s.x, c * s.x
	d, e, f = d * s.y, e * s.y, f * s.y
	h, i, j = h * s.z, i * s.z, j * s.z
	for _, p in g.pieces do
		local ux, uy, uz = a * p[1] + d * p[2] + h * p[3], b * p[1] + e * p[2] + i * p[3], c * p[1] + f * p[2] + j * p[3]
		local vx, vy, vz = a * p[4] + d * p[5] + h * p[6], b * p[4] + e * p[5] + i * p[6], c * p[4] + f * p[5] + j * p[6]
		local wx, wy, wz = a * p[7] + d * p[8] + h * p[9], b * p[7] + e * p[8] + i * p[9], c * p[7] + f * p[8] + j * p[9]
		local ul = math.sqrt(ux * ux + uy * uy + uz * uz)
		local vl = math.sqrt(vx * vx + vy * vy + vz * vz)
		local wl = math.sqrt(wx * wx + wy * wy + wz * wz)
		if ul > 1e-6 and vl > 1e-6 and wl > 1e-6 then
			-- 拡大でゆがんだ軸を、直角にそろえ直す（長い軸をなるべく保つ）
			local rx, ry, rz = ux / ul, uy / ul, uz / ul
			local k = rx * vx + ry * vy + rz * vz
			local qx, qy, qz = vx - rx * k, vy - ry * k, vz - rz * k
			local ql = math.sqrt(qx * qx + qy * qy + qz * qz)
			if ql > 1e-6 then
				qx, qy, qz = qx / ql, qy / ql, qz / ql
				local x, y, z =
					px + a * p.x + d * p.y + h * p.z, py + b * p.x + e * p.y + i * p.z, pz + c * p.x + f * p.y + j * p.z
				count += 1
				parts[count] = p.part
				frames[count] = CFrame.new(
					x * U,
					y * U,
					z * U,
					rx,
					qx,
					ry * qz - rz * qy,
					ry,
					qy,
					rz * qx - rx * qz,
					rz,
					qz,
					rx * qy - ry * qx
				)
				local last = p.last
				if
					math.abs(ul - last.X) > last.X * 0.025
					or math.abs(vl - last.Y) > last.Y * 0.025
					or math.abs(wl - last.Z) > last.Z * 0.025
				then
					local size = Vector3.new(ul, vl, wl)
					p.last = size
					p.part.Size = size * U
				end
			end
		end
	end
	for _, child in g.children do
		walk(child, a, b, c, d, e, f, h, i, j, px, py, pz)
	end
end

function Scene.pose(root: Group)
	walk(root, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0)
end
-- その場で動かす1個の部品（粒など）
function Scene.move(part: BasePart, cf: CFrame)
	count += 1
	parts[count], frames[count] = part, cf
end
-- ためた動きを、まとめて反映する
function Scene.flush()
	if count == 0 then
		return
	end
	for i = #parts, count + 1, -1 do
		parts[i] = nil
		frames[i] = nil
	end
	Workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
	count = 0
end
-- 場の外にある部品（顔写真の体など）は、1つずつ動かす
function Scene.settle()
	for i = 1, count do
		parts[i].CFrame = frames[i]
	end
	count = 0
end
Scene.FAR = FAR
function Scene.eachPart(g: Group, f: (BasePart) -> ())
	for _, p in g.pieces do
		f(p.part)
	end
	for _, c in g.children do
		Scene.eachPart(c, f)
	end
end

return Scene
