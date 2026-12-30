local List = require("../Logic/List")
-- 着せ替えの定義。見た目だけで、性能や当たり判定には影響しない（src/logic からは参照しない）。
-- 追加するときは SKINS か ACCESSORIES に1件足すだけでよい。画面とAIの抽選には自動で加わる。
local Shapes = require("./Shapes")
local ball = Shapes.ball
local box = Shapes.box
local cone = Shapes.cone
local dome = Shapes.dome
local pill = Shapes.pill
local ring = Shapes.ring
local starGeometry = Shapes.star
local tube = Shapes.tube

-- スキン：colors は「元の色 → 置き換える色」（元の色は characters.js の値）。
-- mark は体の模様（textures.js の PATTERNS）、face は顔の線などの上書き。どちらも省略可。
-- 持ち物の色（マフラー、ヘルメット、葉っぱなど）は変えず、だれなのかを見分けやすくする。
local function skin(id, ja, en, swatch, colors, extra)
	if colors == nil then
		colors = {}
	end
	if extra == nil then
		extra = {}
	end
	return List.merge({ id = id, name = { ja = ja, en = en }, swatch = swatch, colors = colors }, extra)
end

local function pyoko(body, muzzle, paw, inner)
	return { ["#fbf6f0"] = body, ["#f8ecea"] = muzzle, ["#f6e9e6"] = paw, ["#f3e3e1"] = paw, ["#f5a3b4"] = inner }
end

local function dogu(body, muzzle, belly)
	return { ["#8f5533"] = body, ["#a9744d"] = muzzle, ["#c89a6c"] = belly }
end

local function tanukeru(body, dark)
	return { ["#e0a233"] = body, ["#6f4a26"] = dark }
end

local function hariki(spine, light, body, muzzle, paw)
	return {
		["#6b452c"] = spine,
		["#8c6040"] = light,
		["#f3dfb6"] = body,
		["#f8e8c6"] = muzzle,
		["#e2b885"] = paw,
		["#cf9d68"] = paw,
	}
end

local function puko(body, belly, paw)
	return { ["#4b3673"] = body, ["#6d6285"] = belly, ["#352c49"] = paw }
end

local function kuroe(body, belly, tuft, wing)
	return { ["#223c78"] = body, ["#4a5887"] = belly, ["#3d4973"] = tuft, ["#4d5c8e"] = wing }
end

-- season: シーズン報酬で手に入れるまで選べない（meta/season.js の TRACK）
local function matsuri(swatch, colors, extra)
	return skin("matsuri", "おまつり", "Festival", swatch, colors, List.merge({ season = true }, extra))
end

local function hoshi(swatch, colors, extra)
	return skin("hoshi", "ほしぞら", "Starry Night", swatch, colors, List.merge({ season = true, mark = "stars" }, extra))
end

-- ショップで買うまで選べない（値段は meta/shop.js の SKIN_GOODS）
local function goods(id, ja, en, swatch, colors, extra)
	return skin(id, ja, en, swatch, colors, List.merge({ shop = true }, extra))
end

