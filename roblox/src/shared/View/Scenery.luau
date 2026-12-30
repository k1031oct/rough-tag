-- 場外の景色。ステージごとに1つずつ。座標はロジックの平面（px）のまま置く。
local List = require("../Logic/List")
local Rng = require("../Logic/Rng")
local Scene = require("./Scene")
local Shapes = require("./Shapes")
local createRng = Rng.createRng
local ball, box, cone, leafy, ring, tube = Shapes.ball, Shapes.box, Shapes.cone, Shapes.leafy, Shapes.ring, Shapes.tube

local GLASS = { material = Enum.Material.SmoothPlastic, reflect = 0.12 }
local QUIET = { shadow = false }
local heavens

-- 表示を切り替える単位
local function set(parent: Instance, name: string): Folder
	local f = Instance.new("Folder")
	f.Name = name
	f.Parent = parent
	return f
end
-- どこまでも続く地面
local function plain_(folder: Instance, color: string, x: number, y: number, z: number, material: Enum.Material)
	Scene.solid(box(color, { 6400, 8, 6400 }, { x, y - 4, z }), folder, { material = material, shadow = false })
end
local function starAt(color, r, at)
	return Shapes.star(color, r, at, nil, 1)
end

-- 奥に見える建物。どちらを向いているか分かるよう、ステージごとに違う形にする
local BACKDROP = {
	-- 校舎：窓は枠と桟とひさし付き。中央に時計と玄関、屋上に手すり、手前に植え込み
	schoolyard = function(p, cx, t, shiny, leaf)
		local z = t - 105 -- 校舎の正面
		table.insert(p, box("#f0dcb8", { 640, 150, 90 }, { cx, 75, z - 45 }, nil, 3))
		table.insert(p, box("#c98a5e", { 646, 16, 93 }, { cx, 8, z - 45 }))
		table.insert(p, box("#fbf0d8", { 648, 7, 96 }, { cx, 72, z - 45 }, nil, 1))
		table.insert(p, box("#b9573f", { 664, 9, 108 }, { cx, 152, z - 45 }, nil, 2))
		for i = -10, 10 do
			table.insert(p, tube("#e8edf4", 1.1, 1.1, 18, { cx + i * 31, 165, z - 4 }, nil, nil, 6))
		end
		for _, y in { 166, 174 } do
			table.insert(p, box("#e8edf4", { 622, 1.6, 1.6 }, { cx, y, z - 4 }))
		end
		for i = -6, 6 do
			if i == 0 then
				continue
			end
			local x = cx + i * 44 + math.sign(i) * 22
			for k, y in { 40, 108 } do
				table.insert(p, box("#fffaf0", { 33, 36, 3 }, { x, y, z + 0.6 }, nil, 0.8))
				table.insert(p, box("#fbf0d8", { 37, 3, 7 }, { x, y - 19, z + 2 }, nil, 0.8))
				table.insert(p, box("#d9b98c", { 38, 3, 9 }, { x, y + 20, z + 3 }, nil, 0.8))
				table.insert(
					shiny,
					box(if (i * 7 + k * 3) % 5 ~= 0 then "#6fa9cf" else "#8fc4de", { 28, 31, 2 }, { x, y, z + 1.8 })
				)
				table.insert(p, box("#fffaf0", { 1.8, 31, 1.6 }, { x, y, z + 3.2 }))
				table.insert(p, box("#fffaf0", { 28, 1.6, 1.6 }, { x, y + 4, z + 3.2 }))
				if (i + k) % 3 == 0 then
					table.insert(
						p,
						box(
							({ "#ffe1a8", "#ffd0c8", "#cfe8c8" })[math.abs(i) % 3 + 1],
							{ 11, 29, 1 },
							{ x + (if i % 2 ~= 0 then -8 else 8), y, z + 2.9 }
						)
					) -- カーテン
				end
			end
		end
		-- 時計のある塔と、玄関
		table.insert(p, box("#f7e8cb", { 112, 196, 100 }, { cx, 98, z - 42 }, nil, 3))
		table.insert(p, box("#fbf0d8", { 118, 7, 106 }, { cx, 72, z - 42 }, nil, 1))
		table.insert(p, box("#c98a5e", { 116, 16, 104 }, { cx, 8, z - 42 }))
		table.insert(p, cone("#b9573f", 90, 48, { cx, 220, z - 42 }, { 0, 45, 0 }, nil, 4))
		table.insert(p, ball("#ffd04a", { 5, 5, 5 }, { cx, 247, z - 42 }, nil, 12))
		table.insert(p, tube("#8f5a38", 25, 25, 4, { cx, 142, z + 9 }, { 90, 0, 0 }, nil, 32))
		table.insert(p, tube("#fffaf0", 22, 22, 4, { cx, 142, z + 10.4 }, { 90, 0, 0 }, nil, 32))
		table.insert(p, box("#2b2233", { 2.6, 15, 1.4 }, { cx, 148, z + 13 }))
		table.insert(p, box("#2b2233", { 11, 2.6, 1.4 }, { cx + 5, 142, z + 13 }))
		for i = 0, 11 do
			table.insert(
				p,
				box(
					"#8f5a38",
					{ 1.6, 3.6, 1 },
					{ cx + math.sin(i * 0.5236) * 18.4, 142 + math.cos(i * 0.5236) * 18.4, z + 12.8 },
					{ 0, 0, -i * 30 }
				)
			)
		end
		table.insert(p, box("#8f5a38", { 58, 58, 3 }, { cx, 29, z + 9 }, nil, 1))
		table.insert(p, box("#b9573f", { 78, 6, 30 }, { cx, 64, z + 20 }, nil, 1.5))
		table.insert(p, box("#d9cdbb", { 84, 5, 34 }, { cx, 2, z + 22 }, nil, 1))
		for _, k in { -1, 1 } do
			table.insert(shiny, box("#6fa9cf", { 22, 44, 2 }, { cx + k * 13.5, 29, z + 10.8 }))
			table.insert(p, tube("#fffaf0", 3, 3.6, 60, { cx + k * 33, 33, z + 31 }))
		end
		for i = -14, 14 do
			if math.abs(i) > 2 then
				table.insert(
					leaf,
					leafy(if i % 2 ~= 0 then "#5fae50" else "#74bd5c", { 14, 11, 11 }, { cx + i * 21, 8, z + 18 }, 34, 7, 8)
				)
			end
		end
		-- 旗のポール（校舎のすぐ前。場外を映すカメラをふさがない位置）
		table.insert(p, tube("#f4f6fa", 1.6, 2.2, 150, { cx - 190, 75, z + 18 }, nil, nil, 8))
		table.insert(p, ball("#ffd04a", { 3.6, 3.6, 3.6 }, { cx - 190, 151, z + 18 }, nil, 10))
		table.insert(p, box("#2f8f8a", { 44, 28, 1 }, { cx - 167, 132, z + 18 }))
		table.insert(p, starAt("#ffd04a", 8, { cx - 167, 132, z + 18.6 }))
		-- 並んだブランコ
		local sx = cx + 215
		for _, k in { -1, 1 } do
			for _, d in { -1, 1 } do
				table.insert(p, tube("#4f9be6", 2, 2, 62, { sx + k * 42, 29, z + 48 + d * 10 }, { d * 19, 0, 0 }, nil, 8))
			end
		end
		table.insert(p, tube("#4f9be6", 2, 2, 88, { sx, 58, z + 48 }, { 0, 0, 90 }, nil, 8))
		for _, k in { -1, 1 } do
			table.insert(p, box("#f6bd41", { 17, 2.6, 8 }, { sx + k * 20, 15, z + 48 }, nil, 1))
			for _, q in { -1, 1 } do
				table.insert(p, tube("#9aa3b5", 0.6, 0.6, 43, { sx + k * 20 + q * 7, 36, z + 48 }, nil, nil, 5))
			end
		end
	end,
	-- プールの奥は、体育館の大屋根と、機械室、並んだビーチパラソル
	pool = function(p, cx, t, shiny, leaf)
		local z = t - 118
		table.insert(p, box("#f7ecd6", { 430, 118, 80 }, { cx - 90, 59, z - 40 }, nil, 3))
		table.insert(p, box("#5b9fb5", { 434, 26, 83 }, { cx - 90, 13, z - 40 }))
		table.insert(p, tube("#4f8fa8", 62, 62, 440, { cx - 90, 100, z - 40 }, { 0, 0, 90 }, { 1, 1, 1 }, 36))
		for i = -4, 4 do
			table.insert(p, box("#fffaf0", { 38, 32, 3 }, { cx - 90 + i * 46, 78, z + 0.6 }, nil, 0.8))
			table.insert(
				shiny,
				box(if i % 3 ~= 0 then "#7db4d6" else "#9fd0e6", { 33, 27, 2 }, { cx - 90 + i * 46, 78, z + 1.8 })
			)
		end
		table.insert(p, box("#efe0c2", { 150, 84, 70 }, { cx + 250, 42, z - 34 }, nil, 2))
		table.insert(p, box("#d9584a", { 160, 8, 80 }, { cx + 250, 87, z - 34 }, nil, 2))
		table.insert(p, box("#6f7f99", { 44, 54, 3 }, { cx + 222, 27, z + 2 }, nil, 1))
		for _, v in { { cx + 282, 13 }, { cx + 306, 9 } } do
			local x = v[1]
			local r = v[2]
			table.insert(p, tube("#8fc4de", r, r, 40, { x, 20, z + 16 }, nil, nil, 20))
		end
		List.forEach({ "#ef5b50", "#ffd04a", "#4f9be6", "#5fc48a", "#ff9db0" }, function(c, i)
			local x = cx - 380 + i * 190
			table.insert(p, tube("#fffaf0", 1.6, 1.6, 62, { x, 31, t - 44 }, nil, nil, 8))
			table.insert(p, cone(c, 34, 17, { x, 66, t - 44 }, nil, nil, 10))
			table.insert(p, box("#fffaf0", { 38, 4, 14 }, { x + 30, 12, t - 40 }, { 0, 8, 0 }, 1.4))
			table.insert(p, box(c, { 16, 4, 14 }, { x + 51, 18, t - 40 }, { 0, 8, 34 }, 1.4))
			table.insert(
				leaf,
				leafy(if i % 2 ~= 0 then "#5fae50" else "#74bd5c", { 20, 16, 14 }, { x - 40, 12, t - 92 }, 60, 8, 10)
			)
		end)
	end,
	-- 公園の奥は、色とりどりの家並み
	park = function(p, cx, t, shiny, leaf)
		List.forEach({ "#ffd9a0", "#f6b8a4", "#bfe0d0", "#f7ecd6", "#c9d4f0", "#ffe39a", "#e9c3d8" }, function(c, i)
			local x, h, w = cx + (i - 3) * 128, 70 + i * 37 % 48, 92
			local z = t - 170 - i % 2 * 26
			local roof = ({ "#c9553f", "#5b7fb5", "#7a6a9a" })[i % 3 + 1]
			table.insert(p, box(c, { w, h, 76 }, { x, h / 2, z }, nil, 3))
			table.insert(p, box("#b9a58e", { w + 3, 8, 79 }, { x, 4, z }))
			table.insert(p, cone(roof, 76, 44, { x, h + 21, z }, { 0, 45, 0 }, nil, 4))
			table.insert(p, box(roof, { w + 14, 4, 90 }, { x, h, z }, nil, 1.5))
			table.insert(p, box("#a8674a", { 11, 26, 11 }, { x + 22, h + 30, z - 8 }, nil, 1))
			table.insert(p, box("#e8edf4", { 14, 4, 14 }, { x + 22, h + 43, z - 8 }, nil, 1))
			for _, k in { -1, 1 } do
				table.insert(p, box("#fffaf0", { 24, 28, 3 }, { x + k * 24, h * 0.62, z + 38 }, nil, 0.8))
				table.insert(p, box("#fffaf0", { 1.6, 24, 2 }, { x + k * 24, h * 0.62, z + 41 }))
				table.insert(p, box(roof, { 6, 28, 2.4 }, { x + k * 24 + 15, h * 0.62, z + 39 }, nil, 0.6))
				table.insert(p, box(roof, { 6, 28, 2.4 }, { x + k * 24 - 15, h * 0.62, z + 39 }, nil, 0.6))
				table.insert(p, box("#8f5a38", { 26, 5, 6 }, { x + k * 24, h * 0.62 - 17, z + 41 }, nil, 1))
				for q = -1, 1 do
					table.insert(
						p,
						ball(
							({ "#ff7f98", "#ffd84d", "#ffffff" })[(i + q + 3) % 3 + 1],
							{ 4, 3.4, 3.4 },
							{ x + k * 24 + q * 8, h * 0.62 - 13, z + 42 },
							nil,
							8
						)
					)
				end
				table.insert(shiny, box("#7db4d6", { 19, 23, 2 }, { x + k * 24, h * 0.62, z + 39.2 }))
			end
			table.insert(p, box("#8f5a3a", { 18, 32, 3 }, { x, 16, z + 38.4 }, nil, 1))
			table.insert(p, ball("#ffd04a", { 1.5, 1.5, 1.5 }, { x + 5.6, 15, z + 40.6 }, nil, 6))
			table.insert(p, box("#d9cdbb", { 26, 3, 14 }, { x, 1.5, z + 45 }, nil, 1))
			table.insert(
				leaf,
				leafy(if i % 2 ~= 0 then "#5fae50" else "#74bd5c", { 18, 15, 15 }, { x + 62, 11, z + 40 }, 60, 8, 10)
			)
		end)
		-- 街灯
		for _, k in { -1.5, -0.5, 0.5, 1.5 } do
			local x, z = cx + k * 215, t - 46
			table.insert(p, tube("#3f5a56", 1.8, 2.8, 86, { x, 43, z }, nil, nil, 8))
			table.insert(p, tube("#3f5a56", 5, 6, 6, { x, 3, z }, nil, nil, 10))
			table.insert(p, cone("#3f5a56", 10, 7, { x, 98, z }, nil, nil, 10))
			table.insert(shiny, ball("#fff3c4", { 6.4, 7.6, 6.4 }, { x, 90, z }, nil, 12))
		end
	end,
}

