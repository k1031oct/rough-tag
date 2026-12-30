-- 先生の視界の表示：地面の扇形と、縁の線。扇形は、くさび形の部品2つで三角形を1つ作り、並べて描く。
-- 元は、眼鏡から地面へ落ちるごく薄い光の幕もある（省略）。
local Cone = require("./Cone")
local Scene = require("./Scene")
local Shapes = require("./Shapes")
local U = Scene.U

local CALM = { fill = Shapes.hex("#ffe95a"), edge = Shapes.hex("#a87400") }
local HOT = { fill = Shapes.hex("#ff4a36"), edge = Shapes.hex("#c01a10") }

local function createCone(parent: Instance)
	local folder = Instance.new("Folder")
	folder.Name = "Cone"
	folder.Parent = parent
	local wedges, lines = {}, {}
	local look = CALM
	local function get(pool, i: number, shape: string, alpha: number)
		if not pool[i] then
			pool[i] = Scene.make(
				{
					shape = shape,
					color = if pool == wedges then look.fill else look.edge,
					cf = CFrame.identity,
					size = Vector3.new(1, 1, 1),
					alpha = alpha,
				},
				folder,
				{ shadow = false, material = Enum.Material.Neon }
			)
		end
		return pool[i]
	end
	local used = { 0, 0 }
	-- 地面に平らな直角三角形：直角の頂点 o から、a と b へ
	local function half(o: Vector3, a: Vector3, b: Vector3)
		local z, y = o - a, b - o
		local lz, ly = z.Magnitude, y.Magnitude
		if lz < 0.02 or ly < 0.02 then
			return
		end
		used[1] += 1
		local part = get(wedges, used[1], "Wedge", 0.58)
		part.Size = Vector3.new(0.05, ly, lz)
		local back, up = z / lz, y / ly
		Scene.move(part, CFrame.fromMatrix((a + b) / 2, up:Cross(back), up, back))
	end
	local function triangle(a: Vector3, b: Vector3, c: Vector3)
		-- いちばん長い辺を底にして、向かいの頂点から垂線を下ろす
		local ab, bc, ca = (a - b).Magnitude, (b - c).Magnitude, (c - a).Magnitude
		if bc >= ab and bc >= ca then
			a, b, c = b, c, a
		elseif ca >= ab and ca >= bc then
			a, b, c = c, a, b
		end
		local base = b - a
		if base.Magnitude < 0.02 then
			return
		end
		local dir = base.Unit
		local foot = a + dir * (c - a):Dot(dir)
		half(foot, a, c)
		half(foot, b, c)
	end
	local function line(a: Vector3, b: Vector3)
		local d = b - a
		if d.Magnitude < 0.02 then
			return
		end
		used[2] += 1
		local part = get(lines, used[2], "Block", 0.1)
		part.Size = Vector3.new(3 * U, 0.06, d.Magnitude + 2 * U)
		Scene.move(part, CFrame.lookAt((a + b) / 2, b))
	end
	local before = { 0, 0 }
	local function rest()
		for k, pool in { wedges, lines } do
			for i = used[k] + 1, before[k] do
				Scene.move(pool[i], Scene.FAR)
			end
			before[k] = used[k]
		end
	end
	return {
		hide = function()
			used[1], used[2] = 0, 0
			rest()
		end,
		update = function(world)
			local h = world.referee
			local want = if h.markedId then HOT else CALM
			if want ~= look then
				look = want
				for _, p in wedges do
					p.Color = look.fill
				end
				for _, p in lines do
					p.Color = look.edge
				end
			end
			used[1], used[2] = 0, 0
			local pts = Cone.slim(Cone.viewOutline(world))
			local top = Vector3.new(h.x * U, 0.9 * U, h.y * U)
			local last: Vector3? = nil
			for _, p in pts do
				local at = Vector3.new(p.x * U, 0.9 * U, p.y * U)
				if last then
					triangle(top, last, at)
					line(last + Vector3.new(0, 0.05, 0), at + Vector3.new(0, 0.05, 0))
				else
					line(top, at)
				end
				last = at
			end
			if last then
				line(last, top)
			end
			rest()
		end,
	}
end

return { createCone = createCone }
