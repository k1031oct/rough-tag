-- キャラクターを基本形状で組み立てる。原点は足元、正面は +Z、1単位 = ロジックの1px。
local Cosmetics = require("./Cosmetics")
local Face = require("./Face")
local Scene = require("./Scene")
local Shapes = require("./Shapes")
local List = require("../Logic/List")
local ball, box, cone, dome, pill, ring, tube, band =
	Shapes.ball, Shapes.box, Shapes.cone, Shapes.dome, Shapes.pill, Shapes.ring, Shapes.tube, Shapes.band

local INK = "#241c2e"
local TIP = "#ffa24d" -- 長い針の先の色
local function plaster() -- 頬のばんそうこう
	return {
		box("#ffe9c4", { 9, 3.2, 1.2 }, { 9, -4.6, 15.4 }, { 0, 32, 24 }, 0.6),
		box("#ffe9c4", { 3.2, 9, 1.2 }, { 9, -4.6, 15.4 }, { 0, 32, 24 }, 0.6),
	}
end
-- 中心 c・半径 r の球の表面に、外向きの針を均等に並べる
local function spines(c, r: number, length: number, count: number, keep: (Vector3) -> boolean)
	local out = {}
	for i = 0, count * 2 - 1 do
		local y = 1 - (i + 0.5) / count
		local a = i * 2.39996
		local q = math.sqrt(math.max(0, 1 - y * y))
		local n = Vector3.new(math.cos(a) * q, y, math.sin(a) * q)
		if not keep(n) then
			continue
		end
		local dir = (n + Vector3.new(0, 0, -0.35)).Unit -- 後ろへ流す
		local side = if math.abs(dir.Y) > 0.99 then Vector3.xAxis else dir:Cross(Vector3.yAxis).Unit
		local rot = CFrame.fromMatrix(Vector3.zero, side, dir, side:Cross(dir))
		local at = Vector3.new(c[1], c[2], c[3]) + n * r + dir * length * 0.32
		table.insert(
			out,
			ball(if i % 3 ~= 0 then "#6b452c" else "#8c6040", { 3.9, length / 2 + 3.7, 3.9 }, { at.X, at.Y, at.Z }, rot)
		) -- 先の丸い、痛くなさそうな針
		if length > 9 then
			local tip = at + dir * (length * 0.5 + 1.8)
			table.insert(out, ball(TIP, { 2.7, 2.7, 2.7 }, { tip.X, tip.Y, tip.Z }))
		end
	end
	return out
end

