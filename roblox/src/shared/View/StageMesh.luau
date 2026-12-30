-- ステージの3D表示（障害物と、通り抜けられる場所）。地面は Ground、場外の景色は Scenery。
-- 障害物の足元は当たり判定の矩形と一致させ、tall のものはホー先生の目より高くする。部品はすべて飾りで、当たり判定を持たない。
local Config = require("../Logic/Config")
local Geometry = require("../Logic/Geometry")
local List = require("../Logic/List")
local Rng = require("../Logic/Rng")
local Terrain = require("../Logic/Terrain")
local Ground = require("./Ground")
local Scene = require("./Scene")
local Scenery = require("./Scenery")
local Shapes = require("./Shapes")
local TERRAIN = Config.TERRAIN
local topAt = Geometry.topAt
local concealed = Terrain.concealed
local createRng = Rng.createRng
local ball, box, cone, dome, leafy, ring, tube =
	Shapes.ball, Shapes.box, Shapes.cone, Shapes.dome, Shapes.leafy, Shapes.ring, Shapes.tube
local U = Scene.U

local createFlow

-- 坂の上面に張る板と、左右のふち
local function plank(o, w, d, color, thick, inset)
	if inset == nil then
		inset = 0
	end
	local axis = o.rise.axis
	local from = o.rise.from
	local to = o.rise.to
	local run = if axis == "x" then w else d
	local len = List.hypot(run, to - from)
	local tilt = math.atan2(to - from, run) * 180 / math.pi
	local y = (from + to) / 2 - thick / 2
	return if axis == "x"
		then box(color, { len, thick, d - inset }, { 0, y, 0 }, { 0, 0, tilt }, 1)
		else box(color, { w - inset, thick, len }, { 0, y, 0 }, { -tilt, 0, 0 }, 1)
end

local function rails(o, w, d, color, height)
	local across = if o.rise.axis == "x" then d else w
	return List.map({ -1, 1 }, function(s)
		local g = plank(o, w, d, color, height, across - 3)
		local shift = s * (across / 2 - 1.5)
		return Shapes.translate(g, if o.rise.axis == "x" then 0 else shift, height, if o.rise.axis == "x" then shift else 0)
	end)
end

