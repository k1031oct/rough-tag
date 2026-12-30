-- 校庭。x は東西、z は南北（北が -z）。原点が中央。
-- solids: x, z は中心、w, d は幅と奥行き、h は高さ。
--   高さは JUMPABLE 以下（跳び乗れる）か、CLIMB_PROOF 以上（乗れない）のどちらかにする
--   blocksView: ホー先生の視線をさえぎる ／ look: 見た目の種類（StageBuilder が作る）
local Stage = {
	halfWidth = 60,
	halfDepth = 40,
	JUMPABLE = 3,
	CLIMB_PROOF = 10,
}

local function solid(look, x, z, w, d, h, blocksView)
	return { look = look, x = x, z = z, w = w, d = d, h = h, blocksView = blocksView }
end

Stage.solids = {
	solid("shed", -38, -22, 14, 8, 12, true), -- 体育倉庫
	solid("hedge", -16, -22, 4, 14, 10, true), -- 高い生け垣
	solid("hedge", 26, 24, 18, 4, 10, true),
	solid("shed", 42, -18, 10, 8, 12, true),
	solid("tree", -36, 6, 3, 3, 14, true),
	solid("tree", 18, -26, 3, 3, 14, true),
	solid("tree", 44, 8, 3, 3, 14, true),
	solid("gym", 4, 0, 12, 8, 10, false), -- ジャングルジム（すき間から見える）
	solid("slide", 22, 0, 12, 4, 10, false), -- 滑り台の置物
	solid("podium", 2, 24, 8, 5, 3, false), -- 朝礼台
	solid("tires", -22, 20, 12, 3, 2, false),
	solid("tires", 4, -20, 8, 3, 2, false),
	solid("flowers", -46, 28, 12, 4, 1.5, false),
}

-- 開始位置。1番目が鬼
Stage.spawns = {
	{ x = -8, z = 8 },
	{ x = -52, z = -32 },
	{ x = 52, z = -32 },
	{ x = -52, z = 18 },
	{ x = 52, z = 32 },
	{ x = -14, z = 34 },
}

-- ホー先生の巡回。となり合う点の間は、まっすぐ歩ける
Stage.patrol = {
	{ x = -8, z = -10 },
	{ x = -26, z = -8 },
	{ x = -28, z = 13 },
	{ x = -8, z = 14 },
	{ x = 14, z = 14 },
	{ x = 36, z = 14 },
	{ x = 34, z = -8 },
	{ x = 14, z = -12 },
}

return Stage
