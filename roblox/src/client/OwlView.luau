-- ホー先生の姿と、地面に映る視界。位置と向きはサーバーの値に、なめらかに追いつかせる。
-- だれが見られているかの判定はサーバー。ここでは同じ計算で、扇形が障害物で切れる様子を描く。
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Geometry = require(Shared.Geometry)
local Stage = require(Shared.Stage)

local RAYS = 28
local GROUND = 0.12
local THICK = 0.05

local OwlView = {}
OwlView.__index = OwlView

local function piece(class, parent, name, size, color, props)
	local p = Instance.new(class)
	p.Name = name
	p.Size = size
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch = true, false, false, false
	for key, value in props or {} do
		p[key] = value
	end
	p.Parent = parent
	return p
end

local function buildOwl(parent)
	local model = Instance.new("Model")
	model.Name = "HoSensei"
	local brown, cream = Color3.fromRGB(124, 92, 66), Color3.fromRGB(236, 220, 190)
	local ball = { Shape = Enum.PartType.Ball }
	-- 正面は -Z。原点は足元
	local function add(name, size, at, color, props)
		local p = piece("Part", model, name, size, color, props)
		p.CFrame = CFrame.new(at)
		return p
	end
	local core = add("Core", Vector3.one * 0.2, Vector3.zero, brown, { Transparency = 1 })
	model.PrimaryPart = core
	add("Body", Vector3.one * 4, Vector3.new(0, 2.2, 0), brown, ball)
	add("Belly", Vector3.one * 3, Vector3.new(0, 2, -0.75), cream, ball)
	add("Head", Vector3.one * 3.2, Vector3.new(0, 5, 0), brown, ball)
	for _, side in { -1, 1 } do
		add("Eye", Vector3.one * 1.3, Vector3.new(side * 0.7, 5.2, -1.1), Color3.fromRGB(255, 226, 120), ball)
		add("Pupil", Vector3.one * 0.6, Vector3.new(side * 0.7, 5.2, -1.6), Color3.fromRGB(30, 26, 24), ball)
		add("Tuft", Vector3.new(0.5, 1.4, 0.5), Vector3.new(side * 1, 6.7, 0), brown)
	end
	add("Beak", Vector3.new(0.4, 0.6, 0.6), Vector3.new(0, 4.6, -1.7), Color3.fromRGB(240, 160, 60))
	model.Parent = parent
	return model
end

function OwlView.new()
	local folder = Instance.new("Folder")
	folder.Name = "OwlView"
	folder.Parent = workspace
	local wedges = {}
	for i = 1, RAYS * 2 do
		wedges[i] = piece("WedgePart", folder, "Sight", Vector3.one, Color3.fromRGB(255, 214, 64), {
			Transparency = 0.55,
			CastShadow = false,
			Material = Enum.Material.Neon,
		})
	end
	return setmetatable({ owl = buildOwl(folder), wedges = wedges }, OwlView)
end

-- 三角形を、直角三角形の板2枚で作る
local function triangle(w1, w2, a, b, c)
	local ab, ac, bc = b - a, c - a, c - b
	local abd, acd, bcd = ab:Dot(ab), ac:Dot(ac), bc:Dot(bc)
	if abd > acd and abd > bcd then
		c, a = a, c
	elseif acd > bcd and acd > abd then
		a, b = b, a
	end
	ab, ac, bc = b - a, c - a, c - b
	local right = ac:Cross(ab).Unit
	local up = bc:Cross(right).Unit
	local back = bc.Unit
	local height = math.abs(ab:Dot(up))
	w1.Size = Vector3.new(THICK, height, math.abs(ab:Dot(back)))
	w1.CFrame = CFrame.fromMatrix((a + b) / 2, right, up, back)
	w2.Size = Vector3.new(THICK, height, math.abs(ac:Dot(back)))
	w2.CFrame = CFrame.fromMatrix((a + c) / 2, -right, up, -back)
end

function OwlView:update(state, dt)
	local x, z, view = state:GetAttribute("OwlX"), state:GetAttribute("OwlZ"), state:GetAttribute("OwlView")
	if x == nil or z == nil or view == nil then
		return
	end
	self.x, self.z, self.view = self.x or x, self.z or z, self.view or view
	local k = 1 - math.exp(-12 * dt)
	self.x += (x - self.x) * k
	self.z += (z - self.z) * k
	self.view += Geometry.angleDiff(view, self.view) * k

	local at = Vector3.new(self.x, 0, self.z)
	local dir = Vector3.new(math.cos(self.view), 0, math.sin(self.view))
	self.owl:PivotTo(CFrame.lookAt(at, at + dir))

	local O = Config.Owl
	local center = Vector3.new(self.x, GROUND, self.z)
	local previous
	for i = 0, RAYS do
		local angle = self.view - O.viewHalfAngle + 2 * O.viewHalfAngle * i / RAYS
		local reach = math.max(0.5, Geometry.sightDistance(Stage, self, angle, O.viewRange))
		local point = center + Vector3.new(math.cos(angle), 0, math.sin(angle)) * reach
		if previous then
			triangle(self.wedges[i * 2 - 1], self.wedges[i * 2], center, previous, point)
		end
		previous = point
	end
end

return OwlView