-- 頭の中心は (0,0,0)、胴の中心も (0,0,0) として部品を並べる
-- build: 体全体の [幅, 高さ, 奥行き] の倍率。遠目の輪郭を変える（当たり判定は全員同じ）
-- soft: 色に混ぜる乳白色の割合（省略時は SOFT）
local LOOKS = {
	pyoko = {
		mark = "plain",
		face = { line = INK, calm = "dot", mouth = "o" },
		muzzle = { { 8, 6, 5 }, { 0, -4.5, 13.5 } },
		body = "#fbf6f0",
		belly = "#ffffff",
		paw = "#f6e9e6",
		foot = "#f3e3e1",
		head = {
			coat = function()
				return { ball("#f8ecea", { 8, 6, 5 }, { 0, -4.5, 13.5 }) }
			end,
			gloss = function()
				return { ball("#ef8aa0", { 2, 1.4, 1.5 }, { 0, -1.8, 18.4 }) }
			end,
		},
		build = { 0.9, 1.1, 0.92 },
		-- 長い耳。左耳だけ、途中でぺたんと折れている
		ears = {
			at = { 6.5, 13, -1 },
			coat = function(k)
				return if k > 0
					then { pill("#fbf6f0", 5, 28, { 0, 17, 0 }, nil, { 1, 1, 0.62 }) }
					else {
						pill("#fbf6f0", 5, 13, { 0, 9, 0 }, nil, { 1, 1, 0.62 }),
						pill("#fbf6f0", 4.8, 13, { -6.6, 17, 1.6 }, { 0, 0, 118 }, { 1, 1, 0.62 }),
					}
			end,
			gloss = function(k)
				return if k > 0
					then { pill("#f5a3b4", 2.6, 23, { 0, 17, 3.4 }, nil, { 1, 1, 0.5 }) }
					else { pill("#f5a3b4", 2.6, 9, { 0, 8, 3.4 }, nil, { 1, 1, 0.5 }) }
			end,
			spread = 0.16,
		},
		torso = {
			gloss = function()
				return {
					band("#dc3440", 13, 5, { 0, 9.5, 1.2 }, { 84, 0, 0 }, { 1, 1, 0.85 }),
					ball("#c22a37", { 5.4, 5, 4.6 }, { -10, 8, 11.5 }),
				}
			end,
		},
		tail = {
			at = { 0, 13, -13 },
			coat = function()
				return { ball("#ffffff", { 6.5, 6.5, 6.5 }, { 0, 0, 0 }) }
			end,
		},
		cape = {
			at = { -8, 28, -11 },
			gloss = function()
				return {
					box("#dc3440", { 10, 2.6, 32 }, { 0, 0, -16 }, nil, 1.2),
					box("#ffffff", { 10.2, 2.8, 3 }, { 0, 0, -24 }, nil, 1),
					box("#dc3440", { 7.6, 2.4, 22 }, { 6, 1, -11 }, { 0, -16, 0 }, 1.1),
				}
			end,
		},
	},
	dogu = {
		mark = "plain",
		face = { line = INK, calm = "line", mouth = "flat" },
		muzzle = { { 9, 7, 7 }, { 0, -4, 13 } },
		build = { 1.02, 1.04, 1.03 },
		soft = 0.08,
		body = "#8f5533",
		belly = "#c89a6c",
		paw = "#8f5533",
		foot = "#e9b192",
		head = {
			coat = function()
				return { ball("#a9744d", { 9, 7, 7 }, { 0, -4, 13 }) }
			end,
			gloss = function()
				return {
					ball("#f2a48f", { 4.4, 3.6, 3.6 }, { 0, -1.6, 20.4 }),
					box("#ffffff", { 5.4, 3.6, 1.8 }, { 0, -9.4, 17.8 }, nil, 0.8),
					-- ヘルメットとランプ
					dome("#ffc21f", 14.4, { 0, 9.4, 0 }, { 6, 0, 0 }, { 1, 0.98, 1 }),
					band("#e09a10", 14.8, 1.9, { 0, 9.8, 0 }, { 96, 0, 0 }),
					tube("#5b5568", 5.2, 6, 6, { 0, 14.6, 13 }, { 74, 0, 0 }),
					ball("#fffbd6", { 4.9, 4.9, 2.6 }, { 0, 15.6, 16.2 }, { -16, 0, 0 }),
				}
			end,
		},
		-- 掘るための平たい手
		hand = {
			gloss = function()
				return {
					ball("#f0b89a", { 10.6, 11.4, 4 }, { 0, -14.6, 1 }),
					List.map({ -5.6, 0, 5.6 }, function(x)
						return pill("#fff2e4", 2.3, 3.4, { x, -24 + math.abs(x) * 0.3, 1.6 }, nil, { 1, 1, 0.8 })
					end),
				}
			end,
		},
		tail = {
			at = { 0, 11, -13 },
			coat = function()
				return { pill("#c98a6d", 2.4, 6, { 0, 0, -3 }, { 70, 0, 0 }) }
			end,
		},
	},
	tanukeru = {
		mark = "plain",
		face = { line = INK, white = true, calm = "lid" },
		facePush = 1.15,
		muzzle = { { 8.5, 6, 6 }, { 0, -5, 12.8 } },
		build = { 1.17, 1.03, 1.17 },
		soft = 0.08,
		body = "#e0a233",
		belly = "#fff6e2",
		paw = "#6f4a26",
		foot = "#6f4a26",
		head = {
			coat = function()
				return {
					ball("#fff3da", { 8.5, 6, 6 }, { 0, -5, 12.8 }),
					ball("#6f4a26", { 6.4, 5.4, 4 }, { 8.4, 0.4, 12.4 }, { 0, 34, -24 }),
					ball("#6f4a26", { 6.4, 5.4, 4 }, { -8.4, 0.4, 12.4 }, { 0, -34, 24 }),
				}
			end,
			gloss = function()
				return {
					ball(INK, { 2.8, 2.2, 2.2 }, { 0, -2, 18.8 }),
					-- 頭の葉っぱ
					ball("#46b93f", { 11.6, 1.8, 17.4 }, { 0, 18, 2 }, { -14, 24, 0 }),
					pill("#2a8234", 1.1, 28, { 0, 19.6, 2 }, { 76, 24, 0 }),
				}
			end,
		},
		ears = {
			at = { 12, 11, -1 },
			coat = function()
				return { ball("#6f4a26", { 5.6, 6, 3.6 }, { 0, 1, 0 }), ball("#e0a233", { 3.4, 3.8, 2 }, { 0, 0.6, 2.8 }) }
			end,
			spread = 0.35,
		},
		tail = {
			at = { 0, 13, -12 },
			coat = function()
				return {
					ball("#e0a233", { 8.4, 8.4, 8 }, { 0, 1, -5 }),
					ball("#6f4a26", { 11.6, 11.6, 6 }, { 0, 6, -13 }, { -24, 0, 0 }),
					ball("#e0a233", { 13, 13, 6.6 }, { 0, 11, -19 }, { -30, 0, 0 }),
					ball("#6f4a26", { 11.4, 11.4, 7 }, { 0, 17, -25 }, { -35, 0, 0 }),
					ball("#e0a233", { 7, 7, 6 }, { 0, 22.5, -29.5 }, { -40, 0, 0 }),
				}
			end,
		},
	},
	hariki = {
		mark = "plain",
		face = { line = INK, brow = "#6b452c", calm = "lid", mouth = "frown" },
		muzzle = { { 7.4, 6, 8 }, { 0, -4, 13.5 } },
		build = { 1.05, 0.95, 1.06 },
		soft = 0.1,
		urchin = true,
		body = "#f3dfb6",
		belly = "#fff3d6",
		paw = "#e2b885",
		foot = "#cf9d68",
		head = {
			coat = function()
				return { ball("#f8e8c6", { 7.4, 6, 8 }, { 0, -4, 13.5 }) }
			end,
			gloss = function()
				return {
					ball(INK, { 3.2, 2.8, 2.8 }, { 0, -2.4, 21.6 }),
					plaster(),
					spines({ 0, 1, -3 }, 16.6, 13, 34, function(n)
						return n.Z < 0.38 - math.max(0, n.Y) * 0.25 and n.Y > -0.55
					end),
				}
			end,
		},
		torso = {
			gloss = function()
				return spines({ 0, 0, -2 }, 11.6, 10, 18, function(n)
					return n.Z < 0.02
				end)
			end,
		},
		ears = {
			at = { 13, 9.5, 7 },
			coat = function()
				return { ball("#e2b885", { 4.4, 4.6, 2.6 }, { 0, 0, 0 }) }
			end,
			spread = 0.4,
		},
	},
	puko = {
		mark = "plain",
		face = { line = "#fff", white = true, calm = "line" },
		muzzle = { { 6.6, 5, 5.4 }, { 0, -5, 13.4 } },
		build = { 0.94, 0.94, 0.94 },
		soft = 0.08,
		body = "#4b3673",
		belly = "#6d6285",
		paw = "#352c49",
		foot = "#352c49",
		head = {
			coat = function()
				return { ball("#e9e2f2", { 6.6, 5, 5.4 }, { 0, -5, 13.4 }), ball("#ffffff", { 4, 15, 15.6 }, { 0, 2.6, 0.4 }) }
			end,
			-- 耳もとの花は、本人いわく「においけし」
			gloss = function()
				return {
					ball(INK, { 2.6, 2, 2 }, { 0, -2.6, 18.8 }),
					List.map({ 0, 1, 2, 3, 4 }, function(i)
						return ball(
							"#ff9fd0",
							{ 3.3, 3.3, 1.6 },
							{ 13.6 + math.cos(i * 1.257) * 3.7, 10.6 + math.sin(i * 1.257) * 3.7, 9 },
							{ 0, 36, 0 },
							10
						)
					end),
					ball("#ffe04a", { 2.3, 2.3, 2 }, { 13.8, 10.6, 9.8 }, nil, 10),
				}
			end,
		},
		torso = {
			coat = function()
				return { ball("#ffffff", { 4.6, 13.4, 6 }, { 0, 1.4, -7.6 }) }
			end,
		},
		ears = {
			at = { 12, 11, 0 },
			coat = function()
				return { ball("#4b3673", { 4.8, 5, 3.4 }, { 0, 1, 0 }) }
			end,
			spread = 0.3,
		},
		-- 大きなふさふさのしっぽ。白い筋が背中から先まで通る
		tail = {
			at = { 0, 12, -12 },
			coat = function()
				return {
					List.map(
						{ { 6.5, 0, -4 }, { 11, 10, -11 }, { 15, 25, -14 }, { 17, 41, -11 }, { 14, 55, -3 }, { 8, 60, 9 } },
						function(arg)
							local r = arg[1]
							local y = arg[2]
							local z = arg[3]
							return ball("#4b3673", { r, r, r * 0.84 }, { 0, y, z })
						end
					),
					List.map({
						{ 2.8, 3, -8 },
						{ 4.4, 13, -19.6 },
						{ 6, 28, -25 },
						{ 6.8, 43, -23.4 },
						{ 6.6, 58, -12 },
						{ 5.6, 67, 3 },
					}, function(arg)
						local r = arg[1]
						local y = arg[2]
						local z = arg[3]
						return ball("#ffffff", { r, 9.4, 4.6 }, { 0, y, z })
					end),
				}
			end,
		},
	},
	kuroe = {
		base = "feather",
		face = { line = "#fff", white = true, beak = true, calm = "lid" },
		build = { 0.9, 1.12, 0.94 },
		soft = 0.06,
		body = "#223c78",
		belly = "#4a5887",
		paw = "#223c78",
		foot = "#f4b52e",
		head = {
			coat = function()
				return {
					pill("#223c78", 3, 17, { 0, 22, -5 }, { -34, 0, 0 }),
					pill("#3d4973", 2.6, 13, { 5, 19.6, -8 }, { -48, 0, -24 }),
					pill("#3d4973", 2.6, 13, { -5, 19.6, -8 }, { -48, 0, 24 }),
				}
			end,
			gloss = function()
				return {
					cone("#ffc431", 5.6, 17, { 0, -2.6, 21.4 }, { 94, 0, 0 }, { 1, 1, 0.78 }),
					cone("#e39a1b", 4.4, 11, { 0, -5.6, 18.6 }, { 100, 0, 0 }, { 1, 1, 0.5 }),
				}
			end,
		},
		-- 白い襟羽
		torso = {
			gloss = function()
				return {
					band("#ffffff", 12, 3.8, { 0, 10, 1 }, { 84, 0, 0 }),
					List.map({ -26, 0, 26 }, function(r)
						return ball("#ffffff", { 3.6, 4, 2 }, { r * 0.24, 4.6, 12.8 - math.abs(r) * 0.05 }, { -10, r, 0 })
					end),
				}
			end,
		},
		wing = {
			coat = function()
				return {
					ball("#223c78", { 3.8, 14, 9 }, { 0, -9, -1 }, { 10, 0, 0 }),
					List.map({ { -3, -17, 8 }, { -7, -15, 26 }, { -10, -11, 44 } }, function(arg)
						local z = arg[1]
						local y = arg[2]
						local r = arg[3]
						return ball("#4d5c8e", { 2.4, 9.4, 3.4 }, { 0.8, y, z }, { r, 0, 0 })
					end),
				}
			end,
		},
		tail = {
			at = { 0, 11, -11 },
			gloss = function()
				return List.map({ -30, 0, 30 }, function(r)
					return ball(if r then "#223c78" else "#4a5887", { 5, 1.9, 18 }, { r * 0.3, 3, -14 }, { 16, -r, 0 })
				end)
			end,
		},
	},
	hoo = {
		base = "feather",
		face = { line = "#1d4a36", beak = true, eyeX = 7.8, eyeY = -1.8, calm = "lid" },
		facePush = 1.4,
		body = "#33775a",
		belly = "#dbe8cc",
		paw = "#33775a",
		foot = "#f0ac2c",
		head = {
			coat = function()
				return {
					ball("#8fbf9d", { 8, 8.4, 3 }, { 7.4, 1.4, 12.4 }, { 0, 24, 0 }),
					ball("#8fbf9d", { 8, 8.4, 3 }, { -7.4, 1.4, 12.4 }, { 0, -24, 0 }),
					cone("#33775a", 5.4, 15, { 12.4, 17, -1 }, { 0, 0, -26 }),
					cone("#33775a", 5.4, 15, { -12.4, 17, -1 }, { 0, 0, 26 }),
				}
			end,
			gloss = function()
				return {
					cone("#f0ac2c", 3.8, 9, { 0, -5, 19 }, { 140, 0, 0 }),
					ring("#e8c35a", 7.4, 1.4, { 7.8, 1.8, 19 }, { 0, 16, 0 }),
					ring("#e8c35a", 7.4, 1.4, { -7.8, 1.8, 19 }, { 0, -16, 0 }),
					pill("#e8c35a", 1, 3, { 0, 3, 20.2 }, { 0, 0, 90 }),
				}
			end,
		},
		torso = {
			coat = function()
				return List.flatMap({ -5, 0, 5 }, function(x)
					return List.map({ 4, -2 }, function(y)
						return ball("#9dbf98", { 1.8, 1.4, 2 }, { x, y, 13.2 - math.abs(x) * 0.3 }, nil, 8)
					end)
				end)
			end,
		},
		wing = {
			coat = function()
				return { ball("#286049", { 3.8, 11.5, 8 }, { 0, -7, -1 }, { 8, 0, 0 }) }
			end,
		},
		tail = {
			at = { 0, 9, -11 },
			coat = function()
				return { ball("#286049", { 6.4, 2.4, 8 }, { 0, 0, -4 }, { 22, 0, 0 }) }
			end,
		},
		lens = true,
	},
}

