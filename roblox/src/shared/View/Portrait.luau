-- キャラの顔写真（元の renderer.js の portrait）。ViewportFrame に体を写し、
-- 顔の絵は（ViewportFrame には貼り絵が出ないので）写る位置を計算して上に重ねる。
local Animate = require("./Animate")
local Characters = require("./Characters")
local Persona = require("./Persona")
local Scene = require("./Scene")
local Shapes = require("./Shapes")

local U = Scene.U
local SIZE = 220
local FOV = 20
local cache = {}

local function shoot(id: string, look): ViewportFrame
	local store = Instance.new("Folder")
	local ch = Characters.createCharacter(id, look, store)
	ch.sly, ch.mad, ch.flairLeft = 0, 0, 0
	for _ = 1, 20 do
		Animate.animate(
			ch,
			{ x = 0, y = 0, z = 0, face = { x = 0.2, y = 1 }, moving = false, dashing = false, mood = "normal" },
			0.05
		)
	end
	if ch.worn then
		ch.worn.visible = true
	end
	Scene.pose(ch.root)
	Scene.settle()

	local view = Instance.new("ViewportFrame")
	view.Name = "Face"
	view.Position = UDim2.fromOffset(0, 0)
	view.Size = UDim2.fromOffset(SIZE, SIZE)
	view.BackgroundTransparency = 1
	view.BorderSizePixel = 0
	view.Ambient = Shapes.hex("#c4bcc8")
	view.LightColor = Shapes.hex("#fff0d8")
	view.LightDirection = Vector3.new(0.45, -1, -0.6)
	local camera = Instance.new("Camera")
	camera.FieldOfView = FOV
	camera.CFrame = CFrame.lookAt(Vector3.new(0, 66, 288) * U, Vector3.new(0, 41, 0) * U)
	camera.Parent = view
	view.CurrentCamera = camera

	local tan = math.tan(math.rad(FOV / 2))
	local function project(p: Vector3): Vector2
		local q = camera.CFrame:PointToObjectSpace(p)
		local d = -q.Z * tan
		return Vector2.new((0.5 + q.X / (2 * d)) * SIZE, (0.5 - q.Y / (2 * d)) * SIZE)
	end
	for _, part in store:GetDescendants() do
		if not part:IsA("BasePart") then
			continue
		end
		local gui = part:FindFirstChildOfClass("SurfaceGui")
		if part.CFrame.Position.Y < -1000 or (part.Transparency >= 1 and not gui) then
			continue
		end
		if not gui then
			part.Parent = view
			continue
		end
		local cf = part.CFrame
		if cf.LookVector:Dot(camera.CFrame.Position - cf.Position) <= 0 then
			continue
		end
		local mid = project(cf.Position)
		local right = project(cf.Position - cf.RightVector * part.Size.X / 2) - mid
		local down = project(cf.Position - cf.UpVector * part.Size.Y / 2) - mid
		local canvas = gui.CanvasSize
		local sheet = Instance.new("Frame")
		sheet.BackgroundTransparency = 1
		sheet.AnchorPoint = Vector2.new(0.5, 0.5)
		sheet.Position = UDim2.fromOffset(mid.X, mid.Y)
		sheet.Size = UDim2.fromOffset(canvas.X, canvas.Y)
		sheet.Rotation = math.deg(math.atan2(right.Y, right.X))
		local scale = Instance.new("UIScale")
		scale.Scale = (right.Magnitude * 2 / canvas.X + down.Magnitude * 2 / canvas.Y) / 2
		scale.Parent = sheet
		for _, f in gui:GetChildren() do
			if f:IsA("GuiObject") and f.Visible then
				f.Parent = sheet
			end
		end
		sheet.Parent = view
	end
	store:Destroy()
	return view
end

local Portrait = {}
-- 1辺 size の顔写真を置く。look: { skin, accessory }
function Portrait.place(parent: Instance, id: string, look, x: number, y: number, size: number, z: number?): Frame
	look = look or { skin = "normal", accessory = "none" }
	local key = `{id}/{look.skin}/{look.accessory}`
	cache[key] = cache[key] or shoot(id, look)
	local holder = Instance.new("Frame")
	holder.Name = "Portrait"
	holder.BackgroundTransparency = 1
	holder.Position = UDim2.fromOffset(x, y)
	holder.Size = UDim2.fromOffset(size, size)
	holder.ZIndex = z or 3
	local inner = Instance.new("Frame")
	inner.BackgroundTransparency = 1
	inner.Position = UDim2.fromOffset(0, 0)
	inner.Size = UDim2.fromOffset(SIZE, SIZE)
	inner.Parent = holder
	local scale = Instance.new("UIScale")
	scale.Scale = size / SIZE
	scale.Parent = inner
	local view = cache[key]:Clone()
	view.CurrentCamera = view:FindFirstChildOfClass("Camera")
	view.Parent = inner
	holder.Parent = parent
	return holder
end
function Portrait.color(id: string): string
	return Persona.PERSONA[id].color
end
return Portrait
