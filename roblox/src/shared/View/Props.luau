-- 犯則で地面に現れるもの：わな、雲、転がる玉、土の盛り上がり、声の波紋、落とした小物。
-- 場外からの投げ込みは、この版では起きない（つかまった人が鬼になる）ので描かない。
local Config = require("../Logic/Config")
local Cosmetics = require("./Cosmetics")
local Scene = require("./Scene")
local Shapes = require("./Shapes")
local FOULS, TUNE = Config.FOULS, Config.TUNE
local ball, band, box, dome, pill, ring, tube =
	Shapes.ball, Shapes.band, Shapes.box, Shapes.dome, Shapes.pill, Shapes.ring, Shapes.tube
local U = Scene.U

-- くさい雲の見た目。色や粒の形はここだけで差し替えられる（文化圏・レーティング対応）
local CLOUD_LOOK = { color = "#9a5fd0", alpha = 0.38, star = "#ffe04a", puffs = 9, stars = 4 }
local SHINE = { reflect = 0.04 }

local function createProps(parent: Instance)
	local folder = Instance.new("Folder")
	folder.Name = "Props"
	folder.Parent = parent

	local make = {}
	function make.trap()
		local peel = {}
		for _, r in { 0, 90, 180, 270 } do
			table.insert(
				peel,
				pill("#ffd93b", 3, 9, { math.sin(math.rad(r)) * 7, 2.4, math.cos(math.rad(r)) * 7 }, { 78, r, 0 }, { 1, 1, 0.55 })
			)
		end
		local g = Scene.group()
		Scene.attach(
			g,
			{ peel, tube("#ffd93b", 1.6, 4, 9, { 0, 6, 0 }), ball("#7a5a20", { 1.9, 1.6, 1.9 }, { 0, 11, 0 }) },
			folder,
			SHINE
		)
		g.warn = Scene.group(g)
		Scene.attach(
			g.warn,
			ring("#ffffff", FOULS.trap.range - 1.5, 0.8, { 0, 1, 0 }, { 90, 0, 0 }),
			folder,
			{ alpha = 0.4, shadow = false }
		)
		return g
	end
	function make.cloud()
		local g = Scene.group()
		for _ = 1, CLOUD_LOOK.puffs do
			Scene.attach(
				Scene.group(g),
				ball(CLOUD_LOOK.color, { 1, 1, 1 }),
				folder,
				{ alpha = CLOUD_LOOK.alpha, shadow = false }
			)
		end
		for _ = 1, CLOUD_LOOK.stars do
			Scene.attach(
				Scene.group(g),
				Shapes.star(CLOUD_LOOK.star, 5),
				folder,
				{ material = Enum.Material.Neon, shadow = false }
			)
		end
		return g
	end
	function make.ball()
		local r = TUNE.propRadius
		local g = Scene.group()
		Scene.attach(
			g,
			{
				ball("#ff7a3d", { r, r, r }),
				ring("#ffffff", r, 1.2),
				ring("#ffffff", r, 1.2, nil, { 0, 60, 0 }),
				ring("#ffffff", r, 1.2, nil, { 0, 120, 0 }),
			},
			folder,
			SHINE
		)
		return g
	end
	-- 地中のドグ：盛り土の先に、ヘルメットとランプだけがのぞく
	function make.mound()
		local g = Scene.group()
		g.heap = Scene.group(g)
		Scene.attach(
			g.heap,
			{
				ball("#9a6a3c", { 21, 11, 21 }),
				ball("#b9834e", { 8, 7, 8 }, { 11, 5, 7 }),
				ball("#7d5530", { 7, 6, 7 }, { -12, 4, 5 }),
				ball("#b9834e", { 6, 6, 6 }, { -3, 8, -10 }),
			},
			folder
		)
		g.hat = Scene.group(g)
		Scene.attach(
			g.hat,
			{
				dome("#ffc21f", 15, { 0, 7, 0 }, { 4, 0, 0 }, { 1, 0.9, 1 }),
				band("#e09a10", 15.4, 2, { 0, 7.4, 0 }, { 94, 0, 0 }),
				tube("#5b5568", 5, 6, 6, { 0, 13, 13 }, { 74, 0, 0 }),
				ball("#fffbd6", { 5, 5, 2.8 }, { 0, 14, 16.4 }, { -16, 0, 0 }),
			},
			folder,
			SHINE
		)
		Scene.attach(
			g.hat,
			{ Shapes.cone("#fff3a0", 30, 74, { 0, 1.4, 44 }, { -90, 0, 0 }, { 1, 1, 0.01 }) },
			folder,
			{ alpha = 0.6, shadow = false, material = Enum.Material.Neon }
		)
		return g
	end
	function make.leaf()
		local g = Scene.group()
		Scene.attach(
			g,
			{
				ball("#5fae3f", { 8, 1.4, 12 }, { 0, 0, 6 }, { -18, 0, 0 }),
				box("#3f7f2a", { 1.4, 1.8, 24 }, { 0, 0.9, 6 }, { -18, 0, 0 }),
			},
			folder,
			SHINE
		)
		return g
	end

	-- 種類ごとに使い回す。i 番目を取り出して表示する
	local pools = {}
	local function use(kind: string, i: number)
		local pool = pools[kind]
		if not pool then
			pool = {}
			pools[kind] = pool
		end
		if not pool[i] then
			if make[kind] then
				pool[i] = make[kind]()
			else -- 小物は、形の名前がそのまま種類になる
				pool[i] = Scene.group()
				Scene.attach(pool[i], Cosmetics.trinketParts(kind), folder, SHINE)
			end
		end
		pool[i].visible = true
		return pool[i]
	end

	local waves = {}
	local P = {}
	function P.hide()
		for _, pool in pools do
			for _, g in pool do
				g.visible = false
			end
		end
	end
	function P.flush()
		for _, pool in pools do
			for _, g in pool do
				if g.visible or g.shown ~= false then
					Scene.pose(g)
				end
			end
		end
	end
	function P.reset()
		for _, w in waves do
			for _, p in w.parts do
				p:Destroy()
			end
		end
		waves = {}
		P.hide()
		P.flush()
	end
	function P.leafOver(i: number, x, y, z)
		Scene.set(use("leaf", i).position, x, y, z)
	end
	-- 声の波紋：広がる輪
	function P.wave(x, z, range: number)
		local parts = {}
		for i = 1, 28 do
			parts[i] = Scene.solid(box("#ffe14d", { 4, 0.4, 4 }), folder, { material = Enum.Material.Neon, shadow = false })[1]
		end
		table.insert(waves, { parts = parts, x = x, z = z, range = range, age = 0 })
	end
	-- trinketOf: 持ち主の id から、落ちた小物の形を引く
	function P.update(world, dt: number, trinketOf: (string) -> string)
		P.hide()
		local t = world.clock
		for i, p in world.traps do
			local g = use("trap", i)
			Scene.set(g.position, p.x, p.z or 0, p.y)
			g.warn.visible = p.arm <= 0
		end
		for i, c in world.clouds do
			local g = use("cloud", i)
			local k = math.min(1, (FOULS.cloud.time - c.left) * 4) * math.min(1, c.left * 3)
			Scene.set(g.position, c.x, c.z or 0, c.y)
			for n, m in g.children do
				local j = n - 1
				local a = j * 2.4 + t * 0.7
				local star = j >= CLOUD_LOOK.puffs
				local r = FOULS.cloud.range * (if star then 0.6 else 0.25 + (j % 3) * 0.2)
				Scene.set(
					m.position,
					math.cos(a) * r,
					(if star then 46 else 14 + (j % 4) * 8) + math.sin(t * 3 + j) * 4,
					math.sin(a) * r
				)
				Scene.setAll(m.scale, math.max(0.01, k * (if star then 1 else 15 + (j % 3) * 4)))
				if star then
					Scene.set(m.rotation, -0.6, 0, t * 3 + j)
				end
			end
		end
		for i, p in world.props do
			local g = use("ball", i)
			Scene.set(g.position, p.x, TUNE.propRadius, p.y)
			if p.left > 0 then -- 転がる向きへ回す
				g.roll = (g.roll or 0) + FOULS.kick.speed / TUNE.propRadius * dt
				Scene.set(g.rotation, 0, math.atan2(p.dir.x, p.dir.y), 0)
				-- Rx*Ry*Rz の順なので、向きを付けてから回すには、いったん行列で求める
				local x, y, z = (CFrame.Angles(0, math.atan2(p.dir.x, p.dir.y), 0) * CFrame.Angles(g.roll, 0, 0)):ToEulerAnglesXYZ()
				Scene.set(g.rotation, x, y, z)
			end
		end
		-- 落ちた小物・飛んでいる小物・手に持った小物
		local count = {}
		local function lay(owner: string, x, y, z, a, b, c, size: number)
			local kind = trinketOf(owner)
			count[kind] = (count[kind] or 0) + 1
			local g = use(kind, count[kind])
			Scene.set(g.position, x, y, z)
			Scene.set(g.rotation, a, b, c)
			Scene.setAll(g.scale, size)
		end
		for _, p in world.trinkets do
			if p.foul then
				lay(p.owner, p.x, p.z + 12, p.y, t * 14, t * 9, 0, 1.2)
			else
				lay(p.owner, p.x, p.z + 4 + math.abs(math.sin(t * 3 + p.id)) * 5, p.y, 0, t * 1.6 + p.id, 0, 1.35)
			end
		end
		local mounds = 0
		for _, a in world.actors do
			if a.holding then
				lay(
					a.holding,
					a.x + a.face.x * 17 - a.face.y * 9,
					a.z + 20,
					a.y + a.face.y * 17 + a.face.x * 9,
					0,
					math.atan2(a.face.x, a.face.y),
					0,
					1
				)
			end
			if a.motion and a.motion.kind == "burrow" then
				mounds += 1
				local g = use("mound", mounds)
				Scene.set(g.position, a.x, 0, a.y)
				g.heap.rotation.y = t * 6
				g.heap.scale.y = 1 + math.sin(t * 24) * 0.16
				Scene.set(g.hat.rotation, 0, math.atan2(a.face.x, a.face.y), math.sin(t * 20) * 0.12)
				g.hat.position.y = 2 + math.sin(t * 15) * 2
			end
		end
		for i = #waves, 1, -1 do
			local w = waves[i]
			w.age += dt
			local k = w.age / 0.8
			if k >= 1 then
				for _, p in w.parts do
					p:Destroy()
				end
				table.remove(waves, i)
				continue
			end
			local r = math.max(1, k * w.range)
			for n, p in w.parts do
				local a = n / #w.parts * math.pi * 2
				p.Size = Vector3.new(r * 0.07 + 0.4, 0.4, r * 2 * math.pi / #w.parts * 0.9) * U
				p.Transparency = k
				Scene.move(
					p,
					CFrame.new((w.x + math.cos(a) * r) * U, 2 * U, (w.z + math.sin(a) * r) * U) * CFrame.Angles(0, -a, 0)
				)
			end
		end
	end
	return P
end

return { createProps = createProps, CLOUD_LOOK = CLOUD_LOOK }
