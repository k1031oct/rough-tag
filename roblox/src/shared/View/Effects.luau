-- 土煙、命中の星、葉っぱ、水しぶき。粒は使い回す。
local Scene = require("./Scene")
local Shapes = require("./Shapes")
local U = Scene.U
local random = math.random

-- 固有犯則などの粒。colors から選び、flat は [幅, 高さ, 奥行き] のつぶし方
local CHIPS = {
	dirt = { colors = { "#8a5a34", "#a8743f", "#6b4424" }, flat = { 1, 0.8, 1 }, y = 6, up = 130, out = 95, g = 380, size = 4.6 },
	feather = {
		colors = { "#223c78", "#4d5c8e", "#101a38" },
		flat = { 0.5, 0.16, 1.7 },
		y = 40,
		up = 55,
		out = 75,
		g = 55,
		size = 5.4,
		life = 1,
	},
	spark = {
		colors = { "#ff8a3c", "#ffd23f", "#ff5a2b" },
		flat = { 0.55, 0.55, 1.5 },
		y = 24,
		up = 70,
		out = 130,
		g = 200,
		size = 3.6,
	},
	streak = {
		colors = { "#ff3d4f", "#ff8d97", "#ffffff" },
		flat = { 0.4, 0.4, 4.6 },
		y = 14,
		up = 4,
		out = 6,
		g = 0,
		size = 3.8,
		life = 0.4,
	},
	confetti = {
		colors = { "#ff5a6b", "#ffd23f", "#5fd18a", "#6fb4f0", "#ffffff" },
		flat = { 0.9, 0.12, 0.55 },
		y = 150,
		up = -14,
		out = 14,
		g = 26,
		size = 4.2,
		life = 2.6,
	},
	stink = {
		colors = { "#9a5fd0", "#c79af0", "#7a45b0" },
		flat = { 1, 1, 1 },
		y = 26,
		up = 60,
		out = 80,
		g = 10,
		size = 7,
		life = 0.7,
	},
}
local KINDS = {
	puff = { max = 60, color = "#fff0d2", flat = { 1, 1, 1 }, alpha = 0.2 },
	leaf = { max = 44, color = "#7cc764", flat = { 1, 0.12, 0.8 } },
	drop = { max = 44, color = "#9adcf7", flat = { 1, 1, 1 }, alpha = 0.1 },
	chip = { max = 70, color = "#ffffff", flat = { 1, 1, 1 } },
	star = { max = 18, color = "#ffe04a", flat = { 1, 1, 1 } },
}