local SKINS = {
	pyoko = {
		skin("normal", "いつもの", "Classic", "#fbf6f0"),
		skin("sakura", "さくら", "Sakura", "#ffc6d6", pyoko("#ffc6d6", "#ffe6ec", "#ffb0c6", "#ee6f93")),
		skin("mint", "ミント", "Mint", "#a9e6cf", pyoko("#a9e6cf", "#dcf7ec", "#8ad6ba", "#f08fa6"), { mark = "speckle" }),
		skin("cocoa", "ココア", "Cocoa", "#a9744f", pyoko("#a9744f", "#e3c3a0", "#8b5a3b", "#f0a48f"), { mark = "spots" }),
		skin(
			"sky",
			"そらしま",
			"Sky Stripe",
			"#9ccdf4",
			pyoko("#9ccdf4", "#e2f2fd", "#7db9ea", "#f5a3b4"),
			{ mark = "stripes" }
		),
		matsuri("#ffdf6e", pyoko("#ffdf6e", "#fff3c4", "#f7c94a", "#f5836b"), { mark = "stripes" }),
		goods("ushi", "うし柄", "Moo Cow", "#f4f1f2", pyoko("#ffffff", "#ffe3e6", "#6d5a66", "#f5a3b4"), { mark = "cow" }),
		goods(
			"melon",
			"メロンソーダ",
			"Melon Soda",
			"#c2e67c",
			pyoko("#c2e67c", "#f1fbd6", "#93cc58", "#f58aa0"),
			{ mark = "dots" }
		),
		hoshi("#a9b0f0", pyoko("#a9b0f0", "#e8eafc", "#8890e0", "#ffd76e")),
	},
	dogu = {
		skin("normal", "いつもの", "Classic", "#8f5533"),
		skin("stone", "石ころ", "Stone", "#8b909c", dogu("#8b909c", "#a4a9b4", "#d5d8de"), { mark = "spots" }),
		skin("sand", "砂山", "Sandhill", "#d9b071", dogu("#d9b071", "#e8c892", "#f7e6c4")),
		skin("clay", "赤土", "Clay", "#b4553c", dogu("#b4553c", "#c76e52", "#e9b08f"), { mark = "stripes" }),
		matsuri("#4f66b0", dogu("#4f66b0", "#6e84c8", "#c9d4f2"), { mark = "speckle" }),
		goods("moss", "こけ", "Moss", "#7f9f55", dogu("#7f9f55", "#9cb873", "#dbe6b4"), { mark = "cow" }),
		goods("plum", "うめ", "Plum", "#c0688a", dogu("#c0688a", "#d58aa5", "#f6d3dd"), { mark = "dots" }),
		hoshi("#7d66b4", dogu("#7d66b4", "#9c88cc", "#dcd0f2")),
	},
	tanukeru = {
		skin("normal", "いつもの", "Classic", "#e0a233"),
		skin("silver", "いぶし銀", "Silver", "#b9bfcc", tanukeru("#b9bfcc", "#4a4f5e")),
		skin("maple", "もみじ", "Maple", "#dc6d3a", tanukeru("#dc6d3a", "#6b2a20"), { mark = "stripes" }),
		skin("matcha", "抹茶", "Matcha", "#a5b85a", tanukeru("#a5b85a", "#4d5a2a"), { mark = "speckle" }),
		matsuri("#d8475a", tanukeru("#d8475a", "#54182a"), { mark = "spots" }),
		goods("ramune", "ラムネ", "Ramune", "#86cfe2", tanukeru("#86cfe2", "#2f6480"), { mark = "dots" }),
		goods("momo", "もも", "Peach", "#f5a8ae", tanukeru("#f5a8ae", "#98495e"), { mark = "check" }),
		hoshi("#6a86d6", tanukeru("#6a86d6", "#28336e")),
	},
	hariki = {
		skin("normal", "いつもの", "Classic", "#8c6040"),
		skin(
			"ruby",
			"ルビー",
			"Ruby",
			"#d23c4b",
			hariki("#a81f30", "#d9485a", "#ffe3d6", "#fff0e8", "#f0a898"),
			{ face = { brow = "#a81f30" } }
		),
		skin(
			"ocean",
			"うみ",
			"Ocean",
			"#2f78c4",
			hariki("#1f569c", "#4391db", "#e4eefb", "#f3f8ff", "#a9c6ea"),
			{ face = { brow = "#1f569c" } }
		),
		skin(
			"cactus",
			"サボテン",
			"Cactus",
			"#3f9a56",
			hariki("#2a7440", "#56b06c", "#eaf4cc", "#f6fbe2", "#b9d38c"),
			{ face = { brow = "#2a7440" } }
		),
		matsuri("#f2b61c", hariki("#d9930a", "#f7c93f", "#fff4d0", "#fffaea", "#f3c78a"), { face = { brow = "#a86a00" } }),
		goods(
			"lava",
			"ようがん",
			"Lava",
			"#e2562c",
			hariki("#43333c", "#e2562c", "#f6cfa8", "#fbe3c6", "#d98a5c"),
			{ face = { brow = "#43333c" }, mark = "cow" }
		),
		goods(
			"cotton",
			"わたあめ",
			"Cotton Candy",
			"#f2a0cc",
			hariki("#f2a0cc", "#93cdf2", "#fff1f8", "#fffafd", "#f7bfdc"),
			{ face = { brow = "#c2608f" }, mark = "dots" }
		),
		hoshi("#7e60c4", hariki("#563a96", "#8e70d2", "#f1eafe", "#faf7ff", "#bda8ea"), { face = { brow = "#563a96" } }),
	},
	puko = {
		skin("normal", "いつもの", "Classic", "#4b3673"),
		skin("grape", "ぶどう", "Grape", "#6b3f93", puko("#6b3f93", "#9a72bf", "#4d2c6d"), { mark = "speckle" }),
		skin("azuki", "あずき", "Azuki", "#7b3140", puko("#7b3140", "#a65b68", "#5a212e")),
		skin("teal", "ふかうみ", "Deep Sea", "#1f5f6e", puko("#1f5f6e", "#4b8f9c", "#15454f"), { mark = "stripes" }),
		matsuri("#c9447f", puko("#c9447f", "#ef9cc0", "#8f2a58"), { mark = "spots" }),
		goods("mikan", "みかん", "Mandarin", "#dc7a2c", puko("#dc7a2c", "#f6bd84", "#98501a"), { mark = "dots" }),
		goods("wakaba", "わかば", "New Leaf", "#4f9a58", puko("#4f9a58", "#a2d3a0", "#2f6638"), { mark = "check" }),
		hoshi("#35589e", puko("#35589e", "#8ba6de", "#1f3566")),
	},
	kuroe = {
		skin("normal", "いつもの", "Classic", "#223c78"),
		skin("wine", "ワイン", "Wine", "#6d2440", kuroe("#6d2440", "#94435f", "#82324e", "#a85472")),
		skin("forest", "森", "Forest", "#1f5a41", kuroe("#1f5a41", "#3f8263", "#2d6d51", "#4d9572")),
		skin("violet", "すみれ", "Violet", "#4b3a94", kuroe("#4b3a94", "#7462bd", "#5c4aa8", "#8573cc")),
		matsuri("#e6e9f4", kuroe("#e6e9f4", "#ffffff", "#c4cbe0", "#f5f7ff")),
		goods(
			"peacock",
			"くじゃく",
			"Peacock",
			"#1b8a90",
			kuroe("#1b8a90", "#7cc46a", "#2f62b4", "#46b0a0"),
			{ mark = "dots" }
		),
		goods(
			"flamingo",
			"フラミンゴ",
			"Flamingo",
			"#ec7f9e",
			kuroe("#ec7f9e", "#fbc4d2", "#d05a80", "#f7a8bd"),
			{ mark = "stripes" }
		),
		hoshi("#1a2148", kuroe("#1a2148", "#e8c95e", "#e8c95e", "#3c4684"), { mark = "plain" }),
	},
}