local BUILD = {
	shed = function(o, w, d)
		local wall = { box("#c3cedb", { w, 46, d }, { 0, 23, 0 }, nil, 2) }
		for x = -w / 2 + 7, w / 2 - 3 - 1e-9, 9 do
			table.insert(wall, box("#a9b6c8", { 2, 42, 1.4 }, { x, 23, d / 2 + 0.2 }))
		end
		table.insert(wall, box("#6f7f99", { 38, 34, 2 }, { 0, 17, d / 2 + 0.6 }, nil, 0.8))
		table.insert(wall, box("#4b5872", { 1.5, 32, 1 }, { 0, 17, d / 2 + 2 }))
		table.insert(wall, box("#e8edf4", { 3, 7, 2 }, { -5, 17, d / 2 + 2 }))
		table.insert(wall, box("#e8edf4", { 3, 7, 2 }, { 5, 17, d / 2 + 2 }))
		local pitch = math.atan2(16, d / 2 + 3)
		local len = List.hypot(16, d / 2 + 3) + 2
		for _, s in { 1, -1 } do
			table.insert(
				wall,
				box(
					if s > 0 then "#d9584a" else "#c94c40",
					{ w + 8, 5, len },
					{ 0, 53, s * (d / 2 + 3) / 2 },
					{ s * pitch * 180 / math.pi, 0, 0 },
					1.6
				)
			)
			for x = -w / 2, w / 2, 13 do
				table.insert(
					wall,
					box("#ee7a68", { 2.6, 6.4, len }, { x, 53.4, s * (d / 2 + 3) / 2 }, { s * pitch * 180 / math.pi, 0, 0 }, 1)
				)
			end
		end
		table.insert(wall, box("#a83a32", { w + 9, 5, 6 }, { 0, 62, 0 }, nil, 2))
		return { matte = wall }
	end,
	hedge = function(o, w, d)
		-- 刈り込んだ形はそのまま、表面にだけ葉を植える
		local leaf = { box("#3f8a3d", { w - 2, 49, d - 2 }, { 0, 24.5, 0 }, nil, 8) }
		for x = -w / 2 + 9, w / 2 - 4 - 1e-9, 13 do
			for z = -d / 2 + 9, d / 2 - 4 - 1e-9, 13 do
				for _, y in { 8, 21, 34, 43 } do
					if y < 40 and math.abs(x) < w / 2 - 16 and math.abs(z) < d / 2 - 16 then
						continue
					end
					table.insert(leaf, leafy("#57a84e", { 9.5, 8, 9.5 }, { x, y, z }, 26, 6.5)[2])
				end
			end
		end
		local flowers = {}
		local rng = createRng(o.x)
		for i = 0, 13 do
			local at = { (rng() - 0.5) * (w - 12), 50.5, (rng() - 0.5) * (d - 12) }
			table.insert(flowers, ball(if i % 3 ~= 0 then "#ffffff" else "#ff9fb2", { 2.6, 1.8, 2.6 }, at, nil, 8))
		end
		return { leaf = leaf, matte = flowers }
	end,
	tree = function(o, w, d)
		return {
			matte = {
				box("#c98a5a", { w, 16, d }, { 0, 8, 0 }, nil, 3),
				box("#6d4a30", { w - 8, 2, d - 8 }, { 0, 16, 0 }),
				tube("#8a5c3b", 9, 12, 36, { 0, 32, 0 }),
				tube("#8a5c3b", 4, 5, 20, { 9, 44, 2 }, { 0, 0, -40 }),
			},
			leaf = {
				leafy("#58a94c", { 30, 25, 27 }, { 0, 66, 0 }, 260, 9),
				leafy("#74c25c", { 19, 16, 18 }, { -9, 84, -2 }, 130, 8),
				leafy("#68b855", { 18, 15, 17 }, { 16, 76, 4 }, 120, 8),
				leafy("#4d9b46", { 17, 14, 16 }, { -18, 60, 8 }, 110, 8),
			},
		}
	end,
	gym = function(o, w, d)
		local p = {}
		local xs = List.map({ 0, 1, 2, 3 }, function(i)
			return -w / 2 + 3 + i * (w - 6) / 3
		end)
		local zs = { -d / 2 + 3, 0, d / 2 - 3 }
		for _, x in xs do
			for _, z in zs do
				table.insert(p, tube(if z then "#3b86cf" else "#58a5e4", 2.4, 2.4, 50, { x, 25, z }))
				table.insert(p, ball("#ffd04a", { 3.4, 3.4, 3.4 }, { x, 50, z }, nil, 10))
			end
		end
		for _, y in { 26, 48 } do
			for _, z in zs do
				table.insert(p, tube("#f3b53a", 2, 2, w - 6, { 0, y, z }, { 0, 0, 90 }))
			end
			for _, x in xs do
				table.insert(p, tube("#e8604f", 2, 2, d - 6, { x, y, 0 }, { 90, 0, 0 }))
			end
		end
		return { gloss = p }
	end,
	-- 坂道：断面が三角の土台。o.rise の向きに合わせて高い側が決まる
	ramp = function(o, w, d)
		local n = 6
		local p = {}
		for i = 0, n - 1 do
			local x, z =
				table.unpack(if o.rise.axis == "x" then { -w / 2 + w * (i + 0.5) / n, 0 } else { 0, -d / 2 + d * (i + 0.5) / n })
			local h = math.max(1, topAt(o, o.x + w / 2 + x, o.y + d / 2 + z))
			table.insert(
				p,
				box(
					"#a87848",
					if o.rise.axis == "x" then { w / n, h - 1, d - 3 } else { w - 3, h - 1, d / n },
					{ x, (h - 1) / 2, z }
				)
			)
		end
		table.insert(p, plank(o, w, d, "#d8a468", 3))
		table.insert(p, rails(o, w, d, "#f6bd41", 3))
		return { matte = p }
	end,
	chute = function(o, w, d)
		local p = { plank(o, w, d, "#ff9a4d", 3), rails(o, w, d, "#ff6f61", 9) }
		for _, k in { 0.25, 0.6 } do
			-- 支柱
			local x, z = table.unpack(if o.rise.axis == "x" then { -w / 2 + w * k, 0 } else { 0, -d / 2 + d * k })
			local h = topAt(o, o.x + w / 2 + x, o.y + d / 2 + z)
			for _, s in { -1, 1 } do
				table.insert(
					p,
					tube(
						"#3b86cf",
						2,
						2,
						h,
						if o.rise.axis == "x" then { x, h / 2, s * (d / 2 - 3) } else { s * (w / 2 - 3), h / 2, z }
					)
				)
			end
		end
		return { gloss = p }
	end,
	podium = function(o, w, d)
		local h = o.top
		return {
			matte = {
				box("#e9edf3", { w, h - 4, d }, { 0, (h - 4) / 2, 0 }, nil, 2.5),
				box("#5fa8e8", { w + 3, 5, d + 3 }, { 0, h - 2.5, 0 }, nil, 2),
				ball("#ffd04a", { 9, 9, 1.4 }, { 0, h / 2 - 2, d / 2 }, nil, 20),
			},
		}
	end,
	-- 回る遊具：丸い籠。回転は createStage の update で付ける
	spinner = function(o, w)
		local r = w / 2
		local p =
			{ tube("#6f7f99", 3.4, 3.4, o.top + 8, { 0, (o.top + 8) / 2, 0 }), ball("#ffd04a", { 5, 5, 5 }, { 0, o.top + 9, 0 }) }
		List.forEach({ "#ef5b50", "#f6bd41", "#4f9be6", "#5fc48a", "#ef5b50", "#f6bd41", "#4f9be6", "#5fc48a" }, function(c, i)
			local a = i * math.pi / 4
			table.insert(p, tube(c, 2.2, 2.2, o.top - 6, { math.cos(a) * (r - 2), o.top / 2 + 1, math.sin(a) * (r - 2) }))
		end)
		for _, y in { 5, o.top / 2, o.top - 2 } do
			table.insert(p, ring("#f4f6fa", r - 2, 2.2, { 0, y, 0 }, { 90, 0, 0 }))
		end
		for _, a in { 0, 45, 90, 135 } do
			table.insert(p, tube("#f4f6fa", 1.6, 1.6, w - 4, { 0, o.top - 2, 0 }, { 90, a, 0 }))
		end
		return { gloss = p }
	end,
	tires = function(o, w, d)
		local n = List.round(w / 32)
		local p = {}
		local colors = { "#ef5b50", "#f6bd41", "#4f9be6" }
		for i = 0, n - 1 do
			local x = -w / 2 + w / n * (i + 0.5)
			local r = w / n / 2 - 5
			table.insert(p, ring("#3b3645", r, 5, { x, 5, 0 }, { 90, 0, 0 }, { 1, d / 2 / (r + 5), 1 }))
			table.insert(p, ring(colors[i % 3 + 1], r, 5, { x, 13.5, 0 }, { 90, 0, 0 }, { 1, d / 2 / (r + 5), 1 }))
		end
		return { gloss = p }
	end,
	flowers = function(o, w, d)
		local p = { box("#b96f45", { w, 11, d }, { 0, 5.5, 0 }, nil, 2.5), box("#5d3f2b", { w - 7, 2, d - 7 }, { 0, 10.6, 0 }) }
		local rng = createRng(3)
		for x = -w / 2 + 9, w / 2 - 5 - 1e-9, 9 do
			for _, z in { -5, 5 } do
				local px, pz, h = x + rng() * 3, z + rng() * 2, 17 + rng() * 5
				table.insert(p, tube("#4c9a4a", 0.8, 0.8, h - 10, { px, (h + 10) / 2, pz }, nil, nil, 5))
				local col = ({ "#ff7f98", "#ffd84d", "#ffffff", "#c08bff" })[math.floor(rng() * 4) + 1]
				for k = 0, 4 do
					table.insert(
						p,
						ball(col, { 2, 1.1, 2 }, { px + math.cos(k * 1.257) * 2.3, h, pz + math.sin(k * 1.257) * 2.3 }, nil, 6)
					)
				end
				table.insert(p, ball("#ffb52e", { 1.4, 1.4, 1.4 }, { px, h + 0.6, pz }, nil, 6))
			end
		end
		return { matte = p }
	end,
	-- 公園
	-- 噴水の受け皿。水は animated の側（createJet）で動かす
	fountain = function(o, w)
		local r = w / 2
		local rim = {}
		for i = 0, 13 do
			table.insert(
				rim,
				ball(
					if i % 2 ~= 0 then "#e6ebf2" else "#cfd8e4",
					{ r * 0.225, 6, 6 },
					{ math.cos(i * math.pi / 7) * (r - 5), o.top - 4, math.sin(i * math.pi / 7) * (r - 5) },
					{ 0, 90 - i * 180 / 7, 0 },
					12
				)
			)
		end
		return {
			matte = { tube("#d8dfe9", r - 3, r - 1, o.top - 3, { 0, (o.top - 3) / 2, 0 }, nil, nil, 36), rim },
			gloss = {
				tube("#63bdea", r - 9, r - 9, 2, { 0, o.top - 2, 0 }, nil, nil, 36),
				tube("#eef2f7", 5, 9, 20, { 0, o.top + 8, 0 }),
				dome("#cfd8e4", 19, { 0, o.top + 26, 0 }, { 180, 0, 0 }, { 1, 0.42, 1 }),
				tube("#7fd0f4", 17, 17, 1.4, { 0, o.top + 25.6, 0 }),
				ball("#ffd04a", { 4.4, 5.4, 4.4 }, { 0, o.top + 28, 0 }, nil, 12),
			},
		}
	end,
	bridge = function(o, w, d)
		local p = {}
		for z = -d / 2 + 5, d / 2 - 1e-9, 10 do
			table.insert(
				p,
				box(
					if bit32.band(math.floor(z / 10), 1) ~= 0 then "#c5794a" else "#d38a58",
					{ w, 3, 9 },
					{ 0, o.top - 1.5, z },
					nil,
					1
				)
			)
		end
		for _, x in { -w / 2 + 2, w / 2 - 2 } do
			table.insert(p, box("#8f4a33", { 4, o.top - 2, d }, { x, (o.top - 2) / 2, 0 }))
			table.insert(p, box("#e0503f", { 2.6, 2.6, d }, { x, o.top + 12, 0 }, nil, 1))
			for z = -d / 2 + 3, d / 2, (d - 6) / 4 do
				table.insert(p, tube("#e0503f", 1.8, 1.8, 14, { x, o.top + 6, z }))
				table.insert(p, ball("#ffd04a", { 2.4, 2.4, 2.4 }, { x, o.top + 15, z }, nil, 8))
			end
		end
		return { matte = p }
	end,
	-- 登れる木：幹の途中に見張り台があり、その上を葉が包む
	climbtree = function(o, w, d)
		local rung = List.flatMap({ 10, 21, 32 }, function(y)
			return List.map(
				{ { 0, d / 2 - 7, 0 }, { w / 2 - 7, 0, 90 }, { 0, -d / 2 + 7, 0 }, { -w / 2 + 7, 0, 90 } },
				function(arg)
					local x = arg[1]
					local z = arg[2]
					local r = arg[3]
					return box("#ffd04a", { 15, 3, 3.4 }, { x, y, z }, { 0, r, 0 }, 1)
				end
			)
		end)
		return {
			matte = {
				tube("#8a5c3b", w / 2 - 9, w / 2 - 5, o.top - 4, { 0, (o.top - 4) / 2, 0 }),
				rung,
				box("#c98a5a", { w, 4, d }, { 0, o.top - 2, 0 }, nil, 1.5),
				tube("#7a5034", 4, 6, 58, { 0, o.top + 28, -d / 2 + 6 }),
				List.map({ -1, 1 }, function(k)
					return ball("#ff6b57", { 4.4, 4.4, 4.4 }, { k * 27, o.top + 26, 13 }, nil, 10)
				end),
			},
			leaf = {
				leafy("#5db052", { 33, 13, 30 }, { 0, o.top + 52, 0 }, 230, 9),
				leafy("#78c868", { 22, 15, 21 }, { -12, o.top + 62, -4 }, 130, 8),
				leafy("#68b95a", { 19, 13, 18 }, { 15, o.top + 60, 6 }, 110, 8),
				List.flatMap({ 0, 1, 2, 3, 4, 5, 6, 7 }, function(i)
					return leafy(
						if i % 2 ~= 0 then "#7cc764" else "#55a84c",
						{ 13, 15, 13 },
						{ math.cos(i * 0.785) * 27, o.top + 30 + i % 3 * 7, math.sin(i * 0.785) * 26 },
						64,
						8,
						10
					)
				end),
			},
		}
	end,
	kiosk = function(o, w, d)
		local p = {
			box("#fbe9c9", { w, 44, d }, { 0, 22, 0 }, nil, 2),
			box("#5a4a66", { w - 22, 20, 2 }, { 0, 27, d / 2 + 0.4 }, nil, 1),
			box("#c98a5a", { w - 14, 4, 9 }, { 0, 16, d / 2 + 4 }, nil, 1),
		}
		local n = 7
		for i = 0, n - 1 do
			table.insert(
				p,
				box(
					if i % 2 ~= 0 then "#ffffff" else "#ef5b50",
					{ (w + 10) / n, 4, 24 },
					{ -(w + 10) / 2 + (w + 10) / n * (i + 0.5), 43, d / 2 + 8 },
					{ 22, 0, 0 },
					1
				)
			)
		end
		table.insert(p, box("#e0503f", { w + 8, 8, d + 6 }, { 0, 48, -2 }, nil, 3))
		-- 屋根の上のソフトクリーム
		table.insert(p, cone("#e8ad5e", 9, 22, { 0, 62, 0 }, { 180, 0, 0 }))
		table.insert(p, ball("#fff7ea", { 11, 7, 11 }, { 0, 76, 0 }))
		table.insert(p, ball("#ffd9e2", { 8.4, 6, 8.4 }, { 0, 83, 0 }))
		table.insert(p, ball("#fff7ea", { 5, 6, 5 }, { 0, 90, 0 }))
		return { matte = p }
	end,
	bench = function(o, w, d)
		local long = math.max(w, d)
		local wide = w > d
		local function at(a, y, b2)
			return if wide then { a, y, b2 } else { b2, y, a }
		end

		local function size(a, y, b2)
			return if wide then { a, y, b2 } else { b2, y, a }
		end

		local deep = math.min(w, d)
		local p = List.map({ -1, 0, 1 }, function(k)
			return box(
				if k then "#c5794a" else "#d38a58",
				size(long, 3.4, deep / 3 - 1),
				at(0, o.top - 1.7, k * deep / 3),
				nil,
				1.2
			)
		end)
		for _, k in { -1, 1 } do
			table.insert(p, box("#4b5872", size(4, o.top - 3, deep - 4), at(k * (long / 2 - 9), (o.top - 3) / 2, 0), nil, 1))
		end
		return { matte = p }
	end,
	-- 体育館
	stage = function(o, w, d)
		local p = {
			box("#8a5a38", { w, o.top - 4, d }, { 0, (o.top - 4) / 2, 0 }),
			box("#e0ab6b", { w + 2, 4, d + 2 }, { 0, o.top - 2, 0 }, nil, 1),
		}
		for x = -w / 2 + 25, w / 2 - 1e-9, 50 do
			table.insert(p, box("#6f4527", { 40, o.top - 13, 1.6 }, { x, o.top / 2 - 2, d / 2 + 0.4 }, nil, 0.6))
		end
		table.insert(p, box("#c4352f", { w + 2, 3, 1.6 }, { 0, o.top - 6, d / 2 + 1.4 }))
		table.insert(p, box("#7a4a2b", { 26, 24, 16 }, { 0, o.top + 12, -d / 2 + 26 }, nil, 2))
		table.insert(p, box("#e0ab6b", { 31, 3, 20 }, { 0, o.top + 25, -d / 2 + 26 }, { 8, 0, 0 }, 1))
		table.insert(p, ball("#ffd04a", { 6, 6, 1 }, { 0, o.top + 13, -d / 2 + 34.4 }, nil, 14)) -- 演台
		return { matte = p }
	end,
	seat = function(o, w, d)
		local p = {
			box("#6d7f9c", { w, o.top - 3, d }, { 0, (o.top - 3) / 2, 0 }),
			box("#dfe6ef", { w, 3, d }, { 0, o.top - 1.5, 0 }, nil, 0.8),
		}
		for z = -d / 2 + 13, d / 2 - 1e-9, 25 do
			table.insert(
				p,
				box(
					if math.floor(o.x + z * 2) % 3 ~= 0 then "#4f9be6" else "#f6bd41",
					{ w - 14, 2.4, 18 },
					{ 3, o.top + 0.4, z },
					nil,
					1
				)
			)
		end
		return { matte = p }
	end,
	panel = function(o, w, d)
		return {
			matte = {
				box("#4b5872", { w, 62, d }, { 0, 31, 0 }, nil, 2),
				box("#f6bd41", { w + 1, 5, d + 1 }, { 0, 60, 0 }, nil, 1.5),
			},
		}
	end,
	-- 跳び箱：上の段ほど幅が狭い
	vault = function(o, w, d)
		local p = {}
		for i = 0, 2 do
			table.insert(
				p,
				box(if i % 2 ~= 0 then "#f0c98c" else "#e2b26c", { w - i * 3, 6.6, d - i * 3 }, { 0, 3.4 + i * 7, 0 }, nil, 1)
			)
			table.insert(p, box("#6f4527", { math.min(16, w / 3), 2.4, d - i * 3 + 0.8 }, { 0, 4 + i * 7, 0 }, nil, 0.8))
		end
		table.insert(p, box("#f7f3ea", { w - 5, 7.4, d - 5 }, { 0, o.top - 3.7, 0 }, nil, 3))
		return { matte = p }
	end,
	lockers = function(o, w, d)
		local p = { box("#5f86b8", { w, 56, d }, { 0, 28, 0 }, nil, 1.5) }
		for i = 0, 4 do
			local x = -w / 2 + w / 5 * (i + 0.5)
			table.insert(
				p,
				box(if i % 2 ~= 0 then "#7fa5d3" else "#8fb3de", { w / 5 - 3, 50, 1.6 }, { x, 28, d / 2 + 0.4 }, nil, 0.6)
			)
			table.insert(p, box("#33465f", { 8, 1.6, 1 }, { x, 46, d / 2 + 1.6 }))
			table.insert(p, box("#33465f", { 8, 1.6, 1 }, { x, 42, d / 2 + 1.6 }))
			table.insert(p, ball("#ffd04a", { 1.6, 1.6, 1.6 }, { x + 7, 28, d / 2 + 2 }, nil, 8))
		end
		return { matte = p }
	end,
	-- ボールかご
	cart = function(o, w, d)
		local frame = {}
		for _, y in { 9, 42 } do
			for _, z in { -1, 1 } do
				table.insert(frame, tube("#4b5872", 1.7, 1.7, w, { 0, y, z * (d / 2 - 2) }, { 0, 0, 90 }))
			end
		end
		for _, x in { -1, -0.33, 0.33, 1 } do
			for _, z in { -1, 1 } do
				table.insert(frame, tube("#4b5872", 1.4, 1.4, 40, { x * (w / 2 - 2), 24, z * (d / 2 - 2) }))
			end
		end
		local balls = {}
		for _, v in { { 0, 17 }, { 1, 33 }, { 2, 48 } } do
			local layer = v[1]
			local y = v[2]
			for i = 0, 6 - layer - 1 do
				table.insert(
					balls,
					ball(
						({ "#ff8a3c", "#ffffff", "#4f9be6", "#f6bd41" })[(i + layer) % 4 + 1],
						{ 9.6, 9.6, 9.6 },
						{ (i % 3 - 1) * (w / 3 - 1) + layer * 3, y, (if i < 3 then -1 else 1) * (d / 4) },
						nil,
						14
					)
				)
			end
		end
		return { gloss = { frame, balls } }
	end,
	-- たたんだ卓球台のような、ついたて
	divider = function(o, w, d)
		local wide = w > d
		local n = List.round(math.max(w, d) / 45)
		local p = {}
		for i = 0, n - 1 do
			local a = -math.max(w, d) / 2 + math.max(w, d) / n * (i + 0.5)
			local l = math.max(w, d) / n - 3
			table.insert(
				p,
				box(
					if i % 2 ~= 0 then "#3f9d78" else "#38b28a",
					if wide then { l, 44, 7 } else { 7, 44, l },
					if wide then { a, 27, 0 } else { 0, 27, a },
					nil,
					1.5
				)
			)
			table.insert(
				p,
				box("#ffffff", if wide then { l, 2, 7.6 } else { 7.6, 2, l }, if wide then { a, 34, 0 } else { 0, 34, a })
			)
			table.insert(
				p,
				box("#4b5872", if wide then { 6, 6, d } else { w, 6, 6 }, if wide then { a, 3, 0 } else { 0, 3, a }, nil, 1)
			)
		end
		return { matte = p }
	end,
	-- 屋上
	-- 階段の出口
	stairhouse = function(o, w, d)
		local p = {
			box("#efe4cd", { w, 66, d }, { 0, 33, 0 }, nil, 2),
			box("#b9573f", { w + 8, 6, d + 8 }, { 0, 68, 0 }, nil, 1.5),
			box("#cbbda2", { w + 2, 8, d + 2 }, { 0, 4, 0 }),
		}
		table.insert(p, box("#3f7f8f", { 34, 48, 2 }, { -14, 25, d / 2 + 0.6 }, nil, 0.8))
		table.insert(p, box("#a9dcf5", { 18, 14, 1.4 }, { -14, 38, d / 2 + 1.6 }))
		table.insert(p, ball("#ffd04a", { 2, 2, 2 }, { -2, 24, d / 2 + 2.6 }, nil, 10))
		table.insert(p, box("#ffd04a", { 22, 16, 1.4 }, { 28, 40, d / 2 + 0.6 }, nil, 0.8))
		table.insert(p, box("#4b5872", { 14, 2, 1 }, { 28, 43, d / 2 + 1.6 }))
		table.insert(p, box("#4b5872", { 10, 2, 1 }, { 28, 37, d / 2 + 1.6 }))
		table.insert(p, tube("#7a8aa5", 1.4, 1.4, 34, { w / 2 - 12, 88, 0 }))
		for _, y in { 78, 88, 98 } do -- アンテナ
			table.insert(p, box("#7a8aa5", { 26 - (y - 78) * 0.5, 1.6, 1.6 }, { w / 2 - 12, y, 0 }))
		end
		return { matte = p }
	end,
	-- 貯水タンク：足場のはしごをよじ登って、丸い槽の上に立つ
	tank = function(o, w, d)
		local r = w / 2 - 5
		local p = {}
		for _, x in { -1, 1 } do
			for _, z in { -1, 1 } do
				table.insert(p, tube("#4b5872", 2.4, 2.4, 14, { x * (r - 8), 7, z * (r - 8) }))
			end
		end
		table.insert(p, tube("#8fc4de", r, r, o.top - 14, { 0, 12 + (o.top - 14) / 2, 0 }, nil, nil, 32))
		table.insert(p, tube("#dff0f7", r + 2, r + 2, 3, { 0, o.top - 1.5, 0 }, nil, nil, 32))
		for _, y in { 18, 32 } do
			table.insert(p, ring("#6fa9c8", r, 1.4, { 0, y, 0 }, { 90, 0, 0 }))
		end
		for _, a in { 0, 90, 180, 270 } do
			for _, y in { 8, 19, 30, 41 } do
				local s, c = math.sin(a * math.pi / 180), math.cos(a * math.pi / 180)
				table.insert(p, box("#ffd04a", { 16, 2.6, 3 }, { s * (r + 3), y, c * (r + 3) }, { 0, a, 0 }, 0.8))
			end
		end
		return { gloss = p }
	end,
	deck = function(o, w, d)
		local p = { box("#7a5034", { w - 4, o.top - 5, d - 4 }, { 0, (o.top - 5) / 2, 0 }) }
		for z = -d / 2 + 5, d / 2 - 1e-9, 10 do
			table.insert(
				p,
				box(
					if bit32.band(math.floor(z / 10), 1) ~= 0 then "#c5794a" else "#d38a58",
					{ w + 2, 4, 9 },
					{ 0, o.top - 2, z },
					nil,
					0.8
				)
			)
		end
		for x = -w / 2 + 6, w / 2 - 1e-9, 13 do
			table.insert(p, box("#a8643c", { 9, o.top - 6, 2 }, { x, (o.top - 6) / 2, d / 2 - 0.6 }))
			table.insert(p, box("#a8643c", { 9, o.top - 6, 2 }, { x, (o.top - 6) / 2, -d / 2 + 0.6 }))
		end
		return { matte = p }
	end,
	-- 太陽光パネル：つるつるの坂
	solar = function(o, w, d)
		local p = { plank(o, w, d, "#e8edf4", 4), rails(o, w, d, "#aab6c6", 3) }
		local tilt = math.atan2(o.rise.to - o.rise.from, w) * 180 / math.pi
		for i = 0, 3 do
			for j = 0, 2 do
				local x = -w / 2 + w / 4 * (i + 0.5)
				table.insert(
					p,
					box(
						if (i + j) % 2 ~= 0 then "#2f4f9a" else "#3a5fb0",
						{ w / 4 - 3, 1.2, (d - 10) / 3 - 2 },
						{ x, topAt(o, o.x + w / 2 + x, o.y) + 0.3, (j - 1) * (d - 10) / 3 },
						{ 0, 0, tilt }
					)
				)
			end
		end
		for _, s in { -1, 1 } do
			table.insert(p, tube("#4b5872", 2, 2, 20, { -w / 4, 10, s * (d / 2 - 4) }))
		end
		return { gloss = p }
	end,
	-- 屋上の回る換気扇。回転は createStage の update で付ける
	vent = function(o, w)
		local r = w / 2
		local p = { tube("#7a8aa5", r - 7, r - 3, 14, { 0, 7, 0 }) }
		for i = 0, 13 do
			local a = i * math.pi / 7
			table.insert(
				p,
				ball(
					if i % 2 ~= 0 then "#e8edf4" else "#9fb0c4",
					{ 2.4, 15, 8 },
					{ math.cos(a) * (r - 7), 28, math.sin(a) * (r - 7) },
					{ 0, 90 - i * 180 / 7 + 34, 0 },
					10
				)
			)
		end
		table.insert(p, tube("#c3cedb", r - 6, r - 1, 4, { 0, 15, 0 }))
		table.insert(p, dome("#c3cedb", r - 5, { 0, 39, 0 }, nil, { 1, 0.4, 1 }))
		table.insert(p, ball("#ef5b50", { 4, 4, 4 }, { 0, 48, 0 }, nil, 12))
		return { gloss = p }
	end,
	-- 室外機。上に配管が通り、先生の目より高い
	aircon = function(o, w, d)
		local wide = w > d
		local p = {
			box("#eef2f5", { w, 44, d }, { 0, 24, 0 }, nil, 3),
			box("#7a8aa5", { w - 6, 5, d - 6 }, { 0, 2, 0 }),
			box("#c3cedb", { w + 2, 5, d + 2 }, { 0, 47, 0 }, nil, 1.5),
		}
		for _, k in { -1, 1 } do
			for _, s in { -1, 1 } do
				local at = if wide then { k * w * 0.23, 25, s * (d / 2 + 0.6) } else { s * (w / 2 + 0.6), 25, k * d * 0.23 }
				local rot = if wide then { 90, 0, 0 } else { 0, 0, 90 }
				table.insert(p, tube("#4b5872", 14, 14, 1.6, at, rot, nil, 24))
				table.insert(p, tube("#6f7f99", 4, 4, 2.6, at, rot, nil, 12))
				for _, q in { 0, 45, 90, 135 } do
					table.insert(
						p,
						box(
							"#93a2b8",
							if wide then { 26, 1.6, 2.4 } else { 2.4, 26, 1.6 },
							at,
							if wide then { 0, 0, q } else { q, 0, 0 }
						)
					)
				end
			end
		end
		return { matte = p }
	end,
	pipe = function(o, w, d)
		local p = {}
		for _, z in { -1, 1 } do
			table.insert(
				p,
				tube(if z > 0 then "#ef8a4a" else "#7a9ab8", 4.4, 4.4, w, { 0, o.top - 5, z * (d / 2 - 5) }, { 0, 0, 90 })
			)
		end
		for x = -w / 2 + 8, w / 2 - 1e-9, (w - 16) / 3 do
			table.insert(p, box("#4b5872", { 5, o.top - 3, d }, { x, (o.top - 3) / 2, 0 }, nil, 1))
		end
		return { gloss = p }
	end,
	-- プール
	-- 水路に渡した浮き島
	float = function(o, w, d)
		local p = { box("#ffd04a", { w, 6, d }, { 0, o.top - 3, 0 }, nil, 2.6) }
		local along = w > d
		for _, k in { -0.3, 0, 0.3 } do
			table.insert(
				p,
				box(
					"#ff8a3c",
					if along then { 5, 6.4, d - 1 } else { w - 1, 6.4, 5 },
					if along then { k * w, o.top - 2.9, 0 } else { 0, o.top - 2.9, k * d },
					nil,
					1.4
				)
			)
		end
		return { gloss = p }
	end,
	-- ウォータースライダーのやぐら
	tower = function(o, w, d)
		local p = {}
		for _, x in { -1, 1 } do
			for _, z in { -1, 1 } do
				table.insert(p, tube("#3b86cf", 3, 3, o.top, { x * (w / 2 - 4), o.top / 2, z * (d / 2 - 4) }))
				table.insert(p, tube("#3b86cf", 1.6, 1.6, 30, { x * (w / 2 - 4), o.top + 15, z * (d / 2 - 4) }))
			end
		end
		table.insert(p, box("#ffd04a", { w, 4, d }, { 0, o.top - 2, 0 }, nil, 1.4))
		for _, y in { 10, 22, 34 } do
			table.insert(p, box("#ffffff", { w - 6, 3, 3 }, { 0, y, d / 2 - 3 }, nil, 1))
			table.insert(p, box("#ffffff", { w - 6, 3, 3 }, { 0, y, -d / 2 + 3 }, nil, 1))
			table.insert(p, box("#ffffff", { 3, 3, d - 6 }, { w / 2 - 3, y, 0 }, nil, 1))
		end
		table.insert(p, cone("#ef5b50", w * 0.78, 20, { 0, o.top + 39, 0 }, { 0, 45, 0 }, nil, 4))
		return { gloss = p }
	end,
	-- 監視台：はしごで登る高いいす
	guard = function(o, w, d)
		local p = {}
		for _, x in { -1, 1 } do
			for _, z in { -1, 1 } do
				table.insert(p, box("#fffaf0", { 4, o.top, 4 }, { x * (w / 2 - 3), o.top / 2, z * (d / 2 - 3) }, nil, 1))
			end
		end
		table.insert(p, box("#ef5b50", { w, 4, d }, { 0, o.top - 2, 0 }, nil, 1.4))
		for _, y in { 11, 23, 35 } do
			for _, s in { -1, 1 } do
				table.insert(p, box("#ffd04a", { w - 6, 3, 3 }, { 0, y, s * (d / 2 - 3) }, nil, 1))
				table.insert(p, box("#ffd04a", { 3, 3, d - 6 }, { s * (w / 2 - 3), y, 0 }, nil, 1))
			end
		end
		table.insert(p, box("#fffaf0", { w - 6, 22, 3 }, { 0, o.top + 11, -d / 2 + 3 }, nil, 1.4))
		table.insert(p, ring("#ef5b50", 7, 2.4, { 0, o.top + 11, -d / 2 + 5.4 }))
		return { matte = p }
	end,
	shower = function(o, w, d)
		local p = {
			box("#5fa8b8", { w, 58, 6 }, { 0, 29, -d / 2 + 3 }),
			box("#fffaf0", { w + 6, 6, d + 6 }, { 0, 62, 0 }, nil, 2),
			box("#d7e6ea", { w, 4, d }, { 0, 2, 0 }, nil, 1),
		}
		for i = 0, 3 do
			table.insert(
				p,
				box(if i % 3 ~= 0 then "#e8f3f5" else "#4b8f9f", { 4, 58, d }, { -w / 2 + 2 + i * (w - 4) / 3, 30, 0 }, nil, 1)
			)
		end
		for i = 0, 2 do
			local x = -w / 2 + w / 3 * (i + 0.5)
			table.insert(p, tube("#aab6c6", 1.4, 1.4, 12, { x, 50, -d / 2 + 10 }, { 70, 0, 0 }))
			table.insert(p, cone("#c3cedb", 6, 6, { x, 46, -d / 2 + 16 }))
			table.insert(p, box(({ "#ff9db0", "#ffd04a", "#a8e0c4" })[i + 1], { w / 3 - 8, 26, 1.6 }, { x, 40, d / 2 - 3 }))
		end
		return { matte = p }
	end,
	-- 着替えの小屋：しま模様の板壁
	cabin = function(o, w, d)
		local p = { box("#fff6e4", { w, 48, d }, { 0, 24, 0 }, nil, 1.5) }
		local n = List.round(w / 10)
		for i = 0, n - 1e-9, 2 do
			for _, s in { -1, 1 } do
				table.insert(p, box("#4f9be6", { w / n, 46, 1.2 }, { -w / 2 + w / n * (i + 0.5), 24, s * (d / 2 + 0.3) }))
			end
		end
		for _, s in { 1, -1 } do
			table.insert(
				p,
				box(
					if s > 0 then "#d9584a" else "#c94c40",
					{ w + 10, 5, d / 2 + 10 },
					{ 0, 54, s * (d / 4 + 1) },
					{ s * 22, 0, 0 },
					1.6
				)
			)
		end
		table.insert(p, box("#8f5a38", { 24, 36, 2 }, { -18, 18, d / 2 + 1.2 }, nil, 0.8))
		table.insert(p, box("#8f5a38", { 24, 36, 2 }, { 18, 18, d / 2 + 1.2 }, nil, 0.8))
		table.insert(p, ball("#ffd04a", { 1.8, 1.8, 1.8 }, { -10, 18, d / 2 + 3 }, nil, 8))
		table.insert(p, ball("#ffd04a", { 1.8, 1.8, 1.8 }, { 26, 18, d / 2 + 3 }, nil, 8))
		return { matte = p }
	end,
	-- 積んだビート板
	boards = function(o, w, d)
		local colors = { "#ff8a3c", "#4f9be6", "#ffd04a", "#5fc48a" }
		local p = {}
		for i = 0, 2 do
			for y = 0, 3 do
				table.insert(
					p,
					box(
						colors[(i + y) % 4 + 1],
						{ w / 3 - 3, o.top / 4 - 0.4, d - 2 },
						{ -w / 2 + w / 3 * (i + 0.5) + (y + i) % 2 * 1.6 - 0.8, o.top / 4 * (y + 0.5), 0 },
						{ 0, (y * 7 + i * 5) % 5 - 2, 0 },
						1.6
					)
				)
			end
		end
		return { gloss = p }
	end,
}

