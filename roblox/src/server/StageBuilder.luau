-- Stage の表から、校庭の形を組み立てる。当たり判定は表の箱そのもの、飾りは当たらない。
local StageBuilder = {}

local WALL_HEIGHT = 50 -- 外へ出られない見えない壁

local function part(parent, name, size, position, color, material, props)
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.Size = size
	p.CFrame = CFrame.new(position)
	p.Color = color
	p.Material = material
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	for key, value in props or {} do
		p[key] = value
	end
	p.Parent = parent
	return p
end

local DECOR = { CanCollide = false, CanQuery = false, CanTouch = false }
local HIDDEN = { Transparency = 1, CastShadow = false }

-- 箱1つで済む物
local PLAIN = {
	shed = { Color3.fromRGB(196, 168, 130), Enum.Material.WoodPlanks },
	hedge = { Color3.fromRGB(74, 128, 62), Enum.Material.Grass },
	podium = { Color3.fromRGB(206, 206, 198), Enum.Material.Concrete },
	tires = { Color3.fromRGB(52, 54, 60), Enum.Material.Rubber },
	flowers = { Color3.fromRGB(220, 120, 140), Enum.Material.Grass },
}

local function bars(parent, s, spacing, color)
	local across, along, up = math.round(s.w / spacing), math.round(s.d / spacing), math.round(s.h / spacing)
	for i = 0, across do
		for k = 0, along do
			local at = Vector3.new(s.x - s.w / 2 + i * s.w / across, s.h / 2, s.z - s.d / 2 + k * s.d / along)
			part(parent, "Bar", Vector3.new(0.4, s.h, 0.4), at, color, Enum.Material.Metal, DECOR)
		end
	end
	for j = 1, up do
		local y = j * s.h / up - 0.2
		for i = 0, across do
			local at = Vector3.new(s.x - s.w / 2 + i * s.w / across, y, s.z)
			part(parent, "Bar", Vector3.new(0.4, 0.4, s.d), at, color, Enum.Material.Metal, DECOR)
		end
		for k = 0, along do
			local at = Vector3.new(s.x, y, s.z - s.d / 2 + k * s.d / along)
			part(parent, "Bar", Vector3.new(s.w, 0.4, 0.4), at, color, Enum.Material.Metal, DECOR)
		end
	end
end

local DRESSED = {
	shed = function(parent, s)
		local roof = Vector3.new(s.w + 1.5, 1, s.d + 1.5)
		part(parent, "Roof", roof, Vector3.new(s.x, s.h + 0.5, s.z), Color3.fromRGB(150, 76, 62), Enum.Material.Slate, DECOR)
	end,
	tree = function(parent, s)
		local trunk = Vector3.new(s.w, s.h, s.d)
		part(parent, "Trunk", trunk, Vector3.new(s.x, s.h / 2, s.z), Color3.fromRGB(116, 84, 56), Enum.Material.Wood, DECOR)
		local leaf = Color3.fromRGB(96, 160, 78)
		local ball = { Shape = Enum.PartType.Ball, CanCollide = false, CanQuery = false, CanTouch = false }
		part(parent, "Leaves", Vector3.one * 11, Vector3.new(s.x, s.h + 3, s.z), leaf, Enum.Material.Grass, ball)
	end,
	gym = function(parent, s)
		bars(parent, s, 4, Color3.fromRGB(70, 130, 200))
	end,
	slide = function(parent, s)
		local yellow, steel = Color3.fromRGB(240, 196, 70), Color3.fromRGB(200, 206, 212)
		local x0 = s.x - s.w / 2
		part(parent, "Deck", Vector3.new(3, 0.5, s.d), Vector3.new(x0 + 1.5, 7, s.z), yellow, Enum.Material.Metal, DECOR)
		for _, dx in { 0.3, 2.7 } do
			for _, dz in { -1, 1 } do
				local at = Vector3.new(x0 + dx, s.h / 2, s.z + dz * (s.d / 2 - 0.2))
				part(parent, "Post", Vector3.new(0.4, s.h, 0.4), at, yellow, Enum.Material.Metal, DECOR)
			end
		end
		-- 台の端（高さ7）から、地面まで下る板
		local run = s.w - 3
		local chute = part(
			parent,
			"Chute",
			Vector3.new(math.sqrt(run * run + 49), 0.4, s.d - 0.6),
			Vector3.new(x0 + 3 + run / 2, 3.5, s.z),
			steel,
			Enum.Material.Metal,
			DECOR
		)
		chute.CFrame = CFrame.new(chute.CFrame.Position) * CFrame.Angles(0, 0, -math.atan2(7, run))
	end,
}