-- 旗を連ねたひも。両端の支柱から、たるませて張る
local function bunting(p, from, to, high, n, posts)
	if posts == nil then
		posts = true
	end
	local COLORS = { "#ef5b50", "#ffd04a", "#4f9be6", "#ffffff", "#5fc48a" }
	local function at(k)
		return { from[1] + (to[1] - from[1]) * k, high - math.sin(k * math.pi) * 13, from[2] + (to[2] - from[2]) * k }
	end

	local yaw = -math.atan2(to[2] - from[2], to[1] - from[1]) * 180 / math.pi
	if posts then
		for _, v in { from, to } do
			local x = v[1]
			local z = v[2]
			table.insert(p, tube("#fff6e4", 1.7, 2.2, high + 3, { x, high / 2, z }, nil, nil, 8))
			table.insert(p, ball("#ffd04a", { 3.2, 3.2, 3.2 }, { x, high + 3, z }, nil, 8))
		end
	end
	for i = 0, n - 1 do
		local x, y, z = table.unpack(at((i + 0.5) / n))
		table.insert(p, cone(COLORS[i % 5 + 1], 6.4, 11, { x, y - 6, z }, { 180, yaw, 0 }, { 1, 1, 0.1 }, 4))
		table.insert(
			p,
			box("#fff6e4", { List.hypot(to[1] - from[1], to[2] - from[2]) / n + 0.6, 0.9, 0.9 }, { x, y, z }, { 0, yaw, 0 })
		)
	end
