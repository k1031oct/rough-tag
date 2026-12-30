-- ステージの定義。部品を並べるだけで、当たり判定・AI・3D表示のすべてに反映される。
--
-- obstacles（矩形の障害物）
--   tall: 視界をさえぎる。乗れない。tall:false は視界を通す
--   top: 上面の高さ。34以下ならジャンプで乗れる・越えられる（TERRAIN.hop）
--   climb: 押し続けるとよじ登れる
--   rise: { axis, from, to } 坂。軸の向きに高さが from → to と変わる。高い側は台の縁に付ける
--   slick: 坂の上に立つと低い側へ滑り降りる（滑り台）
--   round / spin: 丸い遊具 / 触れた者を弾く
--   jet: 噴水。決まった間隔で水が上がり、上にいる者を吹き飛ばす。上がっている間は視線を通さない
--   tier: 段の上の方。一度には上がれないが、手前の段から順に上がれる（AIの経路用）
-- zones（通り抜けられる場所）
--   bush: 矩形の茂み。視界を通さない（look: 'curtain' 幕 / 'sheets' 干したシーツ / 'towels' 干したタオル は、見た目だけが変わる） / puddle: 楕円の水たまり。走り込むと転ぶ
--   canopy: 木の上の葉の中。登っている者だけが隠れる / pond: 楕円の池。足が遅くなる
--   sandbox: 砂場。足が少し遅くなり、砂かけが強くなる / wax: 滑る床。曲がりにくく、スライディングが伸びる
--   mat: 転んでも早く起き上がれる / spring: 踏切板。走り込むと高く跳ぶ
--   stream: 流れるプール。足が少し遅くなり、flow の向きへいつも流される / gust: 突風の通り道。決まった間隔で flow の向きへ押される
-- すべてのステージは同じ広さ（bounds）にそろえる。show: 結果画面でキャラが立つ、開けた場所
local List = require("./List")
local function box(kind, x, y, w, h, tall, extra)
	if tall == nil then
		tall = true
	end
	if extra == nil then
		extra = {}
	end
	return List.merge({ kind = kind, x = x, y = y, w = w, h = h, tall = tall }, extra)
end

local function low(kind, x, y, w, h, top, extra)
	if extra == nil then
		extra = {}
	end
	return box(kind, x, y, w, h, false, List.merge({ top = top }, extra))
end

local function ramp(kind, x, y, w, h, axis, from, to, extra)
	if extra == nil then
		extra = {}
	end
	return box(kind, x, y, w, h, false, List.merge({ rise = { axis = axis, from = from, to = to } }, extra))
end

local function bush(x, y, w, h)
	return { kind = "bush", x = x, y = y, w = w, h = h }
end

local function oval(kind, x, y, rx, ry)
	return { kind = kind, x = x, y = y, rx = rx, ry = ry }
end

local function puddle(x, y, rx, ry)
	return oval("puddle", x, y, rx, ry)
end

local function area(kind, x, y, w, h, extra)
	if extra == nil then
		extra = {}
	end
	return List.merge({ kind = kind, x = x, y = y, w = w, h = h }, extra)
end

local BOUNDS = { x = 24, y = 72, w = 912, h = 444 }

local SCHOOLYARD = {
	id = "schoolyard",
	bounds = BOUNDS,
	show = { 290, 480 },
	obstacles = {
		box("shed", 120, 135, 130, 62),
		box("hedge", 345, 130, 34, 112),
		-- ジャングルジムと滑り台：よじ登って、東側へ滑り降りる
		low("gym", 440, 262, 112, 74, 48, { climb = true }),
		ramp("chute", 552, 284, 92, 30, "x", 48, 0, { slick = true }),
		-- 朝礼台とスロープ
		low("podium", 500, 438, 70, 44, 30),
		ramp("ramp", 436, 442, 64, 36, "x", 0, 30),
		low("spinner", 102, 282, 56, 56, 44, { round = true, spin = true }),
		box("tree", 640, 140, 40, 34),
		box("shed", 770, 185, 96, 62),
		box("tree", 215, 300, 40, 34),
		box("hedge", 610, 415, 150, 32),
		box("tree", 765, 335, 40, 34),
		low("tires", 330, 400, 96, 26, 18),
		low("flowers", 100, 420, 104, 28, 12),
		low("tires", 520, 185, 60, 26, 18),
	},
	zones = {
		bush(36, 212, 66, 50),
		bush(698, 88, 84, 46),
		bush(590, 460, 90, 46),
		puddle(297, 175, 36, 32),
		puddle(862, 312, 44, 30),
	},
	patrol = {
		{ 412, 240 },
		{ 405, 268 },
		{ 300, 270 },
		{ 280, 370 },
		{ 470, 370 },
		{ 580, 385 },
		{ 710, 350 },
		{ 700, 230 },
		{ 590, 235 },
		{ 500, 240 },
	},
	spawns = { { 480, 225 }, { 80, 110 }, { 880, 110 }, { 80, 490 }, { 890, 440 }, { 395, 485 } },
}