local function createEffects(parent: Instance)
	local folder = Instance.new("Folder")
	folder.Name = "Effects"
	folder.Parent = parent
	local pools = {}
	for name, k in KINDS do
		local pool = { free = {}, look = k }
		for i = 1, k.max do
			local slot = {}
			if name == "star" then
				slot.group = Scene.group()
				Scene.attach(slot.group, Shapes.star(k.color, 1), folder, { material = Enum.Material.Neon, shadow = false })
				slot.group.visible = false
				Scene.pose(slot.group)
			else
				slot.part = Scene.make(
					{
						shape = "Ball",
						color = Shapes.hex(k.color),
						cf = CFrame.new(0, -4000, 0),
						size = Vector3.new(1, 1, 1),
						alpha = k.alpha,
					},
					folder,
					{ soft = true, shadow = false }
				)
			end
			pool.free[i] = slot
		end
		pools[name] = pool
	end
	local live = {}
	local function drop(p)
		if p.slot.group then
			p.slot.group.visible = false
			Scene.pose(p.slot.group)
		else
			Scene.move(p.slot.part, Scene.FAR)
		end
		table.insert(pools[p.kind].free, p.slot)
	end
	local function add(p)
		local pool = pools[p.kind]
		local slot = table.remove(pool.free)
		if not slot then
			return -- 出しすぎたら、新しい粒をあきらめる
		end
		p.slot, p.age = slot, 0
		p.flat = p.flat or pool.look.flat
		if p.tint then
			slot.part.Color = Shapes.hex(p.tint)
		end
		table.insert(live, p)
	end
	local function r(s: number)
		return (random() - 0.5) * s
	end

	local E = {}
	function E.reset()
		for _, p in live do
			drop(p)
		end
		live = {}
	end
	function E.dust(x, z, n: number?, power: number?, base: number?)
		local k = power or 1
		for _ = 1, n or 8 do
			add({
				kind = "puff",
				x = x + r(10),
				y = (base or 0) + 4,
				z = z + r(10),
				vx = r(110) * k,
				vy = 20 + random() * 45,
				vz = r(110) * k,
				g = 60,
				life = 0.45 + random() * 0.3,
				size = 5 + random() * 5,
				spin = 0,
			})
		end
	end
	-- 葉っぱや水しぶき。look: leaf / water
	function E.splash(x, z, look: string, n: number?)
		local leaf = look == "leaf"
		for _ = 1, n or 12 do
			local a = random() * 6.28
			add({
				kind = if leaf then "leaf" else "drop",
				x = x + r(16),
				y = if leaf then 30 else 3,
				z = z + r(16),
				vx = math.cos(a) * 70,
				vy = 60 + random() * 70,
				vz = math.sin(a) * 70,
				g = if leaf then 150 else 300,
				life = 0.55 + random() * 0.3,
				size = 3 + random() * 2.5,
				spin = r(16),
			})
		end
	end
	-- look: CHIPS の種類。face を渡すと、その向きにそろえて伸ばす
	function E.chips(x, z, look: string, n: number?, base: number?, face)
		local c = CHIPS[look]
		for _ = 1, n or 10 do
			local a = random() * 6.28
			local v = c.out * (0.4 + random() * 0.8)
			add({
				kind = "chip",
				flat = c.flat,
				tint = c.colors[random(#c.colors)],
				yaw = if face then math.atan2(face.x, face.y) else a,
				x = x + r(18),
				y = (base or 0) + c.y + r(12),
				z = z + r(18),
				vx = math.cos(a) * v,
				vy = c.up * (0.5 + random()),
				vz = math.sin(a) * v,
				g = c.g,
				life = (c.life or 0.6) * (0.8 + random() * 0.5),
				size = c.size * (0.7 + random() * 0.6),
				spin = if face then 0 else r(12),
			})
		end
	end
	-- 向き face の方へ砂をまく
	function E.sand(x, z, face, n: number?)
		local count = n or 26
		for _ = 1, count do
			local a = math.atan2(face.y, face.x) + r(1.1)
			local v = if count > 1 then 120 + random() * 130 else 30
			add({
				kind = "puff",
				x = x + face.x * 14,
				y = if count > 1 then 14 else 48,
				z = z + face.y * 14,
				vx = math.cos(a) * v,
				vy = 40 + random() * 70,
				vz = math.sin(a) * v,
				g = 170,
				life = 0.5 + random() * 0.25,
				size = 2.5 + random() * 3.5,
				spin = 0,
			})
		end
	end
	function E.burst(x, z, base: number?)
		for i = 0, 8 do
			local a = i / 9 * math.pi * 2
			add({
				kind = "star",
				x = x,
				y = (base or 0) + 38,
				z = z,
				vx = math.cos(a) * 95,
				vy = 70 + r(60),
				vz = math.sin(a) * 95,
				g = 230,
				life = 0.6,
				size = 5 + random() * 3,
				spin = r(14),
			})
		end
	end
	function E.update(dt: number)
		for i = #live, 1, -1 do
			local p = live[i]
			p.age += dt
			if p.age >= p.life then
				drop(p)
				live[i] = live[#live]
				live[#live] = nil
				continue
			end
			p.vy -= p.g * dt
			p.x += p.vx * dt
			p.y = math.max(2, p.y + p.vy * dt)
			p.z += p.vz * dt
			local k = p.age / p.life
			local size = p.size * (if k < 0.25 then 0.4 + k * 2.4 else (1 - k) / 0.75)
			if p.slot.group then
				local g = p.slot.group
				g.visible = true
				Scene.set(g.position, p.x, p.y, p.z)
				Scene.set(g.rotation, -0.7, 0, p.spin * p.age)
				Scene.setAll(g.scale, size)
				Scene.pose(g)
			else
				local spin = p.spin * p.age
				p.slot.part.Size = Vector3.new(p.flat[1], p.flat[2], p.flat[3]) * (size * 2 * U)
				Scene.move(
					p.slot.part,
					CFrame.new(p.x * U, p.y * U, p.z * U)
						* (if p.yaw then CFrame.Angles(spin * 0.6, p.yaw, spin) else CFrame.Angles(-0.7, 0, spin))
				)
			end
		end
	end
	return E
end

return { createEffects = createEffects }
