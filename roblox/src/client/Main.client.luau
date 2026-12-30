-- 端末側。入力（走る）を送り、サーバーが決めた状態を表示するだけ。判定はしない。
-- 歩く・ジャンプ・カメラの回転は Roblox の標準の操作をそのまま使う。
local ContextActionService = game:GetService("ContextActionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local UserInputService = game:GetService("UserInputService")

local Badges = require(script.Parent.Badges)
local Hud = require(script.Parent.Hud)
local OwlView = require(script.Parent.OwlView)

local player = Players.LocalPlayer
local state = ReplicatedStorage:WaitForChild("MatchState")
local feed = state:WaitForChild("Feed")
local wantsRun = state:WaitForChild("WantsRun")
local awake = state:WaitForChild("Awake")
local bodies = workspace:WaitForChild("Bodies")

ContextActionService:BindAction("Run", function(_, inputState)
	wantsRun:FireServer(inputState == Enum.UserInputState.Begin)
	return Enum.ContextActionResult.Pass
end, true, Enum.KeyCode.LeftShift, Enum.KeyCode.RightShift, Enum.KeyCode.ButtonL2)
ContextActionService:SetTitle("Run", "走る")
ContextActionService:SetPosition("Run", UDim2.new(1, -170, 1, -80))

-- AI が代わりに動かしているあいだに何か操作したら、サーバーへ知らせて体を返してもらう
local lastAwake = 0
local function wakeUp()
	local mine = player.Character
	if mine and mine:GetAttribute("Autopilot") and os.clock() - lastAwake > 0.3 then
		lastAwake = os.clock()
		awake:FireServer()
	end
end
UserInputService.InputBegan:Connect(wakeUp)
UserInputService.InputChanged:Connect(function(input)
	local kind = input.UserInputType
	local stick = input.KeyCode == Enum.KeyCode.Thumbstick1 or input.KeyCode == Enum.KeyCode.Thumbstick2
	if kind == Enum.UserInputType.Touch or (stick and input.Position.Magnitude > 0.3) then
		wakeUp()
	end
end)

-- 体の作り直しはサーバーが受け持つので、標準の「リセット」は使わせない
task.spawn(function()
	for _ = 1, 20 do
		if pcall(StarterGui.SetCore, StarterGui, "ResetButtonCallback", false) then
			return
		end
		task.wait(0.5)
	end
end)

local hud = Hud.new(player:WaitForChild("PlayerGui"))
local badges = Badges.new(bodies)
local owlView = OwlView.new()

feed.OnClientEvent:Connect(function(kind, first, second)
	hud:announce(kind, first, second)
end)

-- 自分の体を映す。席が空くのを待っているあいだは、鬼を映す
local function aimCamera()
	local target = player.Character
	if target == nil or target.Parent == nil then
		target = nil
		for _, model in bodies:GetChildren() do
			if model:GetAttribute("Role") == "oni" then
				target = model
			end
		end
	end
	local humanoid = target and target:FindFirstChildOfClass("Humanoid")
	local camera = workspace.CurrentCamera
	if humanoid and camera and camera.CameraSubject ~= humanoid then
		camera.CameraSubject = humanoid
		camera.CameraType = Enum.CameraType.Custom
	end
end

RunService.RenderStepped:Connect(function(dt)
	aimCamera()
	if #UserInputService:GetKeysPressed() > 0 then
		wakeUp() -- 代わる前から押し続けているキー
	end
	badges:update(player.Character)
	owlView:update(state, dt)
	hud:update(state, player.Character, bodies)
end)