-- 体つき。大きくつぶれた頭が、小さな体にのっている。部品は等身大で組み、頭と体ごとつぶす
local HEAD_Y = 31
local SQUASH = { head = { 1.24, 1.02, 1.12 }, torso = { 1.02, 0.78, 1 }, limb = 0.8 }
local SOFT = 0.2 -- 色に混ぜる乳白色の割合

local COAT = { material = Enum.Material.SmoothPlastic }
local GLOSS = { material = Enum.Material.SmoothPlastic, reflect = 0.04 }

local function build(id: string, s, extra, folder: Instance)
	local root = Scene.group() -- 位置と向き
	local pose = Scene.group(root) -- 転倒などの姿勢
	local body = Scene.group(pose) -- 弾み・傾き
	local function joint(parent, at, coated, shiny)
		local g = Scene.group(parent)
		Scene.set(g.position, at[1], at[2], at[3])
		Scene.attach(g, coated, folder, COAT)
		Scene.attach(g, shiny, folder, GLOSS)
		return g
	end
	local function call(f, ...)
		return if f then f(...) else nil
	end

	local torso = joint(body, { 0, 13, 0 }, {
		ball(s.body, { 13.5, 14, 12.5 }, { 0, 0, 0 }),
		ball(s.belly, { 9.6, 11, 9 }, { 0, -1, 4.6 }),
		call(s.torso and s.torso.coat) or {},
	}, call(s.torso and s.torso.gloss))
	local head = joint(
		body,
		{ 0, HEAD_Y, 0 },
		{ ball(s.body, { 18, 16.4, 16.4 }, { 0, 0, 0 }), call(s.head and s.head.coat) or {} },
		call(s.head and s.head.gloss)
	)
	Scene.set(torso.scale, SQUASH.torso[1], SQUASH.torso[2], SQUASH.torso[3])
	Scene.set(head.scale, SQUASH.head[1], SQUASH.head[2], SQUASH.head[3])
	local worn = if #extra > 0 then joint(head, { 0, 0, 0 }, nil, extra) else nil -- アクセサリー。落としている間は隠す
	local legs, arms = {}, {}
	for i, k in { 1, -1 } do
		legs[i] = joint(body, { k * 6.6, 5.4, 0 }, ball(s.foot, { 6, 4.8, 8.4 }, { 0, -3.4, 2.4 }))
		if s.wing then
			arms[i] = joint(body, { k * 14.5, 21, 0 }, s.wing.coat())
		else
			arms[i] = joint(
				body,
				{ k * 12, 19, 2 },
				{ pill(s.body, 4.6, 8, { 0, -5.5, 0 }), ball(s.paw, { 5, 4.8, 5 }, { 0, -11.5, 0.6 }) },
				call(s.hand and s.hand.gloss)
			)
		end
		Scene.setAll(legs[i].scale, SQUASH.limb)
		Scene.setAll(arms[i].scale, SQUASH.limb)
	end
	local urchin = nil
	if s.urchin then
		urchin = joint(
			pose,
			{ 0, 27, 0 },
			nil,
			spines({ 0, 0, 0 }, 23, 19, 40, function()
				return true
			end)
		)
		urchin.visible = false
	end
	local ears = {}
	if s.ears then
		for i, k in { 1, -1 } do
			ears[i] = joint(head, { k * s.ears.at[1], s.ears.at[2], s.ears.at[3] }, s.ears.coat(k), call(s.ears.gloss, k))
		end
	end
	local tail = if s.tail
		then joint(body, { s.tail.at[1], s.tail.at[2] * 0.72, s.tail.at[3] }, call(s.tail.coat), call(s.tail.gloss))
		else nil
	local cape = if s.cape then joint(body, { s.cape.at[1], 20, s.cape.at[3] }, nil, s.cape.gloss()) else nil

	local setMood = Face.attach(head, s.face, s.facePush or 1.03, s.muzzle, folder)

	-- ホー先生の眼鏡のレンズは視界と同じ色で光る
	local setLens = nil
	if s.lens then
		local lens = Scene.group(head)
		Scene.attach(
			lens,
			{
				ball("#ffffff", { 6.8, 6.8, 1.4 }, { 7.8, 1.8, 18.8 }, { 0, 16, 0 }),
				ball("#ffffff", { 6.8, 6.8, 1.4 }, { -7.8, 1.8, 18.8 }, { 0, -16, 0 }),
			},
			folder,
			{ material = Enum.Material.Neon }
		)
		setLens = function(hot: boolean)
			Scene.eachPart(lens, function(p)
				p.Color = Shapes.hex(if hot then "#ff5a45" else "#ffe88a")
			end)
		end
		setLens(false)
	end

	local coils = {}
	for i = 0, 5 do
		table.insert(coils, ring("#aab2c4", 3.4, 0.9, { 0, 0, 4 + i * 4.5 }))
	end
	local glove = joint(body, { 0, 19, 8 }, nil, {
		coils,
		tube("#ffffff", 7, 7, 6, { 0, 0, 32 }, { 90, 0, 0 }),
		ball("#ea2f3e", { 9.5, 9, 10.5 }, { 0, 0, 42 }),
		ball("#ea2f3e", { 4, 4, 5 }, { 7, 3, 39 }),
	})
	glove.visible = false
	local horns = joint(
		head,
		{ 0, 13, 0 },
		nil,
		{ cone("#ff3b46", 3.6, 11, { 11, 4, 3 }, { 8, 0, -24 }), cone("#ff3b46", 3.6, 11, { -11, 4, 3 }, { 8, 0, 24 }) }
	)
	horns.visible = false

	local stars = Scene.group(root)
	for _ = 1, 4 do
		local star = Scene.group(stars)
		Scene.attach(star, Shapes.star("#ffe04a", 5.4), folder, { material = Enum.Material.Neon, shadow = false })
	end
	stars.visible = false

	return {
		id = id,
		root = root,
		pose = pose,
		body = body,
		head = head,
		legs = legs,
		arms = arms,
		ears = ears,
		tail = tail,
		cape = cape,
		urchin = urchin,
		build = s.build or { 1, 1, 1 },
		limb = SQUASH.limb,
		worn = worn,
		spin = 0,
		setMood = setMood,
		glove = glove,
		horns = horns,
		stars = stars,
		earSpread = (s.ears and s.ears.spread) or 0,
		wings = s.wing ~= nil,
		setLens = setLens,
		yaw = 0,
		stride = 0,
		speed = 0,
		lag = 0,
		t = math.random() * 9,
		last = nil,
		sly = 0,
		mad = 0,
		flairLeft = 0,
		flair = nil,
		floor = 0,
		folder = folder,
	}
end

-- look: 着せ替え { skin, accessory }（Cosmetics.luau）
local function createCharacter(id: string, look, parent: Instance)
	local skin = Cosmetics.skinOf(id, look)
	local base = LOOKS[id]
	local extra = Cosmetics.accessoryParts(id, look)
	local folder = Instance.new("Folder")
	folder.Name = id
	local ch = Shapes.tinted(skin.colors, function()
		return build(
			id,
			List.merge(base, { mark = skin.mark or base.mark, face = List.merge(base.face, skin.face or {}) }),
			extra,
			folder
		)
	end, base.soft or SOFT)
	ch.setMood("normal")
	folder.Parent = parent
	return ch
end

return { createCharacter = createCharacter, LOOKS = LOOKS }