-- 公園：ひょうたん池の橋、噴水、登れる木、砂場
local PARK = {
	id = "park",
	bounds = BOUNDS,
	show = { 440, 486 },
	obstacles = {
		low("fountain", 438, 248, 84, 84, 14, { round = true, jet = true }),
		low("bridge", 209, 240, 32, 120, 8),
		low("climbtree", 640, 178, 50, 50, 48, { climb = true }),
		low("climbtree", 300, 128, 50, 50, 48, { climb = true }),
		box("kiosk", 770, 120, 92, 58),
		box("hedge", 90, 150, 120, 30),
		box("hedge", 610, 330, 32, 100),
		box("tree", 475, 130, 40, 34),
		box("tree", 840, 330, 40, 34),
		box("tree", 330, 395, 40, 34),
		low("bench", 552, 140, 22, 78, 16),
		low("bench", 420, 400, 86, 22, 16),
		low("bench", 760, 250, 86, 22, 16),
		low("flowers", 110, 420, 110, 28, 12),
	},
	zones = {
		oval("pond", 160, 300, 64, 54),
		oval("pond", 290, 300, 64, 54),
		area("canopy", 640, 178, 50, 50),
		area("canopy", 300, 128, 50, 50),
		area("sandbox", 690, 394, 124, 86),
		bush(34, 220, 58, 62),
		bush(866, 418, 62, 70),
		bush(385, 80, 78, 44),
		bush(520, 452, 76, 54),
	},
	patrol = {
		{ 400, 200 },
		{ 540, 235 },
		{ 585, 300 },
		{ 575, 385 },
		{ 540, 382 },
		{ 400, 372 },
		{ 388, 215 },
		{ 260, 210 },
		{ 262, 96 },
		{ 365, 92 },
		{ 368, 170 },
	},
	spawns = { { 480, 212 }, { 56, 100 }, { 900, 100 }, { 56, 490 }, { 890, 390 }, { 400, 480 } },
}

-- 体育館：ステージ壇と幕、観覧席、跳び箱と踏切板、マット、ワックスのきいた床
local GYM = {
	id = "gym",
	bounds = BOUNDS,
	show = { 440, 486 },
	obstacles = {
		low("stage", 330, 72, 300, 92, 30),
		ramp("ramp", 266, 88, 64, 54, "x", 0, 30),
		ramp("ramp", 630, 88, 64, 54, "x", 30, 0),
		-- 観覧席：手前の段から順に上がる。両端の壁は、横から最上段へ突っかからないため
		low("seat", 828, 200, 36, 200, 14),
		low("seat", 864, 200, 36, 200, 28),
		low("seat", 900, 200, 36, 200, 42, { tier = true }),
		box("panel", 896, 186, 40, 14),
		box("panel", 896, 400, 40, 14),
		low("vault", 470, 288, 70, 36, 28),
		low("vault", 122, 262, 36, 66, 28),
		box("lockers", 60, 96, 120, 40),
		box("cart", 240, 232, 62, 42),
		box("cart", 690, 236, 62, 42),
		box("divider", 585, 400, 130, 20),
		box("divider", 372, 380, 20, 92),
		low("bench", 450, 432, 90, 20, 16),
	},
	zones = {
		area("bush", 336, 78, 72, 50, { look = "curtain" }),
		area("bush", 552, 78, 72, 50, { look = "curtain" }),
		area("spring", 430, 290, 32, 32),
		area("mat", 548, 276, 92, 60),
		area("spring", 124, 226, 32, 30),
		area("mat", 100, 336, 80, 70),
		area("mat", 768, 250, 54, 100),
		area("wax", 200, 320, 150, 150),
		area("wax", 640, 430, 170, 76),
		area("wax", 400, 180, 150, 60),
	},
	patrol = {
		{ 400, 210 },
		{ 560, 210 },
		{ 665, 200 },
		{ 660, 320 },
		{ 655, 370 },
		{ 560, 370 },
		{ 420, 355 },
		{ 345, 330 },
		{ 330, 210 },
	},
	spawns = { { 480, 212 }, { 50, 170 }, { 780, 110 }, { 60, 490 }, { 860, 480 }, { 300, 492 } },
}

