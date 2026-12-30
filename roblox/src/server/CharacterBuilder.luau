-- 仮の姿：色違いの丸い体と耳。段階3で本家の様式に差し替える。
local Config = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared").Config)

local CharacterBuilder = {}

local function rgb(r, g, b)
	return Color3.fromRGB(r, g, b)
end

-- 席の番号ごとの見た目
CharacterBuilder.looks = {
	{ name = "あか", color = rgb(226, 104, 90), ear = "round" },
	{ name = "あお", color = rgb(92, 150, 220), ear = "long" },
	{ name = "きいろ", color = rgb(242, 200, 84), ear = "pointed" },
	{ name = "みどり", color = rgb(112, 186, 110), ear = "round" },
	{ name = "むらさき", color = rgb(166, 126, 208), ear = "long" },
	{ name = "しろ", color = rgb(240, 236, 228), ear = "pointed" },
}

-- 耳の大きさと、体の中心から見た位置（右耳。左は反転）
local EARS = {
	round = { size = Vector3.new(1.1, 1.1, 0.7), at = Vector3.new(0.95, 1.5, 0) },
	long = { size = Vector3.new(0.7, 2.2, 0.6), at = Vector3.new(0.6, 2.2, 0) },
	pointed = { size = Vector3.new(0.9, 1.3, 0.6), at = Vector3.new(0.85, 1.65, 0) },
}

local function piece(model, root, name, size, offset, color, sphere)
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.CanCollide, p.CanQuery, p.CanTouch, p.Massless = false, false, false, true
	p.CFrame = root.CFrame * CFrame.new(offset)
	if sphere then
		local mesh = Instance.new("SpecialMesh")
		mesh.MeshType = Enum.MeshType.Sphere
		mesh.Parent = p
	end
	local weld = Instance.new("WeldConstraint")
	weld.Part0, weld.Part1 = root, p
	weld.Parent = p
	p.Parent = model
	return p
end

function CharacterBuilder.build(slotId, cframe)
	local look = CharacterBuilder.looks[slotId]
	local r = Config.BODY_RADIUS

	local model = Instance.new("Model")
	model.Name = "Slot" .. slotId

	-- 動きを受け持つ見えない芯。地面から HipHeight だけ浮き、中心の高さが体の半径と同じになる
	local root = Instance.new("Part")
	root.Name = "HumanoidRootPart"
	root.Size = Vector3.new(2.4, 2, 2.4)
	root.Transparency = 1
	root.CFrame = cframe
	root.Parent = model
	model.PrimaryPart = root

	piece(model, root, "Body", Vector3.one * r * 2, Vector3.zero, look.color, true)
	local ear = EARS[look.ear]
	for _, side in { -1, 1 } do
		local at = ear.at * Vector3.new(side, 1, 1)
		piece(model, root, "Ear", ear.size, at, look.color, look.ear ~= "pointed")
		piece(model, root, "Eye", Vector3.new(0.35, 0.5, 0.2), Vector3.new(side * 0.5, 0.35, -1.47), rgb(40, 36, 40), true)
	end

	local humanoid = Instance.new("Humanoid")
	humanoid.RigType = Enum.HumanoidRigType.R15
	humanoid.AutomaticScalingEnabled = false
	humanoid.RequiresNeck = false
	humanoid.BreakJointsOnDeath = false
	humanoid.HipHeight = r - 1
	humanoid.UseJumpPower = false
	humanoid.JumpHeight = Config.Move.jumpHeight
	humanoid.WalkSpeed = Config.Move.walk
	humanoid.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
	humanoid.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff
	humanoid.Parent = model

	return model
end

return CharacterBuilder