-- 頭のどこに付けるか（頭の中心が原点、+Z が正面）。top: 頭のてっぺん, clip: こめかみの上, eyes: 目の前 [間隔, 高さ, 奥行き]
local MOUNT = {
	pyoko = { top = { 0, 14.6, 4 }, clip = { 12.6, 10.6, 8.4 }, eyes = { 8.8, -0.4, 17 } },
	dogu = { top = { 0, 22.4, 0 }, clip = { 13.4, 9.6, 9.6 }, eyes = { 8.8, -0.4, 17 } },
	tanukeru = { top = { 0, 16.8, 3 }, clip = { 12, 13.4, 7.6 }, eyes = { 8.8, -0.4, 19 } },
	hariki = { top = { 0, 19, 5 }, clip = { 11.6, 14, 9 }, eyes = { 8.8, -0.4, 17 } },
	puko = { top = { 0, 16, 3 }, clip = { 12, 13.2, 7.6 }, eyes = { 8.8, -0.4, 17 } },
	kuroe = { top = { 0, 15.4, 4 }, clip = { 11, 11, 9 }, eyes = { 8.8, -0.4, 17 } },
}

local function add(arg, arg1)
	local x = arg[1]
	local y = arg[2]
	local z = arg[3]
	local a = arg1[1]
	local b = arg1[2]
	local c = arg1[3]
	return { x + a, y + b, z + c }