local EAST = { x = 1, y = 0 }
local WEST = { x = -1, y = 0 }
local SOUTH = { x = 0, y = 1 }
local NORTH = { x = 0, y = -1 }

-- 屋上：干したシーツ、貯水タンク、滑り降りられる太陽光パネル、回る換気扇、突風の通り道
local ROOFTOP = {
	id = "rooftop",
	bounds = BOUNDS,
	show = { 440, 486 },
	obstacles = {
		box("stairhouse", 90, 112, 112, 78),
		low("tank", 716, 122, 78, 78, 48, { climb = true }),
		ramp("ramp", 356, 250, 64, 76, "x", 0, 30),
		low("deck", 420, 250, 104, 76, 30),
		ramp("solar", 524, 250, 96, 76, "x", 30, 0, { slick = true }),
		low("vent", 232, 296, 48, 48, 40, { round = true, spin = true }),
		low("vent", 812, 296, 48, 48, 40, { round = true, spin = true }),
		box("aircon", 352, 126, 76, 40),
		box("aircon", 596, 388, 76, 40),
		box("aircon", 164, 398, 40, 70),
		low("pipe", 500, 150, 116, 18, 16),
		low("pipe", 330, 388, 120, 18, 16),
		low("bench", 868, 178, 22, 84, 16),
	},
	zones = {
		area("bush", 226, 190, 84, 44, { look = "sheets" }),
		area("bush", 790, 424, 92, 48, { look = "sheets" }),
		bush(34, 232, 62, 56),
		area("gust", 250, 440, 310, 62, { flow = EAST }),
		area("gust", 648, 176, 62, 186, { flow = NORTH }),
		puddle(530, 372, 36, 28),
		puddle(300, 104, 32, 24),
	},
	patrol = {
		{ 470, 212 },
		{ 636, 212 },
		{ 636, 345 },
		{ 560, 345 },
		{ 480, 350 },
		{ 330, 350 },
		{ 312, 262 },
		{ 336, 250 },
		{ 340, 212 },
	},
	spawns = { { 480, 212 }, { 56, 100 }, { 890, 110 }, { 56, 490 }, { 900, 400 }, { 720, 480 } },
}

-- プール：3本の流れるプールと浮き島、ウォータースライダー、飛び込み板、干したタオル
local POOL = {
	id = "pool",
	bounds = BOUNDS,
	show = { 440, 486 },
	obstacles = {
		low("float", 440, 174, 36, 74, 8),
		low("float", 656, 300, 70, 36, 8),
		low("float", 480, 348, 36, 74, 8),
		low("tower", 828, 218, 56, 48, 48, { climb = true }),
		ramp("chute", 756, 218, 72, 48, "x", 0, 48, { slick = true }),
		low("guard", 392, 278, 42, 42, 48, { climb = true }),
		box("shower", 84, 112, 130, 46),
		box("cabin", 776, 414, 104, 60),
		box("tree", 866, 326, 40, 34),
		low("bench", 110, 268, 22, 88, 16),
		low("boards", 560, 456, 72, 26, 18),
		low("bench", 170, 446, 86, 22, 16),
	},
	zones = {
		area("stream", 290, 180, 306, 62, { flow = EAST }),
		area("stream", 660, 180, 62, 236, { flow = SOUTH }),
		area("stream", 290, 354, 306, 62, { flow = WEST }),
		area("spring", 330, 128, 32, 32),
		area("spring", 596, 254, 32, 32),
		area("bush", 520, 84, 92, 46, { look = "towels" }),
		area("bush", 34, 392, 66, 58, { look = "towels" }),
		bush(872, 84, 56, 48),
		puddle(222, 226, 38, 26),
		puddle(748, 352, 32, 28),
	},
	patrol = { { 270, 160 }, { 490, 158 }, { 739, 158 }, { 739, 292 }, { 739, 436 }, { 520, 436 }, { 276, 432 }, { 270, 300 } },
	spawns = { { 250, 330 }, { 56, 200 }, { 660, 110 }, { 56, 490 }, { 900, 390 }, { 700, 490 } },
}

local STAGES = { schoolyard = SCHOOLYARD, park = PARK, gym = GYM, rooftop = ROOFTOP, pool = POOL }
local STAGE_IDS = { "schoolyard", "park", "gym", "rooftop", "pool" }

return {
	SCHOOLYARD = SCHOOLYARD,
	PARK = PARK,
	GYM = GYM,
	ROOFTOP = ROOFTOP,
	POOL = POOL,
	STAGES = STAGES,
	STAGE_IDS = STAGE_IDS,
}
