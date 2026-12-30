-- キャラの頭の上の表示：名前、鬼の印、ホー先生に見られている印。
local Badges = {}
Badges.__index = Badges

local ONI = Color3.fromRGB(226, 52, 40)
local SEEN = Color3.fromRGB(255, 214, 64)

local function label(parent, y, height, text, color)
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Position = UDim2.fromScale(0, y)
	t.Size = UDim2.fromScale(1, height)
	t.Font = Enum.Font.GothamBold
	t.TextScaled = true
	t.TextColor3 = color
	t.TextStrokeTransparency = 0.3
	t.Text = text
	t.Parent = parent
	return t
end

function Badges.new(bodies)
	return setmetatable({ bodies = bodies, made = {} }, Badges)
end

local function attach(model, root)
	local board = Instance.new("BillboardGui")
	board.Name = "Badge"
	board.Adornee = root
	board.Size = UDim2.fromScale(7, 3)
	board.StudsOffsetWorldSpace = Vector3.new(0, 4.8, 0)
	board.AlwaysOnTop = true
	board.MaxDistance = 140
	board.Parent = model

	local outline = Instance.new("Highlight")
	outline.FillTransparency = 1
	outline.DepthMode = Enum.HighlightDepthMode.Occluded
	outline.Adornee = model
	outline.Parent = model

	return {
		seen = label(board, 0, 0.32, "見られている", SEEN),
		oni = label(board, 0.32, 0.38, "おに", ONI),
		name = label(board, 0.7, 0.3, model:GetAttribute("DisplayName") or "", Color3.new(1, 1, 1)),
		outline = outline,
	}
end

function Badges:update(mine)
	for model in self.made do
		if model.Parent == nil then
			self.made[model] = nil
		end
	end
	for _, model in self.bodies:GetChildren() do
		local root = model:FindFirstChild("HumanoidRootPart")
		if root and self.made[model] == nil then
			self.made[model] = attach(model, root)
		end
		local badge = self.made[model]
		if badge then
			local oni, seen = model:GetAttribute("Role") == "oni", model:GetAttribute("Seen") == true
			badge.oni.Visible = oni
			badge.seen.Visible = seen
			badge.name.Visible = model ~= mine
			badge.outline.Enabled = oni or seen
			badge.outline.OutlineColor = if oni then ONI else SEEN
		end
	end
end

return Badges