end

local function both(make)
	return List.flatMap({ 1, -1 }, make)
end

-- アクセサリー：頭のスロット1つ。parts は取り付け位置を受け取って部品の一覧を返す
local ACCESSORIES = {
	{
		id = "none",
		name = { ja = "なし", en = "None" },
		icon = "－",
		parts = function()
			return {}
		end,
	},
	{
		id = "cap",
		name = { ja = "キャップ", en = "Cap" },
		icon = "🧢",
		parts = function(arg)
			local top = arg.top
			return {
				dome("#2f7fd6", 10.4, add(top, { 0, -1.6, 0 }), { 8, 0, 0 }, { 1, 0.86, 1 }),
				starGeometry("#ffe14d", 3, add(top, { 0, 3.4, 9.6 }), { -22, 0, 0 }, 1),
				ball("#1f5fae", { 8.6, 1.3, 8 }, add(top, { 0, -1.4, 10.4 }), { 12, 0, 0 }),
				ball("#ffffff", { 1.7, 1.4, 1.7 }, add(top, { 0, 7.4, -1 })),
			}
		end,
	},
	{
		id = "ribbon",
		name = { ja = "リボン", en = "Ribbon" },
		icon = "🎀",
		parts = function(arg)
			local top = arg.top
			return {
				both(function(k)
					return {
						ball("#ff5c8a", { 6.6, 5.6, 3.4 }, add(top, { k * 7.4, 3.6, 2 }), { 0, 0, k * 14 }),
						ball("#ff86a8", { 2.6, 4.8, 2.6 }, add(top, { k * 11.6, 3.8, 2 }), { 0, 0, k * 8 }),
					}
				end),
				ball("#e23a6d", { 3.2, 3.4, 3 }, add(top, { 0, 3.2, 2.6 })),
			}
		end,
	},
	{
		-- 目が隠れると表情が読めないので、枠だけにする
		id = "glasses",
		name = { ja = "まるメガネ", en = "Round Glasses" },
		icon = "👓",
		parts = function(arg)
			local x = arg.eyes[1]
			local y = arg.eyes[2]
			local z = arg.eyes[3]
			return {
				both(function(k)
					return {
						ring("#8a4fd0", 6.7, 1.1, { k * x, y, z }, { 0, k * 18, 0 }),
						tube("#8a4fd0", 0.8, 0.8, 15, { k * (x + 9.6), y + 0.6, z - 8.6 }, { 90, 0, k * 12 }, nil, 8),
					}
				end),
				pill("#8a4fd0", 0.9, 1.6, { 0, y + 0.8, z + 1.4 }, { 0, 0, 90 }),
			}
		end,
	},
	{
		id = "star",
		name = { ja = "星の髪留め", en = "Star Clip" },
		icon = "⭐",
		parts = function(arg)
			local clip = arg.clip
			return { starGeometry("#ffd83d", 6.8, add(clip, { 0, 0, 3 }), { -16, 20, -10 }) }
		end,
	},
	{
		id = "crown",
		name = { ja = "王冠", en = "Crown" },
		icon = "👑",
		parts = function(arg)
			local top = arg.top
			return {
				tube("#ffc62e", 7.8, 7, 4.6, add(top, { 0, 2, 0 })),
				List.flatMap(
					List.from({ length = 6 }, function(_, i)
						return i * math.pi / 3
					end),
					function(a)
						local x, z = math.sin(a) * 6.6, math.cos(a) * 6.6
						return {
							cone("#ffc62e", 3.4, 6, add(top, { x, 6.4, z }), nil, nil, 4),
							ball(
								if a % 2 > 1 then "#4fc3ff" else "#ff4f64",
								{ 1.3, 1.3, 1.3 },
								add(top, { x * 1.16, 2.2, z * 1.16 }),
								nil,
								10
							),
						}
					end
				),
			}
		end,
	},
	{
		id = "party",
		name = { ja = "とんがり帽子", en = "Party Hat" },
		icon = "🎉",
		parts = function(arg)
			local top = arg.top
			return {
				cone("#ff8a2b", 7.4, 19, add(top, { 0, 8.4, 0 }), { -6, 0, 0 }),
				Shapes.band("#fff3c4", 6.2, 1.3, add(top, { 0, 1.6, 0.4 }), { 84, 0, 0 }),
				Shapes.band("#38b7a6", 3.6, 1.1, add(top, { 0, 9.2, -0.4 }), { 84, 0, 0 }),
				ball("#fff3c4", { 3, 3, 3 }, add(top, { 0, 18, -1.2 })),
			}
		end,
	},
}