-- 半透明にできる部品の集まり
local function fader(parts: { BasePart })
	local shown = 1
	return function(want: number, dt: number)
		if math.abs(want - shown) < 0.004 then
			return
		end
		shown += (want - shown) * math.min(1, dt * 9)
		if math.abs(want - shown) < 0.02 then
			shown = want
		end
		for _, p in parts do
			p.Transparency = 1 - shown
		end
	end
end
local function partsOf(folder: Instance): { BasePart }
	local out = {}
	for _, p in folder:GetChildren() do
		table.insert(out, p :: BasePart)
	end
	return out
end

local function buildObstacle(o, stageFolder: Instance)
	local folder = Scenery.set(stageFolder, o.kind)
	local base = CFrame.new(o.x + o.w / 2, 0, o.y + o.h / 2)
	local made = BUILD[o.kind](o, o.w, o.h)
	local group = nil
	local gloss = { material = Enum.Material.SmoothPlastic, reflect = 0.05 }
	if o.spin then -- 回るものは、まとめて動かす
		group = Scene.group()
		Scene.set(group.position, o.x + o.w / 2, 0, o.y + o.h / 2)
		Scene.attach(group, { made.matte or {}, made.gloss or {} }, folder, gloss)
	else
		Scene.solid(made.matte, folder, nil, base)
		Scene.solid(made.gloss, folder, gloss, base)
		Scene.solid(made.leaf, folder, nil, base)
	end
	local parts = partsOf(folder)
	local top = o.top or 0
	for _, p in Shapes.merge({ made.matte or {}, made.gloss or {}, made.leaf or {} }) do
		top = math.max(top, p.cf.Position.Y + math.min(p.size.Y, math.max(p.size.X, p.size.Z)) / 2)
	end
	return { o = o, folder = folder, group = group, fade = fader(parts), box = { o.x, 0, o.y, o.x + o.w, top, o.y + o.h } }