end

local function outdoors(stage, parent)
	local b = stage.bounds
	local group = set(parent, "Scenery")
	plain_(group, if stage.id == "park" then "#92cd70" else "#86c266", b.x + b.w / 2, -1.5, b.y + b.h / 2, Enum.Material.Grass)
	-- 柵。手前側は低くして場内を隠さない
	local p = {}
	local near = {} -- 手前の柵。タイトル画面では隠す
	local function post(x, z, h, to)
		if to == nil then
			to = p
		end
		table.insert(to, box("#b98055", { 6, h, 6 }, { x, h / 2, z }, nil, 1.5))
		table.insert(to, ball("#d9a273", { 3.4, 2.4, 3.4 }, { x, h, z }, nil, 8))
	end

	local l, r, t, bt = b.x - 5, b.x + b.w + 5, b.y - 5, b.y + b.h + 5
	for i = 0, 24 do
		post(l + (r - l) * i / 24, t, 26)
		post(l + (r - l) * i / 24, bt, 13, near)
	end
	for i = 1, 11 do
		post(l, t + (bt - t) * i / 12, 22)
		post(r, t + (bt - t) * i / 12, 22)
	end
	local cx = (l + r) / 2
	local cz = (t + bt) / 2
	for _, y in { 9, 19 } do
		table.insert(p, box("#cf9767", { r - l, 4, 2.5 }, { cx, y, t }, nil, 1))
		for _, x in { l, r } do
			table.insert(p, box("#cf9767", { 2.5, 4, bt - t }, { x, y * 0.85, cz }, nil, 1))
		end
	end
	table.insert(near, box("#cf9767", { r - l, 4, 2.5 }, { cx, 8, bt }, nil, 1))
	local rail = set(group, "Rail")
	Scene.solid(near, rail)
	local shiny = {}
	local bush = {}
	BACKDROP[stage.id](p, cx, t, shiny, bush)
	bunting(p, { l - 6, t - 78 }, { cx - 110, t - 78 }, 66, 22) -- 場外の者（柵のすぐ外）を映すカメラの前を横切らないよう、奥へ離す
	bunting(p, { cx + 110, t - 78 }, { r + 6, t - 78 }, 66, 22)
	Scene.solid(p, group)
	Scene.solid(shiny, group, GLASS)
	-- まわりの木と茂み。どちらを向いているか分かるよう、奥は校舎、手前は並木、左右は茂みにする
	local rng = createRng(11)
	local trunk = {}
	local crown = {}
	for i = 0, 45 do
		local side = i % 2
		local x = if side ~= 0 then l - 110 - rng() * 330 else r + 110 + rng() * 330
		local z = t - 160 + rng() * (bt - t + 380)
		local s = 18 + rng() * 26
		table.insert(
			bush,
			leafy(if rng() < 0.5 then "#569c49" else "#69b255", { s * 1.2, s, s }, { x, s * 0.6, z }, 90, 9 + s * 0.12, 10)
		)
	end
	for i = 0, 14 do
		local x, z = l - 60 + (r - l + 120) * i / 14, bt + 135 + rng() * 70
		local s = 34 + rng() * 14
		table.insert(trunk, tube("#8a5c3b", 8, 11, 60, { x, 30, z }))
		table.insert(crown, leafy("#5aa64c", { s, s * 1.1, s }, { x, 78, z }, 190, 11))
		table.insert(crown, leafy("#74bd5c", { s * 0.6, s * 0.6, s * 0.6 }, { x - 8, 108, z }, 70, 10))
	end
	local front = set(group, "Front") -- 手前の並木（タイトル画面では隠す）
	Scene.solid(crown, front)
	Scene.solid(trunk, front)
	Scene.solid(bush, group, QUIET) -- 場外の茂みの影は、場内からほとんど見えないので省く
	-- 柵の根元の草むら。元は細い葉を2200株。ここでは低い玉で、まばらに
	local tufts = {}
	local tones = if stage.id == "park" then { "#8fce62", "#74b850", "#a9dc72" } else { "#83c25c", "#69a94b", "#9cd06a" }
	for i = 0, 129 do
		local far = 3 + rng() ^ 2 * 150
		local k = rng()
		local edge = i % 4
		local x = if edge < 2 then l - far + k * (r - l + far * 2) else if edge == 2 then l - far else r + far
		local z = if edge == 0 then t - far * 0.7 else if edge == 1 then bt + far else t + k * (bt - t)
		local s = 3 + rng() * 3
		table.insert(tufts, ball(tones[i % 3 + 1], { s, s * 1.3, s }, { x, -0.5, z }))
	end
	local trim = set(group, "Tufts")
	Scene.solid(tufts, trim, QUIET)
	heavens(group, cx, cz, rng, 0)
	return { group = group, front = front, rail = rail, trim = trim }
