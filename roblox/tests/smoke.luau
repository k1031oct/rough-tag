-- できあがった place ファイルを読み、サーバーと端末のスクリプトを Lune の Roblox 互換の部品の上で動かす試験。
--   rojo build -o build/RoughTag.rbxlx && lune run tests/smoke
-- 名前や型の間違い、席の入れ替わりの抜けを見つけるためのもの。物理・通信・操作・見た目は代用品なので、
-- Studio での確認の代わりにはならない。
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local process = require("@lune/process")
local roblox = require("@lune/roblox")
local serde = require("@lune/serde")

local Vector3, CFrame = roblox.Vector3, roblox.CFrame
local place = roblox.deserializePlace(fs.readFile("build/RoughTag.rbxlx"))
local workspace = place:GetService("Workspace")
local storage = place:GetService("ReplicatedStorage")

local function signal()
	local list = {}
	return {
		Connect = function(_, fn)
			table.insert(list, fn)
		end,
		fire = function(...)
			for _, fn in list do
				fn(...)
			end
		end,
	}
end

-- Lune にない機能の代用
local moves, owners, speeds, wires = {}, {}, {}, {}
local human -- 今操作している人
local function wire(name)
	wires[name] = wires[name] or { server = signal(), client = signal() }
	return wires[name]
end
local function slotOf(inst)
	return inst:GetAttribute("Slot") or inst.Parent:GetAttribute("Slot")
end
roblox.implementMethod("Humanoid", "Move", function(self, dir)
	moves[slotOf(self)] = dir
end)
roblox.implementMethod("Humanoid", "SetStateEnabled", function() end)
roblox.implementMethod("BasePart", "SetNetworkOwner", function(self, player)
	assert(self:IsDescendantOf(workspace), "workspace に入れる前に持ち主を決めている")
	owners[slotOf(self)] = player or "server"
	self.AssemblyLinearVelocity = Vector3.zero -- Lune は、書く前の速度を読めない
end)
roblox.implementMethod("PVInstance", "PivotTo", function(self, cframe)
	local back = self.PrimaryPart.CFrame:Inverse()
	for _, p in self:GetDescendants() do
		if p:IsA("BasePart") then
			p.CFrame = cframe * (back * p.CFrame)
		end
	end
end)
roblox.implementMethod("Instance", "WaitForChild", function(self, name)
	return assert(self:FindFirstChild(name), name .. " がない")
end)
roblox.implementMethod("RemoteEvent", "FireAllClients", function(self, ...)
	wire(self.Name).client.fire(...)
end)
roblox.implementMethod("RemoteEvent", "FireServer", function(self, ...)
	wire(self.Name).server.fire(human, ...)
end)
roblox.implementProperty("RemoteEvent", "OnServerEvent", function(self)
	return wire(self.Name).server
end, function() end)
roblox.implementProperty("RemoteEvent", "OnClientEvent", function(self)
	return wire(self.Name).client
end, function() end)

local heartbeat, render, added, removing = signal(), signal(), signal(), signal()
local people, actions = {}, {}
local pressedAny = signal()
local clock = 0
local gui = roblox.Instance.new("Folder")

local services = {
	RunService = { Heartbeat = heartbeat, RenderStepped = render },
	PhysicsService = { RegisterCollisionGroup = function() end, CollisionGroupSetCollidable = function() end },
	Players = {
		PlayerAdded = added,
		PlayerRemoving = removing,
		GetPlayers = function()
			return {}
		end,
		GetPlayerByUserId = function(_, id)
			return people[id]
		end,
	},
	ContextActionService = {
		BindAction = function(_, name, fn)
			actions[name] = fn
		end,
		SetTitle = function() end,
		SetPosition = function() end,
	},
	UserInputService = {
		InputBegan = pressedAny,
		InputChanged = signal(),
		GetKeysPressed = function()
			return {}
		end,
	},
	StarterGui = { SetCore = function() end },
}