function StageBuilder.build(stage, parent)
	local folder = Instance.new("Folder")
	folder.Name = "Schoolyard"

	local w, d = stage.halfWidth * 2, stage.halfDepth * 2
	local dirt, lawn = Color3.fromRGB(214, 190, 148), Color3.fromRGB(120, 170, 96)
	part(folder, "Lawn", Vector3.new(w + 120, 2, d + 120), Vector3.new(0, -1.1, 0), lawn, Enum.Material.Grass)
	part(folder, "Ground", Vector3.new(w, 2, d), Vector3.new(0, -1, 0), dirt, Enum.Material.Sand)

	-- 外周：見えない壁と、低い柵。北は校舎
	for _, side in { -1, 1 } do
		local x, z = side * (stage.halfWidth + 1), side * (stage.halfDepth + 1)
		part(
			folder,
			"Edge",
			Vector3.new(2, WALL_HEIGHT, d + 4),
			Vector3.new(x, WALL_HEIGHT / 2, 0),
			dirt,
			Enum.Material.Plastic,
			HIDDEN
		)
		part(
			folder,
			"Edge",
			Vector3.new(w + 4, WALL_HEIGHT, 2),
			Vector3.new(0, WALL_HEIGHT / 2, z),
			dirt,
			Enum.Material.Plastic,
			HIDDEN
		)
		local fence = Color3.fromRGB(236, 232, 220)
		part(folder, "Fence", Vector3.new(0.6, 4, d), Vector3.new(x, 2, 0), fence, Enum.Material.WoodPlanks, DECOR)
	end
	part(
		folder,
		"Fence",
		Vector3.new(w, 4, 0.6),
		Vector3.new(0, 2, stage.halfDepth + 1),
		Color3.fromRGB(236, 232, 220),
		Enum.Material.WoodPlanks,
		DECOR
	)

	local face = -stage.halfDepth - 0.2 -- 校舎の、校庭側の面
	part(
		folder,
		"School",
		Vector3.new(w, 26, 12),
		Vector3.new(0, 13, face - 6),
		Color3.fromRGB(238, 226, 200),
		Enum.Material.Concrete
	)
	for floor = 0, 1 do
		for i = 0, 11 do
			local at = Vector3.new(-stage.halfWidth + 5 + i * 10, 8 + floor * 10, face)
			part(folder, "Window", Vector3.new(6, 5, 0.3), at, Color3.fromRGB(150, 200, 224), Enum.Material.Glass, DECOR)
		end
	end

	for _, s in stage.solids do
		local model = Instance.new("Model")
		model.Name = s.look
		local size, at = Vector3.new(s.w, s.h, s.d), Vector3.new(s.x, s.h / 2, s.z)
		local plain = PLAIN[s.look]
		if plain then
			part(model, "Collider", size, at, plain[1], plain[2])
		else
			part(model, "Collider", size, at, dirt, Enum.Material.Plastic, HIDDEN)
		end
		if DRESSED[s.look] then
			DRESSED[s.look](model, s)
		end
		model.Parent = folder
	end

	folder.Parent = parent
	return folder
end

return StageBuilder