end

-- 遠くの丘と空。ふんわりした雲を浮かべる
function heavens(group, cx, cz, rng, drop: number)
	local hills = {}
	for i = 0, 15 do
		local a = i / 16 * math.pi * 2
		table.insert(
			hills,
			ball(
				if i % 2 ~= 0 then "#8cc77a" else "#7dba74",
				{ 420, 120 + i % 3 * 50, 260 },
				{ cx + math.cos(a) * 1750, -20, cz + math.sin(a) * 1500 },
				{ 0, 90 - a * 180 / math.pi, 0 },
				20
			)
		)
	end
	local clouds = {}
	for i = 0, 12 do
		local a = i / 13 * math.pi * 2 + rng() * 0.3
		local x, y, z, s = cx + math.cos(a) * 1900, 380 + rng() * 420, cz + math.sin(a) * 1900, 60 + rng() * 50
		for _, v in { { -1.7, -0.1, 0.62 }, { -0.8, 0.25, 0.95 }, { 0.25, 0.42, 1.1 }, { 1.2, 0.1, 0.85 }, { 2.1, -0.15, 0.5 } } do
			local dx = v[1]
			local dy = v[2]
			local k = v[3]
			table.insert(
				clouds,
				ball(
					"#ffffff",
					{ s * k * 1.15, s * k * 0.72, s * k * 0.7 },
					{ x - math.sin(a) * dx * s, y + dy * s, z + math.cos(a) * dx * s },
					{ 0, 90 - a * 180 / math.pi, 0 },
					10
				)
			)
		end
	end
	Scene.solid(hills, group, QUIET, CFrame.new(0, drop, 0))
	Scene.solid(clouds, group, { shadow = false, material = Enum.Material.Neon })
