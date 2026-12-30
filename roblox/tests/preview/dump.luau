-- 部品の形・色・位置と、部品に貼った絵を JSON にする。render.mjs で画像にして、見た目を確かめるためのもの。
local serde = require("@lune/serde")
local roblox = require("@lune/roblox")

local function hex(c)
	return string.format("#%02x%02x%02x", math.round(c.R * 255), math.round(c.G * 255), math.round(c.B * 255))
end
local function sheet(gui)
	local out = {}
	local function walk(o, ox, oy)
		for _, f in o:GetChildren() do
			if f:IsA("GuiObject") and f.Visible then
				if f:IsA("Frame") and f.BackgroundTransparency < 1 then
					local p, s = f.Position, f.Size
					table.insert(
						out,
						{
							x = p.X.Offset,
							y = p.Y.Offset,
							w = s.X.Offset,
							h = s.Y.Offset,
							r = f.Rotation,
							c = hex(f.BackgroundColor3),
							a = 1 - f.BackgroundTransparency,
							round = f:FindFirstChildOfClass("UICorner") ~= nil,
							z = f.ZIndex,
						}
					)
				elseif f:IsA("TextLabel") then
					table.insert(out, { text = f.Text, c = hex(f.TextColor3), z = f.ZIndex })
				end
				walk(f, ox, oy)
			end
		end
	end
	walk(gui, 0, 0)
	table.sort(out, function(a, b)
		return a.z < b.z
	end)
	return { w = gui.CanvasSize.X, h = gui.CanvasSize.Y, items = out }
end

return function(root)
	local out = {}
	for _, p in root:GetDescendants() do
		if p:IsA("BasePart") and p.CFrame.Position.Y > -400 then
			local gui = p:FindFirstChildOfClass("SurfaceGui")
			if p.Transparency < 1 or gui then
				local kind = p.ClassName
				if p:FindFirstChildOfClass("SpecialMesh") then
					kind = "Ball"
				elseif p.ClassName == "Part" then
					local ok, shape = pcall(function()
						return p.Shape.Name
					end)
					kind = if ok then shape else "Block"
				end
				table.insert(
					out,
					{
						k = kind,
						s = { p.Size.X, p.Size.Y, p.Size.Z },
						m = { p.CFrame:GetComponents() },
						c = hex(p.Color),
						a = 1 - p.Transparency,
						mat = p.Material.Name,
						sh = p.CastShadow,
						gui = if gui then sheet(gui) else nil,
					}
				)
			end
		end
	end
	return serde.encode("json", out)
end