local globals = {
	workspace = workspace,
	game = {
		GetService = function(_, name)
			return services[name] or place:GetService(name)
		end,
	},
	os = {
		clock = function()
			return clock
		end,
	},
	task = {
		spawn = function(fn)
			fn()
		end,
		wait = function() end,
	},
	Random = {
		new = function()
			local s = 4242
			return {
				NextNumber = function()
					s = (s * 16807) % 2147483647
					return s / 2147483647
				end,
			}
		end,
	},
}
for _, name in { "Instance", "Vector3", "Vector2", "CFrame", "Color3", "UDim", "UDim2", "Enum" } do
	globals[name] = roblox[name]
end

local loaded = {}
local function run(script)
	local env = table.clone(globals) :: any
	env.script = script
	env.require = function(target)
		local module = if type(target) == "string" then script.Parent:FindFirstChild(target:sub(3)) else target
		local key = module:GetFullName()
		loaded[key] = loaded[key] or run(module)
		return loaded[key]
	end
	return luau.load(script.Source, { debugName = script:GetFullName(), environment = env })()
end

local function newPlayer(id)
	return {
		UserId = id,
		DisplayName = "人" .. id,
		WaitForChild = function()
			return gui
		end,
	}
end
local function join(id)
	people[id] = newPlayer(id)
	added.fire(people[id])
	return people[id]
end
local function leave(id)
	-- 本物と同じく、抜けた人の体は先に消えることがある
	local player = people[id]
	people[id] = nil
	if player.Character then
		player.Character.Parent = nil
	end
	removing.fire(player)
end

run(place:GetService("ServerScriptService").Server.Main)
local bodies = workspace.Bodies
local state = storage.MatchState

local Stage = loaded["ReplicatedStorage.Shared.Stage"]
local Geometry = loaded["ReplicatedStorage.Shared.Geometry"]
local steer = {} -- 席 → 人が押している向き
local tags, rounds = 0, 0
wire("Feed").client:Connect(function(kind)
	tags += if kind == "tag" then 1 else 0
	rounds += if kind == "roundEnd" then 1 else 0
end)

-- 物理の代用：向きと WalkSpeed のとおりに芯を動かす
local function physics(dt)
	for _, model in bodies:GetChildren() do
		local id, root = model:GetAttribute("Slot"), model.PrimaryPart
		local speed = model:FindFirstChildOfClass("Humanoid").WalkSpeed
		local dir = if owners[id] ~= "server" then steer[id] else moves[id]
		local v = (dir or Vector3.zero) * speed
		local at = root.CFrame.Position
		local next = { x = at.X + v.X * dt, z = at.Z + v.Z * dt }
		if v.Magnitude > 0 and Geometry.isFree(Stage, next, 1.2) then
			model:PivotTo(CFrame.new(next.x, at.Y, next.z))
			root.AssemblyLinearVelocity = v
		else
			root.AssemblyLinearVelocity = Vector3.zero
		end
		speeds[id] = speed
	end
end