end

-- 屋上。柵のすぐ外まで床が続き、その先は町並みを見下ろす
local function skyline(stage, parent)
	local b = stage.bounds
	local group = set(parent, "Scenery")
	local l, r, t, bt = b.x - 5, b.x + b.w + 5, b.y - 5, b.y + b.h + 5
	local cx, cz = (l + r) / 2, (t + bt) / 2
	local EDGE, DROP = 66, -330 -- 床の端までの距離と、地上の高さ
	local p = {}
	local w, d = r - l + EDGE * 2, bt - t + EDGE * 2
	table.insert(p, box("#aab4b6", { w, 8, d }, { cx, -5.6, cz }))
	table.insert(p, box("#efe0c2", { w - 6, 330, d - 6 }, { cx, -172, cz })) -- 床の続きと、校舎の壁
	-- ふちの立ち上がり。場外の者が立つ場所の外側
	for _, s in { -1, 1 } do
		table.insert(p, box("#d9d3c4", { 10, 16, d }, { cx + s * (w / 2 - 5), 6, cz }, nil, 1.5))
	end
	table.insert(p, box("#d9d3c4", { w, 16, 10 }, { cx, 6, cz - d / 2 + 5 }, nil, 1.5))
	-- 場内を囲む金網の柵。手前は低くする
	local near = {}
	local function post(x, z, h, to)
		if to == nil then
			to = p
		end
		table.insert(to, tube("#5f9a86", 2.2, 2.2, h, { x, h / 2, z }, nil, nil, 8))
		table.insert(to, ball("#5f9a86", { 3, 3, 3 }, { x, h, z }, nil, 8))
	end

	for i = 0, 16 do
		post(l + (r - l) * i / 16, t, 30)
		post(l + (r - l) * i / 16, bt, 13, near)
	end
	for i = 1, 7 do
		post(l, t + (bt - t) * i / 8, 26)
		post(r, t + (bt - t) * i / 8, 26)
	end
	for _, y in { 8, 18, 28 } do
		table.insert(p, box("#79b39f", { r - l, 1.8, 1.8 }, { cx, y, t }))
		for _, x in { l, r } do
			table.insert(p, box("#79b39f", { 1.8, 1.8, bt - t }, { x, y * 0.88, cz }))
		end
	end
	table.insert(near, box("#79b39f", { r - l, 1.8, 1.8 }, { cx, 9, bt }))
	local rail = set(group, "Rail")
	Scene.solid(near, rail)
	-- 町並み：低い家と、窓の並んだビル。奥ほど高い
	local rng = createRng(17)
	local town = {}
	local shiny = {}
	local walls = { "#f2dcc0", "#e9c8b4", "#cfdde6", "#f6ead2", "#c9d6c4", "#e2cfe0" }
	for i = 0, 73 do
		local a = i / 74 * math.pi * 2 + rng() * 0.06
		local far = if i % 2 ~= 0 then 860 + rng() * 260 else 1180 + rng() * 420
		local x, z = cx + math.cos(a) * far * 1.1, cz + math.sin(a) * far
		local bw, bd, h = 90 + rng() * 80, 80 + rng() * 60, 190 + rng() * 130 + (if i % 2 ~= 0 then 0 else 70 + rng() * 150)
		local turn = 90 - a * 180 / math.pi
		table.insert(town, box(walls[i % 6 + 1], { bw, h, bd }, { x, DROP + h / 2, z }, { 0, turn, 0 }, 2))
		table.insert(
			town,
			box(({ "#c9553f", "#5b7fb5", "#7a8a9a" })[i % 3 + 1], { bw + 6, 7, bd + 6 }, { x, DROP + h, z }, { 0, turn, 0 }, 1.5)
		)
		local ux, uz = math.sin(a), -math.cos(a) -- 建物の横の向き
		for q = -1, 1 do
			local y = h - 26
			while y > h - 130 do
				table.insert(
					shiny,
					box(if (i + q + y) % 3 ~= 0 then "#7fb2d0" else "#ffe6a6", { bw / 5, 16, 3 }, {
						x - math.cos(a) * (bd / 2 + 0.5) + ux * q * (bw / 3.4),
						DROP + y,
						z - math.sin(a) * (bd / 2 + 0.5) + uz * q * (bw / 3.4),
					}, { 0, turn, 0 })
				)
				y -= 32
			end
		end
	end
	plain_(group, "#8fbf78", cx, DROP, cz, Enum.Material.Grass)
	bunting(p, { l - 6, t - 34 }, { cx - 110, t - 34 }, 74, 22)
	bunting(p, { cx + 110, t - 34 }, { r + 6, t - 34 }, 74, 22)
	Scene.solid(p, group)
	Scene.solid(town, group, QUIET)
	Scene.solid(shiny, group, { material = Enum.Material.SmoothPlastic, reflect = 0.1, shadow = false })
	heavens(group, cx, cz, rng, -60)
	return { group = group, rail = rail }
