-- サーバーの本体。試合（Match）を進め、結果を体と属性に反映する。
-- 端末から受け取るのは「走りたいか」と「操作を再開した」だけ。捕獲・時間・視界はすべてここで決まる。
local PhysicsService = game:GetService("PhysicsService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Brain = require(Shared.Brain)
local Config = require(Shared.Config)
local Geometry = require(Shared.Geometry)
local Match = require(Shared.Match)
local MoveGuard = require(Shared.MoveGuard)
local Owl = require(Shared.Owl)
local Stage = require(Shared.Stage)
local CharacterBuilder = require(script.Parent.CharacterBuilder)
local StageBuilder = require(script.Parent.StageBuilder)

local GROUP = "Bodies"
PhysicsService:RegisterCollisionGroup(GROUP)
PhysicsService:CollisionGroupSetCollidable(GROUP, GROUP, false) -- 体どうしは押し合わない

StageBuilder.build(Stage, workspace)

local bodiesFolder = Instance.new("Folder")
bodiesFolder.Name = "Bodies"
bodiesFolder.Parent = workspace

-- 端末が見る試合の状態（属性）と、出来事の通知
local state = Instance.new("Folder")
state.Name = "MatchState"
state.Parent = ReplicatedStorage
local feed = Instance.new("RemoteEvent")
feed.Name = "Feed"
feed.Parent = state
local wantsRun = Instance.new("RemoteEvent")
wantsRun.Name = "WantsRun"
wantsRun.Parent = state
local awake = Instance.new("RemoteEvent") -- AI が代わっているあいだに、本人が何か操作した
awake.Name = "Awake"
awake.Parent = state

local random = Random.new()
local match = Match.new(Stage, function()
	return random:NextNumber()
end)
local owl = Owl.new(Stage)
local nav = Geometry.newNav(Stage)

local models = {} -- 席 → 体
local lastSpots = {} -- 席 → 最後にいた場所。人が抜けて体が先に消えても、そこから引き継ぐ
local guards = {} -- 席 → 人の位置の確認
local minds = {} -- 席 → AI の覚え書きと、今の行き先

local function standAt(spot)
	local at = Vector3.new(spot.x, Config.BODY_RADIUS + 0.2, spot.z)
	if at.X * at.X + at.Z * at.Z < 1 then
		return CFrame.new(at)
	end
	return CFrame.lookAt(at, Vector3.new(0, at.Y, 0)) -- 校庭の中央を向く
end

local function nameOf(slot)
	return slot.name or ("AI " .. CharacterBuilder.looks[slot.id].name)
end

local function moveBody(id, cframe)
	local model = models[id]
	model:PivotTo(cframe)
	model.PrimaryPart.AssemblyLinearVelocity = Vector3.zero
	if guards[id] then
		guards[id] = MoveGuard.reset({ x = cframe.X, y = cframe.Y, z = cframe.Z })
	end
end

-- 体を動かす者を決める。人の席は本人の端末、AI の席と、AI が代わっている席はサーバー
local function assignDriver(id)
	local slot, root = match.slots[id], models[id].PrimaryPart
	local player = slot.userId and Players:GetPlayerByUserId(slot.userId)
	if player and player.Character ~= models[id] then
		player.Character = models[id]
	end
	if player and not slot.autopilot then
		root:SetNetworkOwner(player)
		local at = root.CFrame.Position
		guards[id] = MoveGuard.reset({ x = at.X, y = at.Y, z = at.Z })
		minds[id] = nil
	else
		root:SetNetworkOwner(nil)
		guards[id] = nil
		minds[id] = { memory = {}, wait = random:NextNumber() * Config.Brain.think, stuck = 0 }
	end
end

-- 席の体を作り直す。人と AI が入れ替わるときは、同じ場所で引き継ぐ
local function seatBody(id, cframe)
	local slot = match.slots[id]
	if models[id] then
		models[id]:Destroy()
	end

	local model = CharacterBuilder.build(id, cframe)
	for _, p in model:GetDescendants() do
		if p:IsA("BasePart") then
			p.CollisionGroup = GROUP
		end
	end
	model:SetAttribute("Slot", id)
	model:SetAttribute("DisplayName", nameOf(slot))
	model:SetAttribute("Human", slot.userId ~= nil)
	local humanoid = model:FindFirstChildOfClass("Humanoid")
	humanoid:SetStateEnabled(Enum.HumanoidStateType.Dead, false)
	humanoid:SetStateEnabled(Enum.HumanoidStateType.FallingDown, false)
	humanoid:SetStateEnabled(Enum.HumanoidStateType.Ragdoll, false)
	model.Parent = bodiesFolder
	models[id] = model

	assignDriver(id)
end

local handlers = {}

function handlers.seat(event)
	seatBody(event.id, lastSpots[event.id] or standAt(Stage.spawns[event.id]))
end

function handlers.roundStart(event)
	for id, spot in event.spawns do
		if models[id] then
			moveBody(id, standAt(spot))
		else
			seatBody(id, standAt(spot))
		end
		if minds[id] then
			minds[id].memory = {}
		end
	end
	feed:FireAllClients("roundStart", nameOf(match.slots[event.oni]))
end

function handlers.autopilot(event)
	models[event.id]:FindFirstChildOfClass("Humanoid"):Move(Vector3.zero)
	assignDriver(event.id)
end

function handlers.go()
	feed:FireAllClients("go")
end

function handlers.tag(event)
	feed:FireAllClients("tag", nameOf(match.slots[event.by]), nameOf(match.slots[event.id]))
end

function handlers.roundEnd(event)
	feed:FireAllClients("roundEnd", nameOf(match.slots[event.oni]))
end

local function readBodies()
	local bodies = {}
	for id, model in models do
		local root = model.PrimaryPart
		if root == nil or not model:IsDescendantOf(workspace) then
			seatBody(id, lastSpots[id] or standAt(Stage.spawns[id])) -- 体が失われたら作り直す
			root = models[id].PrimaryPart
		end
		local p, v = root.CFrame.Position, root.AssemblyLinearVelocity
		if p.Y > 0 then
			lastSpots[id] = root.CFrame
		end
		bodies[id] = { x = p.X, y = p.Y, z = p.Z, moving = v.X * v.X + v.Z * v.Z > 1 }
	end
	return bodies
end

local function guardHumans(bodies, dt)
	for id, guard in guards do
		if not MoveGuard.step(guard, bodies[id], match:speedOf(match.slots[id]), Stage, dt) then
			moveBody(id, CFrame.new(guard.x, guard.y, guard.z))
			bodies[id].x, bodies[id].y, bodies[id].z = guard.x, guard.y, guard.z
		end
	end
end

local function driveAI(bodies, dt)
	for id, mind in minds do
		local humanoid = models[id]:FindFirstChildOfClass("Humanoid")
		local me = bodies[id]
		mind.wait -= dt
		if mind.wait <= 0 then
			mind.wait += Config.Brain.think
			local goal, run, jump = Brain.think(match, nav, id, bodies, mind.memory)
			mind.goal = goal
			match.slots[id].wantsRun = run
			-- 進めないまま1秒たったら、跳んでみる
			mind.stuck = if goal and not me.moving and match.slots[id].frozen <= 0 then mind.stuck + 1 else 0
			if jump or mind.stuck >= 5 then
				humanoid.Jump = true
				mind.stuck = 0
			end
		end
		local dir = Vector3.zero
		if mind.goal then
			dir = Vector3.new(mind.goal.x - me.x, 0, mind.goal.z - me.z)
			dir = if dir.Magnitude > 0.5 then dir.Unit else Vector3.zero
		end
		humanoid:Move(dir)
	end
end

local function publish(bodies)
	state:SetAttribute("Phase", match.phase)
	state:SetAttribute("Round", match.round)
	state:SetAttribute("SecondsLeft", math.max(0, math.ceil(match.left)))
	state:SetAttribute("OwlX", owl.x)
	state:SetAttribute("OwlZ", owl.z)
	state:SetAttribute("OwlView", owl.view)
	for id, model in models do
		local slot = match.slots[id]
		local humanoid = model:FindFirstChildOfClass("Humanoid")
		humanoid.WalkSpeed = match:speedOf(slot)
		humanoid.JumpHeight = if slot.frozen > 0 then 0 else Config.Move.jumpHeight
		model:SetAttribute("Role", slot.role)
		model:SetAttribute("Autopilot", slot.autopilot)
		model:SetAttribute("Frozen", slot.frozen > 0)
		model:SetAttribute("Stamina", math.round(slot.stamina))
		model:SetAttribute("Exhausted", slot.exhausted)
		model:SetAttribute("Catches", slot.catches)
		model:SetAttribute("Caught", slot.caught)
		model:SetAttribute("Seen", owl:canSee(bodies[id]))
	end
end

local function step(dt)
	dt = math.min(dt, 0.25) -- 重い瞬間に、一度に進みすぎない
	local bodies = readBodies()
	guardHumans(bodies, dt)
	local events = match:step(dt, bodies)
	for _, event in events do
		handlers[event.type](event)
	end
	if #events > 0 then
		bodies = readBodies() -- 席や開始位置が変わったので、読み直す
	end
	owl:step(dt)
	driveAI(bodies, dt)
	publish(bodies)
end

local function onJoin(player)
	match:join(player.UserId, player.DisplayName)
end
Players.PlayerAdded:Connect(onJoin)
for _, player in Players:GetPlayers() do
	onJoin(player)
end
Players.PlayerRemoving:Connect(function(player)
	match:leave(player.UserId)
end)
wantsRun.OnServerEvent:Connect(function(player, value)
	match:setWantsRun(player.UserId, value == true)
end)

awake.OnServerEvent:Connect(function(player)
	match:wake(player.UserId)
end)

RunService.Heartbeat:Connect(step)