local function check()
	local children = bodies:GetChildren()
	assert(#children == 6, "体の数 " .. #children)
	local oni = 0
	for _, model in children do
		oni += if model:GetAttribute("Role") == "oni" then 1 else 0
	end
	assert(oni == 1, "鬼の数 " .. oni)
end

local client = false
local function play(seconds)
	for _ = 1, seconds * 20 do
		clock += 0.05
		physics(0.05)
		heartbeat.fire(0.05)
		check()
		if client then
			render.fire(0.05)
		end
	end
end
local function humans()
	local n = 0
	for _, model in bodies:GetChildren() do
		n += if model:GetAttribute("Human") then 1 else 0
	end
	return n
end

play(1)
assert(humans() == 0, "人の数")
print("ok   サーバー：AI 6体で始まる")

human = join(1)
services.Players.LocalPlayer = human
play(1)
assert(humans() == 1 and human.Character and human.Character.Parent == bodies, "席に着いていない")
local mySlot = human.Character:GetAttribute("Slot")
assert(owners[mySlot] == human, "体の持ち主が本人でない")
run(place:GetService("StarterPlayer").StarterPlayerScripts.Client.Main)
client = true
print("ok   途中参加：AI の席に入り、体の持ち主になる")

play(4)
steer[mySlot] = Vector3.new(0, 0, 1)
local pressed = { Begin = roblox.Enum.UserInputState.Begin, End = roblox.Enum.UserInputState.End }
actions.Run("Run", pressed.Begin)
play(0.5)
assert(human.Character:GetAttribute("Role") == "oni" or speeds[mySlot] == 24, "走れない " .. speeds[mySlot])
actions.Run("Run", pressed.End)
play(0.5)
assert(speeds[mySlot] <= 16 * 1.04 + 0.01, "歩きに戻らない")
print("ok   入力：走るボタンで速さが変わり、離すと戻る")

play(2) -- 直前の確認が済むのを待つ
local before = human.Character.PrimaryPart.CFrame.Position
human.Character:PivotTo(CFrame.new(-before.X + 5, 1.6, -35)) -- 瞬間移動の改造のつもり
steer[mySlot] = nil
play(1.2)
local after = human.Character.PrimaryPart.CFrame.Position
assert((after - before).Magnitude < 30, "瞬間移動が通った")
print("ok   移動の確認：瞬間移動は、サーバーが元の場所へ戻す")

play(110)
assert(rounds >= 1 and tags >= 1, `ラウンド {rounds}、捕獲 {tags}`)
print(`ok   循環：{state:GetAttribute("Round")}ラウンド目に入り、捕獲は{tags}回`)

-- 何も押さずにいる。鬼になって10秒たつと、AI が代わる
local function autopilot()
	return human.Character:GetAttribute("Autopilot") == true
end
local waited = 0
while not autopilot() do
	play(0.5)
	waited += 0.5
	assert(waited < 600, "代行が始まらない")
end
assert(human.Character:GetAttribute("Role") == "oni", "鬼でないのに代行")
assert(owners[mySlot] == "server", "代行中の持ち主")
local idleSpot = human.Character.PrimaryPart.CFrame.Position
play(2)
assert(autopilot(), "代行がすぐ終わった")
assert((human.Character.PrimaryPart.CFrame.Position - idleSpot).Magnitude > 5, "AI が動かしていない")
pressedAny.fire()
play(0.1)
assert(not autopilot() and owners[mySlot] == human, "操作しても戻らない")
local kept = human.Character
play(1)
assert(human.Character == kept, "体が作り直された")
print("ok   代行：動かない鬼を AI が代わり、何か押すと本人に戻る")

local spot = human.Character.PrimaryPart.CFrame.Position
leave(1)
heartbeat.fire(0.001)
assert(humans() == 0, "人の数")
for _, model in bodies:GetChildren() do
	if model:GetAttribute("Slot") == mySlot then
		assert((model.PrimaryPart.CFrame.Position - spot).Magnitude < 1, "別の場所から引き継いだ")
		assert(owners[mySlot] == "server", "AI の体の持ち主がサーバーでない")
	end
end
print("ok   途中離脱：同じ場所で AI が引き継ぐ")

for id = 2, 8 do
	join(id)
end
play(1)
assert(humans() == 6 and people[8].Character == nil, "満員の扱い")
leave(3)
play(1)
assert(humans() == 6 and people[8].Character, "待っていた人が入れない")
print("ok   満員：7人目からは待ち、空くと入る")

if process.args[1] == "dump" then
	-- 見た目を外で描くための書き出し
	local parts = {}
	for _, p in workspace:GetDescendants() do
		if p:IsA("BasePart") and p.Transparency < 1 then
			local mesh = p:FindFirstChildOfClass("SpecialMesh")
			local ball = mesh or (p.ClassName == "Part" and p.Shape == roblox.Enum.PartType.Ball)
			table.insert(parts, {
				kind = if ball then "ball" elseif p.ClassName == "WedgePart" then "wedge" else "box",
				size = { p.Size.X, p.Size.Y, p.Size.Z },
				cframe = { p.CFrame:GetComponents() },
				color = { p.Color.R, p.Color.G, p.Color.B },
				alpha = 1 - p.Transparency,
			})
		end
	end
	fs.writeFile(process.args[2], serde.encode("json", parts))
end
print("\nすべて成功")