end

-- 体育館の中。壁と天井で囲み、空は見えない
local function indoors(stage, parent)
	local b = stage.bounds
	local group = set(parent, "Scenery")
	local front = set(group, "Front") -- 手前の壁（低い位置から映す画面では隠す）
	local GAP = 78 -- カメラが出てよい距離（camera.js の MARGIN）より外に壁を置く
	local l, r, t, bt = b.x - GAP, b.x + b.w + GAP, b.y - GAP, b.y + b.h + GAP
	local cx, cz, H = (l + r) / 2, (t + bt) / 2, 330
	local function wall(len, at, turn)
		local function place(x, y, z)
			local a = turn * math.pi / 180
			return { at[1] + x * math.cos(a) + z * math.sin(a), y, at[2] - x * math.sin(a) + z * math.cos(a) }
		end

		local p = {
			box("#f4e6cb", { len, H, 8 }, place(0, H / 2, -4), { 0, turn, 0 }),
			box("#b9794b", { len, 64, 4 }, place(0, 32, 1), { 0, turn, 0 }),
			box("#8f5a38", { len, 5, 7 }, place(0, 66, 2), { 0, turn, 0 }),
		}
		for x = -len / 2 + 70, len / 2 - 40 - 1e-9, 118 do
			table.insert(p, box("#ffffff", { 84, 74, 4 }, place(x, 210, 1), { 0, turn, 0 }, 1))
			table.insert(p, box("#a9dcf5", { 76, 66, 5 }, place(x, 210, 1.6), { 0, turn, 0 }))
			table.insert(p, box("#ffffff", { 3, 66, 6 }, place(x, 210, 2), { 0, turn, 0 }))
		end
		return p
	end

	-- 床の続き
	local floor = { box("#c99058", { r - l, 2, bt - t }, { cx, -1.6, cz }) }
	local back = wall(r - l, { cx, t }, 0)
	-- ステージの上の飾りと、時計
	table.insert(back, box("#c4352f", { 360, 44, 6 }, { 480, 172, t + 6 }, nil, 2))
	table.insert(back, box("#f6bd41", { 364, 6, 7 }, { 480, 150, t + 7 }))
	table.insert(back, tube("#ffffff", 22, 22, 4, { 760, 120, t + 6 }, { 90, 0, 0 }))
	table.insert(back, tube("#4b5872", 25, 25, 3, { 760, 120, t + 5 }, { 90, 0, 0 }))
	table.insert(back, box("#2b2233", { 2.4, 15, 2 }, { 760, 126, t + 9 }))
	table.insert(back, box("#2b2233", { 11, 2.4, 2 }, { 765, 120, t + 9 }))
	-- 壁ぎわの用具：肋木（ろくぼく）と、応援の幕
	for _, x in { cx - 330, cx + 300, cx + 372 } do
		for _, k in { -1, 0, 1 } do
			table.insert(back, box("#b9794b", { 4, 128, 7 }, { x + k * 30, 64, t + 7 }, nil, 1))
		end
		for y = 12, 126 - 1e-9, 11 do
			table.insert(back, tube("#e6b678", 1.6, 1.6, 62, { x, y, t + 8 }, { 0, 0, 90 }, nil, 8))
		end
	end
	List.forEach({ "#4f9be6", "#f6bd41", "#5fc48a", "#ef5b50" }, function(c, i)
		local x = cx - 410 + i * 270 + (if i > 1 then 30 else 0)
		table.insert(back, box(c, { 34, 82, 1.6 }, { x, 214, t + 9 }, nil, 0.6))
		table.insert(back, cone(c, 17, 16, { x, 165, t + 9 }, { 180, 0, 0 }, { 1, 1, 0.06 }, 4))
		table.insert(back, tube("#8f5a38", 1.6, 1.6, 42, { x, 256, t + 9 }, { 0, 0, 90 }, nil, 8))
		table.insert(back, starAt("#ffffff", 10, { x, 216, t + 10.4 }))
	end)
	bunting(back, { l + 30, t + 26 }, { cx - 40, t + 26 }, 276, 24, false)
	bunting(back, { cx + 40, t + 26 }, { r - 30, t + 26 }, 276, 24, false)
	-- 左右のバスケットゴール
	local hoops = List.flatMap0({ l + 14, r - 14 }, function(x, i)
		local k = if i ~= 0 then -1 else 1
		return {
			box("#ffffff", { 5, 52, 78 }, { x, 176, cz }, nil, 1.5),
			box("#e0503f", { 5.6, 20, 28 }, { x + k * 0.6, 168, cz }),
			box("#ffffff", { 6, 15, 22 }, { x + k * 0.8, 168, cz }),
			ring("#ff6b3c", 15, 1.8, { x + k * 19, 154, cz }, { 90, 0, 0 }),
			ring("#ffffff", 11, 0.9, { x + k * 19, 142, cz }, { 90, 0, 0 }),
		}
	end)
	local rear = set(group, "Rear") -- 奥の壁。カメラがこの裏に回ったら隠す
	Scene.solid(back, rear, QUIET) -- 壁は影を落とさない（日差しをさえぎって暗くなるため）
	Scene.solid(floor, group, { material = Enum.Material.WoodPlanks, shadow = false })
	Scene.solid({ wall(bt - t, { l, cz }, 90), wall(bt - t, { r, cz }, -90), hoops }, group, QUIET)
	-- 天井の梁と照明
	local roof = { box("#e9d3ab", { r - l, 6, bt - t }, { cx, H, cz }) }
	for x = l + 60, r - 1e-9, 130 do
		table.insert(roof, box("#c98f5c", { 12, 18, bt - t }, { x, H - 12, cz }, nil, 2))
	end
	Scene.solid(roof, group, QUIET)
	local lamps = {}
	for x = l + 125, r - 60 - 1e-9, 130 do
		for _, z in { cz - 130, cz + 130 } do
			table.insert(lamps, tube("#fff6d8", 20, 24, 6, { x, H - 26, z }))
		end
	end
	Scene.solid(lamps, group, { material = Enum.Material.Neon, shadow = false })
	Scene.solid(wall(r - l, { cx, bt }, 180), front, QUIET)
	return { group = group, front = front, rear = rear, rearZ = t + 12 }
end

local function surroundings(stage, parent: Instance)
	if stage.id == "gym" then
		return indoors(stage, parent)
	elseif stage.id == "rooftop" then
		return skyline(stage, parent)
	end
	return outdoors(stage, parent)
end

return { surroundings = surroundings, set = set }