end

-- 流れの向き（ロジックの平面）を、箱の長い辺の回転にする
local function yawOf(arg)
	local x = arg.x
	local y = arg.y
	return -math.atan2(y, x)
end

-- 地面に敷くもの
local FLAT = {
	-- 流れるプール。水は createFlow で動かす。まわりに低いふちを付ける
	stream = function(z)
		local p = { box("#3aa3d6", { z.w, 1, z.h }, { 0, 0.5, 0 }) }
		for _, k in { -1, 1 } do
			table.insert(p, box("#f4f7f8", { z.w + 8, 3.4, 5 }, { 0, 1.6, k * (z.h / 2 + 1.5) }, nil, 1.2))
			table.insert(p, box("#f4f7f8", { 5, 3.4, z.h + 8 }, { k * (z.w / 2 + 1.5), 1.6, 0 }, nil, 1.2))
		end
		return { parts = p, extra = { roughness = 0.16 } }
	end,
	-- 突風の通り道。床の矢じりで向きが分かる
	gust = function(z)
		local p = {}
		local long, wide = table.unpack(if z.flow.x ~= 0 then { z.w, z.h } else { z.h, z.w })
		for a = -long / 2 + 26, long / 2 - 10 - 1e-9, 46 do
			for _, s in { -1, 1 } do
				local yaw = yawOf(z.flow)
				local u, v = a - 5, s * wide / 7
				table.insert(
					p,
					box(
						"#3f86c4",
						{ wide * 0.36, 0.7, 6 },
						{ u * math.cos(yaw) + v * math.sin(yaw), 0.4, -u * math.sin(yaw) + v * math.cos(yaw) },
						{ 0, yaw * 180 / math.pi + s * 42, 0 }
					)
				)
			end
		end
		return { parts = p, extra = { transparent = true, opacity = 0.62 } }
	end,
	sandbox = function(z)
		local p = { box("#f3d894", { z.w - 6, 2, z.h - 6 }, { 0, 0.2, 0 }, nil, 0.8) }
		for _, k in { -1, 1 } do
			table.insert(p, box(if k > 0 then "#ef5b50" else "#4f9be6", { z.w, 5, 5 }, { 0, 2.4, k * (z.h / 2 - 2.5) }, nil, 1.6))
			table.insert(p, box("#f6bd41", { 5, 5, z.h }, { k * (z.w / 2 - 2.5), 2.4, 0 }, nil, 1.6))
		end
		-- 砂山と、置き忘れのバケツ
		table.insert(p, ball("#ecca7c", { 17, 9, 15 }, { -26, 0.5, -14 }))
		table.insert(p, ball("#f7dfa2", { 11, 6, 10 }, { 22, 0.5, 18 }))
		table.insert(p, tube("#4f9be6", 5, 3.8, 8, { 34, 5, -20 }))
		table.insert(p, tube("#ef5b50", 1, 1, 15, { -26, 14, -14 }))
		table.insert(p, box("#ef5b50", { 8, 5, 0.8 }, { -22, 19, -14 }))
		return { parts = p }
	end,
	mat = function(z)
		local p = { box("#7fb2ea", { z.w, 5, z.h }, { 0, 0.4, 0 }, nil, 2) }
		local across = z.w > z.h
		for _, k in { -0.25, 0.25 } do
			table.insert(
				p,
				box(
					"#5f95d2",
					if across then { 2, 5.2, z.h - 2 } else { z.w - 2, 5.2, 2 },
					if across then { k * z.w, 0.5, 0 } else { 0, 0.5, k * z.h }
				)
			)
		end
		for _, k in { -1, 1 } do
			table.insert(
				p,
				box(
					"#ffffff",
					if across then { 3, 4, 10 } else { 10, 4, 3 },
					if across then { k * (z.w / 2 + 1), 0.6, 0 } else { 0, 0.6, k * (z.h / 2 + 1) },
					nil,
					1
				)
			)
		end
		return { parts = p }
	end,
	-- ワックスのきいた床：鏡のように光る面と、注意の札
	wax = function(z)
		return {
			parts = {
				box("#cfeaf5", { z.w, 0.8, z.h }, { 0, 0.35, 0 }),
				List.map({ -1, 1 }, function(k)
					return box("#f6bd41", { 1.2, 15, 11 }, { z.w / 2 - 9 + k * 2.6, 7, -z.h / 2 + 9 }, { 0, 0, k * 18 }, 0.5)
				end),
			},
			extra = { roughness = 0.06, metalness = 0.25, transparent = true, opacity = 0.72 },
		}
	end,
	spring = function(z)
		return {
			parts = {
				box("#e2b26c", { z.w, 4, z.h }, { 0, 2.4, 0 }, nil, 1.4),
				box("#ef5b50", { z.w - 6, 1.2, z.h - 6 }, { 0, 4.5, 0 }, nil, 0.5),
				ball("#ffffff", { 6, 0.8, 6 }, { 0, 5.1, 0 }, nil, 16),
				List.map({ -1, 1 }, function(k)
					return ring("#4b5872", 3, 1, { k * (z.w / 2 - 6), 1.6, 0 }, { 90, 0, 0 })
				end),
			},
		}
	end,
}