local function find(list, id)
	return List.find(list, function(o)
		return o.id == id
	end) or list[1]
end

local function skinOf(id, look)
	return find(SKINS[id] or { skin("normal", "", "", "#fff") }, look and look.skin)
end

local function accessoryOf(look)
	return find(ACCESSORIES, look and look.accessory)
end

local function accessoryParts(id, look)
	return if MOUNT[id] then accessoryOf(look).parts(MOUNT[id]) else {}
end

-- 落ちた小物の形（logic/trinkets.js）。付けている物がそのまま落ちる。何も付けていなければ、ポケットのハンカチ
local HANKY = "hanky"
local function trinketOf(look)
	return if accessoryOf(look).id == "none" then HANKY else accessoryOf(look).id
end

local function trinketParts(id)
	return if id == HANKY
		then {
			box("#ffffff", { 17, 2.4, 17 }, { 0, 1.4, 0 }, { 0, 12, 0 }, 1),
			box("#7fb8ef", { 17.2, 2.6, 3 }, { 0, 1.5, 3 }, { 0, 12, 0 }, 1),
			box("#ffffff", { 12, 2.4, 12 }, { 1, 3.6, -1 }, { 0, 40, 0 }, 1),
		}
		else accessoryOf({ accessory = id }).parts({ top = { 0, 1, 0 }, clip = { 0, 6, -3 }, eyes = { 8.8, 7, 0 } })
end

-- 選べるか。owned は保存データの持ち物
local function unlocked(id, s, owned)
	return not (s.season or s.shop) or owned[`skin/{id}/{s.id}`] == true
end

-- 保存された値がなくなった項目を指していても、既定の見た目に直す
local function cleanLook(id, look)
	return { skin = skinOf(id, look).id, accessory = accessoryOf(look).id }
end

local function pick(list, rng)
	return list[math.floor(rng() * #list) + 1]
end

-- 半分は「いつもの」色にする。シリーズの顔を覚えてもらい、遠目でも見分けられるように
local function randomLook(id, rng)
	if rng == nil then
		rng = math.random
	end
	return { skin = if rng() < 0.5 then "normal" else pick(SKINS[id], rng).id, accessory = pick(ACCESSORIES, rng).id }
end

return {
	SKINS = SKINS,
	ACCESSORIES = ACCESSORIES,
	skinOf = skinOf,
	accessoryOf = accessoryOf,
	accessoryParts = accessoryParts,
	HANKY = HANKY,
	trinketOf = trinketOf,
	trinketParts = trinketParts,
	unlocked = unlocked,
	cleanLook = cleanLook,
	randomLook = randomLook,
}
