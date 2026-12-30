-- 場内の地面。元のゲームは canvas に描いた絵を貼っている。ここでは、床1枚と、薄い板の線・帯・足あとで描く。
local Scene = require("./Scene")
local Shapes = require("./Shapes")
local Rng = require("../Logic/Rng")
local box, ball, tube = Shapes.box, Shapes.ball, Shapes.tube

local Ground = {}

local FLOOR = {
	schoolyard = { "#e2bd80", Enum.Material.Sand },
	park = { "#9ccf74", Enum.Material.Grass },
	gym = { "#dda55f", Enum.Material.WoodPlanks },
	rooftop = { "#c3cbca", Enum.Material.Concrete },
	pool = { "#efe3cb", Enum.Material.CeramicTiles },
}
-- 先生の巡回路：帯の色と濃さ、足あとの色と濃さ
local TRAIL = {
	schoolyard = { "#966432", 0.17, "#465f3c", 0.5 },
	park = { "#ead9b2", 1, "#5a6e46", 0.5 },
	rooftop = { "#5a6e78", 0.2, "#3c5550", 0.5 },
	pool = { "#82a0a6", 0.22, "#466964", 0.5 },
	gym = { "#ffffff", 0.28, "#3c5f4b", 0.55 },
}

function Ground.build(stage, folder: Instance)
	local b = stage.bounds
	local floor = FLOOR[stage.id]
	local cx, cz = b.x + b.w / 2, b.y + b.h / 2
	Scene.solid(box(floor[1], { b.w, 8, b.h }, { cx, -4, cz }), folder, { material = floor[2], shadow = false })

	-- 重ねる順に少しずつ高くして、ちらつきを防ぐ
	local level = 0.12
	local function paint(list, alpha: number?, material: Enum.Material?)
		Scene.solid(list, folder, { alpha = 1 - (alpha or 1), shadow = false, material = material })
	end
	local function line(color, x0: number, y0: number, x1: number, y1: number, width: number, extra: number?)
		local dx, dy = x1 - x0, y1 - y0
		return box(
			color,
			{ math.sqrt(dx * dx + dy * dy) + (extra or 0), 0.2, width },
			{ (x0 + x1) / 2, level, (y0 + y1) / 2 },
			{ 0, -math.deg(math.atan2(dy, dx)), 0 }
		)
	end
	local function frame(color, x: number, y: number, w: number, h: number, width: number)
		return {
			line(color, x, y, x + w, y, width, width),
			line(color, x, y + h, x + w, y + h, width, width),
			line(color, x, y, x, y + h, width, -width),
			line(color, x + w, y, x + w, y + h, width, -width),
		}
	end
	local function arc(color, x: number, y: number, r: number, from: number, to: number, width: number)
		local out = {}
		local n = math.max(6, math.ceil((to - from) * r / 16))
		for i = 0, n - 1 do
			local p, q = from + (to - from) * i / n, from + (to - from) * (i + 1) / n
			table.insert(
				out,
				line(
					color,
					x + math.cos(p) * r,
					y + math.sin(p) * r,
					x + math.cos(q) * r,
					y + math.sin(q) * r,
					width,
					width * 0.3
				)
			)
		end
		return out
	end
	local L, T = b.x, b.y
	local rng = Rng.createRng(7)

	-- 大きな色むら
	local tones = {
		schoolyard = { "#ffe2aa", "#be8c50" },
		park = { "#d6f096", "#569646" },
		rooftop = { "#f0f4f0", "#78868c" },
		pool = { "#fffaec", "#aabec4" },
	}
	if tones[stage.id] then
		local spots = {}
		for i = 1, 26 do
			local r = 40 + rng() * 80
			local x, y = b.x + r + rng() * (b.w - r * 2), b.y + r + rng() * (b.h - r * 2)
			table.insert(spots, tube(tones[stage.id][i % 2 + 1], r, r, 0.2, { x, 0.02 + i * 0.002, y }))
		end
		paint(spots, 0.1)
	end

	if stage.id == "schoolyard" then
		level = 0.14
		local x, y, w, h, r = L + 44, T + 40, b.w - 88, b.h - 80, 150
		local white = "#ffffff"
		paint({
			line(white, x + r, y, x + w - r, y, 5),
			line(white, x + r, y + h, x + w - r, y + h, 5),
			line(white, x, y + r, x, y + h - r, 5),
			line(white, x + w, y + r, x + w, y + h - r, 5),
			arc(white, x + r, y + r, r, math.pi, math.pi * 1.5, 5),
			arc(white, x + w - r, y + r, r, math.pi * 1.5, math.pi * 2, 5),
			arc(white, x + w - r, y + h - r, r, 0, math.pi / 2, 5),
			arc(white, x + r, y + h - r, r, math.pi / 2, math.pi, 5),
		}, 0.7)
	elseif stage.id == "rooftop" then
		local seams = {}
		for x = 114, b.w - 1, 114 do
			table.insert(seams, line("#58666f", L + x, T, L + x, T + b.h, 2))
		end
		for y = 111, b.h - 1, 111 do
			table.insert(seams, line("#58666f", L, T + y, L + b.w, T + y, 2))
		end
		paint(seams, 0.35)
		level = 0.16
		paint(frame("#ffffff", L + 26, T + 26, b.w - 52, b.h - 52, 4), 0.7)
	elseif stage.id == "pool" then
		for _, z in stage.zones do
			if z.kind == "stream" then -- 水路のまわりの、ぬれた色と青い帯
				paint(box("#6ea0b0", { z.w + 40, 0.2, z.h + 40 }, { z.x + z.w / 2, 0.1, z.y + z.h / 2 }), 0.35)
				level = 0.2
				paint(frame("#5fb4d4", z.x - 12, z.y - 12, z.w + 24, z.h + 24, 5))
			end
		end
	elseif stage.id == "gym" then
		level = 0.14
		local mid = b.w / 2 - 40
		paint({
			frame("#ffffff", L + 60, T + 104, b.w - 200, b.h - 124, 4),
			arc("#ffffff", L + mid, T + 270, 62, 0, math.pi * 2, 4),
			line("#ffffff", L + mid, T + 104, L + mid, T + b.h - 20, 4),
		})
		level = 0.2
		paint(frame("#3f7fd0", L + 130, T + 150, b.w - 340, b.h - 200, 4))
		level = 0.26
		paint({
			arc("#e0503f", L + 60, T + 270, 96, -math.pi / 2, math.pi / 2, 4),
			arc("#e0503f", L + b.w - 140, T + 270, 96, math.pi / 2, math.pi * 1.5, 4),
		})
	elseif stage.id == "park" then
		local petals = {}
		for i = 0, 89 do -- 小さな花
			table.insert(
				petals,
				ball(
					({ "#ffffff", "#ffe36b", "#ffb3c7" })[i % 3 + 1],
					{ 1.6, 0.5, 1.6 },
					{ L + rng() * b.w, 0.2, T + rng() * b.h }
				)
			)
		end
		paint(petals)
	end

	-- 先生の巡回路と、三本指の足あと
	local tr = TRAIL[stage.id]
	local path = stage.patrol
	local band, prints = {}, {}
	level = 0.32
	for i, p in path do
		local q = path[i % #path + 1]
		local dx, dy = q[1] - p[1], q[2] - p[2]
		local len = math.sqrt(dx * dx + dy * dy)
		local a = math.atan2(dy, dx)
		table.insert(band, line(tr[1], p[1], p[2], q[1], q[2], 20, if tr[2] == 1 then 0 else -20))
		table.insert(band, tube(tr[1], 10, 10, 0.2, { p[1], level, p[2] }))
		local k = 0
		for d = 10, len - 5, 15 do
			local side = if k % 2 == 1 then 5 else -5
			k += 1
			local x, y = p[1] + math.cos(a) * d - math.sin(a) * side, p[2] + math.sin(a) * d + math.cos(a) * side
			for _, t in { -0.5, 0, 0.5 } do
				local c, s = math.cos(a + t), math.sin(a + t)
				table.insert(prints, box(tr[3], { 6, 0.2, 1.6 }, { x + c * 3, 0.5, y + s * 3 }, { 0, -math.deg(a + t), 0 }))
			end
		end
	end
	paint(band, tr[2])
	paint(prints, tr[4])
	if stage.id == "park" then -- 噴水のまわりの広場
		for _, o in stage.obstacles do
			if o.jet then
				local x, y = o.x + o.w / 2, o.y + o.h / 2
				paint(tube("#ead9b2", 74, 74, 0.2, { x, 0.42, y }))
				level = 0.6
				paint({ arc("#be965f", x, y, 63, 0, math.pi * 2, 2), arc("#be965f", x, y, 74, 0, math.pi * 2, 2) }, 0.6)
			end
		end
	end

	-- 物の足元にたまる陰
	local shade = {}
	for _, o in stage.obstacles do
		if o.round then
			table.insert(shade, tube("#341822", o.w / 2 + 7, o.w / 2 + 7, 0.2, { o.x + o.w / 2, 0.75, o.y + o.h / 2 }))
		else
			table.insert(shade, box("#341822", { o.w + 12, 0.2, o.h + 12 }, { o.x + o.w / 2, 0.75, o.y + o.h / 2 }))
		end
	end
	paint(shade, 0.2)
end

return Ground