local WATER = {
	puddle = { { 1.08, 0.3, "#a97f4c", 0.8 }, { 1, 0.45, "#6fc3ec", 0.92 }, { 0.55, 0.6, "#d3f1ff", 0.5 } },
	pond = {
		{ 1.12, 0.3, "#d9cfae", 1 },
		{ 1, 0.45, "#3f9fce", 0.95 },
		{ 0.72, 0.6, "#57b6e0", 0.7 },
		{ 0.3, 0.75, "#c9efff", 0.5 },
	},
}
-- 隠れられる茂みや布。だれかが動くと揺れ、自分が入っている間は透ける
local function cover(z, list, folder: Instance)
	local group = Scene.group()
	Scene.set(group.position, z.x + z.w / 2, 0, z.y + z.h / 2)
	local own = Scenery.set(folder, z.look or z.kind)
	Scene.attach(group, list, own)
	Scene.pose(group)
	return { z = z, group = group, fade = fader(partsOf(own)), shake = 0 }
end

local function buildZone(z, folder: Instance)
	if z.kind == "canopy" then
		return { z = z } -- 葉は、登れる木（climbtree）の側で作る
	end
	if z.kind == "pond" then
		-- 岸の石と、睡蓮の葉
		local rng = createRng(List.round(z.x))
		local p = {}
		for i = 0, 15 do
			local a = i / 16 * math.pi * 2
			local at = { z.x + math.cos(a) * z.rx * 1.06, 1, z.y + math.sin(a) * z.ry * 1.06 }
			if math.abs(at[1] - 225) > 22 then
				table.insert(
					p,
					ball(
						if i % 2 ~= 0 then "#b9bdc6" else "#d2d6dd",
						{ 6 + rng() * 3, 4 + rng() * 2, 5 + rng() * 3 },
						at,
						nil,
						10
					)
				)
			end
		end
		for _, v in { { -0.45, -0.3, 9 }, { 0.3, -0.5, 7 }, { -0.1, 0.55, 8 } } do
			local dx = v[1]
			local dy = v[2]
			local r = v[3]
			table.insert(p, ball("#5fae4c", { r, 0.8, r }, { z.x + dx * z.rx, 1.4, z.y + dy * z.ry }, nil, 14))
			table.insert(p, ball("#ffb7cc", { 2.6, 2.6, 2.6 }, { z.x + dx * z.rx, 3, z.y + dy * z.ry }, nil, 8))
		end
		Scene.solid(p, folder)
	end
	if WATER[z.kind] then
		for _, v in WATER[z.kind] do
			local k, y, color, opacity = v[1], v[2], v[3], v[4]
			local off = if k < 1 then 0.25 else 0
			local disc = Shapes.ball(color, { z.rx * k, 0.25, z.ry * k }, { z.x - z.rx * off, y, z.y - z.ry * off })
			Scene.solid(disc, folder, { alpha = math.max(0.02, 1 - opacity), shadow = false, reflect = 0.08 })
		end
		return { z = z }
	end
	local base = CFrame.new(z.x + z.w / 2, 0, z.y + z.h / 2)
	if FLAT[z.kind] then
		local flat = FLAT[z.kind](z)
		Scene.solid(
			flat.parts,
			folder,
			{
				alpha = if flat.extra and flat.extra.opacity then 1 - flat.extra.opacity else 0,
				reflect = if flat.extra and flat.extra.roughness then 0.12 else 0,
			},
			base
		)
		return { z = z, flow = if z.flow then createFlow(z, folder) else nil }
	end
	if z.look == "sheets" or z.look == "towels" then
		-- 干した布。さおに掛けて2列に並べ、間に隠れる
		local sheets = z.look == "sheets"
		local colors = if sheets then { "#ffffff", "#eef4fb", "#fdf3e4" } else { "#ff9db0", "#ffd96a", "#8fd6e8", "#a8e0b4" }
		local n, high = math.max(2, List.round(z.w / (if sheets then 29 else 17))), 66
		local p = {}
		for _, side in { -1, 1 } do
			local at = side * (z.h / 2 - 5)
			table.insert(p, tube("#aab6c6", 1.5, 1.5, z.w + 8, { 0, high, at }, { 0, 0, 90 }, nil, 8))
			for _, k in { -1, 1 } do
				table.insert(p, tube("#7a8aa5", 1.8, 2.4, high + 2, { k * (z.w / 2 + 3), high / 2, at }, nil, nil, 8))
			end
			for i = 0, n - 1 do
				local x, w, long = -z.w / 2 + z.w / n * (i + 0.5), z.w / n - 1.4, high - 6 - i % 2 * 4
				table.insert(
					p,
					box(
						colors[(i + (if side > 0 then 1 else 0)) % #colors + 1],
						{ w, long, 1.8 },
						{ x, high - long / 2, at + i % 2 * 1.6 - 0.8 },
						{ 0, 0, 0 },
						0.8
					)
				)
				if not sheets then
					table.insert(p, box("#ffffff", { w, 4, 2.2 }, { x, high - long + 9, at + i % 2 * 1.6 - 0.8 }))
				end
				for _, k in { -1, 1 } do
					table.insert(p, box("#ef8a4a", { 1.8, 5, 4 }, { x + k * w * 0.36, high - 1, at }, nil, 0.5))
				end
			end
		end
		return cover(z, p, folder)
	end
	if z.look == "curtain" then
		-- ステージの幕。ひだのある布で、中が隠れる
		local p = {}
		local n = List.round(z.w / 9)
		for _, side in { -1, 1 } do
			for i = 0, n - 1 do
				table.insert(
					p,
					tube(
						if i % 2 ~= 0 then "#c4352f" else "#d94a40",
						5.4,
						6.2,
						66,
						{ -z.w / 2 + z.w / n * (i + 0.5), 63, side * (z.h / 2 - 5) },
						nil,
						{ 1, 1, 0.7 },
						10
					)
				)
			end
		end
		table.insert(p, box("#f6bd41", { z.w + 4, 6, z.h }, { 0, 97, 0 }, nil, 2))
		return cover(z, p, folder)
	end
	local rng = createRng(List.round(z.x))
	local leaf = {}
	local cols = math.max(2, List.round(z.w / 20))
	local rows = math.max(2, List.round(z.h / 20))
	for i = 0, cols - 1 do
		for j = 0, rows - 1 do
			local s = 13 + rng() * 4
			local x, y = -z.w / 2 + 11 + i * (z.w - 22) / (cols - 1), -z.h / 2 + 11 + j * (z.h - 22) / (rows - 1)
			table.insert(
				leaf,
				leafy(
					if rng() < 0.5 then "#74c05e" else "#8ed172",
					{ s, 22 + rng() * 9, s },
					{ x + rng() * 3, 18, y + rng() * 3 },
					76,
					8,
					10
				)
			)
		end
	end
	return cover(z, leaf, folder)
end

-- 流れるプールの波と、突風の筋。flow の向きへ動き続け、端まで行くと戻る
function createFlow(z, folder: Instance)
	local wet = z.kind == "stream"
	local count = if wet then math.min(60, List.round(z.w * z.h / 620)) else 22
	local rng = createRng(List.round(z.x + z.y))
	local long, wide = z.w, z.h
	if z.flow.x == 0 then
		long, wide = z.h, z.w
	end
	local yaw = yawOf(z.flow)
	local streaks = {}
	for i = 1, count do
		local from, side, size, high = rng(), rng() - 0.5, rng(), rng()
		local len = if wet then 9 + size * 15 else 34 + size * 46
		local part = Scene.solid(
			box("#ffffff", { len, if wet then 0.4 else 0.9, if wet then 1.6 else 0.9 }),
			folder,
			{ alpha = if wet then 0.5 else 0.45, shadow = false }
		)[1]
		streaks[i] = { part = part, from = from, side = side, size = size, high = high, len = len }
	end
	local power = 0
	local hidden = false
	return {
		-- on: 吹いているか（水はいつも流れる）
		update = function(dt: number, t: number, on: boolean)
			power += ((if wet or on then 1 else 0) - power) * math.min(1, dt * 5)
			if power <= 0.02 then
				if not hidden then
					hidden = true
					for _, s in streaks do
						Scene.move(s.part, Scene.FAR)
					end
				end
				return
			end
			hidden = false
			local speed = if wet then TERRAIN.streamFlow else TERRAIN.gustFlow * 1.8
			for i, s in streaks do
				local k = (s.from + t * speed * (0.85 + s.size * 0.3) / long) % 1
				local u = -long / 2 + s.len / 2 + k * (long - s.len)
				local v = s.side * (wide - 10) + (if wet then math.sin(t * 1.6 + i) * 1.6 else 0)
				Scene.move(
					s.part,
					CFrame.new(
						(z.x + z.w / 2 + u * math.cos(yaw) + v * math.sin(yaw)) * U,
						(if wet then 1.3 else 7 + s.high * 52) * U,
						(z.y + z.h / 2 - u * math.sin(yaw) + v * math.cos(yaw)) * U
					) * CFrame.Angles(0, yaw, 0)
				)
			end
		end,
	}
end

-- 噴水の水。soon: もうすぐ上がる（ぽこぽこと小さく湧く）
local DROPS = 36
local function createJet(o, folder: Instance)
	local x, z = (o.x + o.w / 2) * U, (o.y + o.h / 2) * U
	local look = { alpha = 0.28, shadow = false, reflect = 0.1 }
	local column = Scene.solid(tube("#bfeaff", 8.5, 8.5, 1), folder, look)[1]
	local rng = createRng(3)
	local drops = {}
	for i = 1, DROPS do
		drops[i] = {
			part = Scene.solid(ball("#bfeaff", { 4, 4, 4 }), folder, look)[1],
			from = rng(),
			a = rng() * math.pi * 2,
			wide = 0.8 + rng() * 0.4,
		}
	end
	local power, last = 0, -1
	return {
		update = function(dt: number, t: number, on: boolean, soon: boolean)
			power += ((if on then 1 else if soon then 0.2 else 0.07) - power) * math.min(1, dt * 6)
			local high = 26 + power * 86
			if math.abs(power - last) > 0.01 then
				last = power
				local wide = 17 * (0.5 + power * 0.7)
				column.Size = Vector3.new(high, wide, wide) * U
				Scene.move(column, CFrame.new(x, (o.top + high / 2) * U, z) * CFrame.Angles(0, 0, math.pi / 2))
			end
			for _, d in drops do -- 上がって、傘のように落ちる
				local k = (t * 0.9 + d.from) % 1
				local r = k * (10 + power * (o.w / 2 + 2)) * d.wide
				local y = o.top + high + math.sin(k * 2.4) * 26 * power - k * k * high
				Scene.move(d.part, CFrame.new(x + math.cos(d.a) * r * U, y * U, z + math.sin(d.a) * r * U))
			end
		end,
	}
end

-- 線分（足元の少し上 → カメラ）が箱を通るか
local function crosses(b, x: number, y: number, z: number, dx: number, dy: number, dz: number): boolean
	local near, far = 0, 1
	for axis = 1, 3 do
		local p = if axis == 1 then x elseif axis == 2 then y else z
		local d = if axis == 1 then dx elseif axis == 2 then dy else dz
		local lo, hi = b[axis], b[axis + 3]
		if math.abs(d) < 1e-6 then
			if p < lo or p > hi then
				return false
			end
		else
			local a, c = (lo - p) / d, (hi - p) / d
			near, far = math.max(near, math.min(a, c)), math.min(far, math.max(a, c))
			if near > far then
				return false
			end
		end
	end
	return true
end

local function createStage(stage, parent: Instance)
	local folder = Instance.new("Folder")
	folder.Name = "Stage_" .. stage.id
	Ground.build(stage, folder)
	local around = Scenery.surroundings(stage, folder)
	local obstacles = List.map(stage.obstacles, function(o)
		return buildObstacle(o, folder)
	end)
	local zones = List.map(stage.zones or {}, function(z)
		return buildZone(z, folder)
	end)
	local jets = {}
	for _, o in stage.obstacles do
		if o.jet then
			table.insert(jets, createJet(o, folder))
		end
	end
	folder.Parent = parent
	local time = 0
	return {
		folder = folder,
		around = around,
		obstacles = obstacles,
		-- me: 自分 / eye: カメラの位置（px）/ world: 遊んでいる最中だけ渡す
		update = function(me, eye: Vector3, dt: number, world)
			time += dt
			local actors = if world then world.actors else {}
			for _, j in jets do
				if world then
					j.update(
						dt,
						time,
						world.stage.gushing,
						world.clock % TERRAIN.jetPeriod > TERRAIN.jetPeriod - TERRAIN.jetTime - 1.2
					)
				else
					j.update(dt, time, time % 6 > 3.6, false)
				end
			end
			for _, ob in obstacles do
				if ob.group then
					ob.group.rotation.y = -time * 3.2
					Scene.pose(ob.group)
				end
			end
			for _, q in zones do
				if q.flow then
					q.flow.update(dt, time, if world then world.stage.blowing else time % 5 > 2.6)
				end
				if not q.group then
					continue
				end
				-- だれかが動いていれば葉が揺れ、長居すると大きく揺れる
				local stir, mine = 0, false
				for _, a in actors do
					if a.zone == "bush" and a.x >= q.z.x and a.x <= q.z.x + q.z.w and a.y >= q.z.y and a.y <= q.z.y + q.z.h then
						mine = mine or a == me
						stir = math.max(stir, if not concealed(a) then 1 elseif a.moving then 0.5 else 0)
					end
				end
				q.shake += (stir - q.shake) * math.min(1, dt * 6)
				if q.shake > 0.01 or q.stirred then
					q.stirred = q.shake > 0.01
					local k = if q.stirred then q.shake else 0
					q.group.rotation.z = math.sin(time * 27) * 0.05 * k
					q.group.scale.y = 1 + math.sin(time * 21) * 0.024 * k
					Scene.pose(q.group)
				end
				q.fade(if mine then 0.45 else 1, dt)
			end
			-- カメラと自分の間に入った障害物を透かす。ほかのキャラが隠れている分は透かさない
			for _, ob in obstacles do
				local covers = false
				if me then
					local x, y, z = me.x, 30 + (me.z or 0), me.y
					covers = crosses(ob.box, x, y, z, eye.X - x, eye.Y - y, eye.Z - z)
				end
				ob.fade(if covers then 0.28 else 1, dt)
			end
			if around.rear then
				around.rear.Parent = if not world or eye.Z > around.rearZ then around.group else nil
			end
		end,
	}
end

return { createStage = createStage }
