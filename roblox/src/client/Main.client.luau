-- 端末の入口。サーバーから届く知らせと状態を受け取り、画面・音・操作をつなぐ（元の main.js）。
-- 判定はしない。送るのは、押している操作（Keys）と、メニューの頼みごと（Ask）だけ。
--
-- 画面の流れ：title（⇄ shop / season / custom / settings）→ char → play ⇄ pause
--   ラウンドが終わると ready（3ラウンド目は final → ready）。次のラウンドが始まると、自動で play に戻る
local GuiService = game:GetService("GuiService")
local LocalizationService = game:GetService("LocalizationService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local UserInputService = game:GetService("UserInputService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Economy = require(Shared.Meta.Economy)
local Hud = require(Shared.View.Hud)
local Kit = require(Shared.View.Kit)
local List = require(Shared.Logic.List)
local Menus = require(Shared.View.Menus)
local Mirror = require(Shared.Net.Mirror)
local Renderer = require(Shared.View.Renderer)
local Shop = require(Shared.Meta.Shop)
local Sound = require(Shared.View.Sound)
local Stages = require(Shared.Logic.Stages)
local Strings = require(Shared.Meta.Strings)
local Touch = require(Shared.View.Touch)
local Daylight = require(script.Parent.Daylight)
local Input = require(script.Parent.Input)

local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local Tell = Remotes:WaitForChild("Tell")
local Ask = Remotes:WaitForChild("Ask")
local Snap = Remotes:WaitForChild("Snap")
local Keys = Remotes:WaitForChild("Keys")

local STEP = 1 / 60

-- ---- Roblox の標準の画面のうち、じゃまになる物を片付ける

for _, kind in { "PlayerList", "Backpack", "EmotesMenu", "Health" } do
	StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType[kind], false)
end
task.spawn(function()
	for _ = 1, 20 do -- 用意ができるまで断られることがある
		local reset = pcall(StarterGui.SetCore, StarterGui, "ResetButtonCallback", false)
		local chat = pcall(StarterGui.SetCore, StarterGui, "ChatActive", false)
		if reset and chat then
			return
		end
		task.wait(0.5)
	end
end)
GuiService.AutoSelectGuiEnabled = false
GuiService.GuiNavigationEnabled = false
Daylight.aim()
Strings.use(if string.sub(LocalizationService.RobloxLocaleId, 1, 2) == "ja" then "ja" else "en")

-- ---- 画面

local playerGui = Players.LocalPlayer:WaitForChild("PlayerGui")
local function sheet(name: string, insets: Enum.ScreenInsets): ScreenGui
	local gui = Instance.new("ScreenGui")
	gui.Name = name
	gui.ResetOnSpawn = false
	gui.ScreenInsets = insets
	gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	gui.Parent = playerGui
	return gui
end
local gui = sheet("Rough", Enum.ScreenInsets.None)
local safe = sheet("Safe", Enum.ScreenInsets.DeviceSafeInsets) -- 切り欠きを避けた広さを測るだけ

local note = Instance.new("TextLabel")
note.Name = "Note"
note.BackgroundTransparency = 1
note.AnchorPoint = Vector2.new(0.5, 1)
note.Position = UDim2.new(0.5, 0, 1, -6)
note.Size = UDim2.new(0.6, 0, 0, 22)
note.Font = Enum.Font.GothamBold
note.TextSize = 15
note.TextColor3 = Color3.new(1, 1, 1)
note.TextStrokeColor3 = Kit.color(Kit.INK)
note.TextStrokeTransparency = 0
note.Text = Strings.T.loading
note.ZIndex = 20
note.Parent = gui

local hud = Hud.create(gui)
local touch = Touch.create(gui)
local renderer = Renderer.createRenderer(hud)
local mirror = Mirror.new()
local input
local menus

local info = nil -- いまのラウンドの様子（サーバーの知らせ）
local restAt = 0 -- 次のラウンドが始まる時刻
local joining = false -- 「遊ぶ」を押して、席と最初の状態を待っている
local shownRound, shownSeat = nil, nil -- いま映しているラウンドと席
local world = nil
local owed, sent = 0, 0

local function playing(): boolean
	return info ~= nil and info.playing
end
local function dressMatch()
	local looks = {}
	for id, r in info.roster do
		looks[id] = r.look
	end
	renderer.dress(looks)
	local gains = Shop.gainsOf(menus.save())
	renderer.cast(info.roster, {
		pay = List.round(Economy.REWARD.taunt * (gains.taunt or 1)),
		stunt = Economy.REWARD.trick * (gains.trick or 1),
	})
end
-- 試合に戻る。合間なら、結果と準備の画面へ
local function enter()
	joining = false
	if info.phase == "round" then
		menus.show("play")
		dressMatch()
	else
		menus.show(if menus.hasFinal() then "final" else "ready")
	end
end
local function pause()
	if menus.state == "play" then
		Ask:FireServer("away", true)
		menus.show("pause")
	end
end
local function resume()
	Ask:FireServer("away", false)
	enter()
end

menus = Menus.create(gui, renderer, {
	ask = function(...)
		Ask:FireServer(...)
	end,
	play = function()
		if playing() then
			resume()
		else
			joining = true
			Ask:FireServer("play", true)
		end
	end,
	quit = function()
		joining = false
		Ask:FireServer("play", false)
		if info then
			info.playing = false
		end
		menus.dropFinal()
		menus.setNews({})
		menus.show("title")
	end,
	resume = resume,
	volume = function(v: number)
		Sound.setVolume(v)
		Ask:FireServer("setting", "volume", v)
	end,
	locale = function(lang: string)
		Strings.use(lang)
		Ask:FireServer("setting", "lang", lang)
	end,
	time = function(): number
		return workspace:GetServerTimeNow()
	end,
	topLeft = function(): number
		return GuiService.TopbarInset.Min.X
	end,
	topBar = function(): number
		return GuiService.TopbarInset.Height
	end,
})

input = Input.create({
	move = menus.move,
	ok = menus.ok,
	back = menus.back,
	flip = menus.flip,
	scroll = menus.scroll,
	pause = function()
		if menus.state == "pause" then
			resume()
		else
			pause()
		end
	end,
}, touch)
input.changed = function()
	local how = input.how()
	hud.setHow(how.play)
	menus.setHow(how.menu)
end
if UserInputService.TouchEnabled and not UserInputService.MouseEnabled then
	input.begin("touch")
elseif UserInputService.GamepadEnabled and not UserInputService.KeyboardEnabled then
	input.begin("pad")
end
input.changed()

local function resize()
	local size, at = gui.AbsoluteSize, gui.AbsolutePosition
	if size.X < 1 or size.Y < 1 then
		return
	end
	local left = math.max(0, safe.AbsolutePosition.X - at.X)
	local right = math.max(0, at.X + size.X - safe.AbsolutePosition.X - safe.AbsoluteSize.X)
	hud.layout.resize(size.X, size.Y, left, right)
	touch.resize(size.X, size.Y, left, right)
	menus.resize(size.X, size.Y, left, right)
	hud.setInfo({ left = math.max(0, GuiService.TopbarInset.Min.X - left) })
end
for _, o in { gui, safe } do
	o:GetPropertyChangedSignal("AbsoluteSize"):Connect(resize)
	o:GetPropertyChangedSignal("AbsolutePosition"):Connect(resize)
end
GuiService:GetPropertyChangedSignal("TopbarInset"):Connect(resize)
resize()

-- ほかの窓や Roblox のメニューを開いたら、一時停止する
UserInputService.WindowFocusReleased:Connect(pause)
GuiService.MenuOpened:Connect(pause)

-- ---- サーバーからの知らせ

local HEAR = {}
local kept = false
function HEAR.kept(on: boolean)
	kept = on
	menus.setKept(on)
end
function HEAR.profile(save)
	if not menus.save() then -- 最初の1回。前に選んだ音量と言葉に戻す
		Sound.setVolume(save.volume)
		if save.lang then
			Strings.use(save.lang)
		end
	end
	menus.setSave(save)
end
function HEAR.round(next)
	local was = info
	info = next
	restAt = os.clock() + next.left
	menus.setRound(next)
	local fresh = not was or was.id ~= next.id or was.playing ~= next.playing
	if fresh then
		mirror:start({
			id = next.id,
			stage = Stages.STAGES[next.stage],
			me = next.me,
			perks = next.perks,
			loadout = next.loadout,
			auto = next.auto,
		})
		if next.phase == "round" then
			world = nil
			shownRound = nil
		end
	elseif was.me ~= next.me then
		mirror:reseat(next.me, next.perks, next.loadout)
	end
	mirror:drive(next.auto)
	hud.setInfo({
		no = next.no,
		auto = next.auto == true,
		solo = if next.me then false else Strings.T.full,
	})
	local state = menus.state
	if state == "play" or state == "pause" then
		if next.phase == "round" then
			dressMatch()
		end
	elseif state == "ready" and next.phase ~= "round" then
		menus.render()
	elseif state == "char" and next.playing and next.phase == "round" and not next.auto then
		Ask:FireServer("away", true) -- キャラを選んでいる間に始まったら、戻るまで AI に任せる
	end
end
function HEAR.over(data)
	if info and info.id == data.id then
		mirror.result = { outcomes = data.outcomes }
	end
end
function HEAR.news(data)
	if info and info.id == data.id then
		mirror:hear(data.tick, data.list)
	end
end
local function rested(data)
	restAt = os.clock() + data.left
	menus.setNews(data)
	info.phase, info.left = if data.final then "final" else "rest", data.left
	if menus.state == "play" then
		enter()
	end
end
HEAR.rest, HEAR.final = rested, rested

Tell.OnClientEvent:Connect(function(kind: string, data)
	HEAR[kind](data)
end)
Snap.OnClientEvent:Connect(function(packed: buffer, ack: number)
	if playing() then
		mirror:push(packed, ack, os.clock())
	end
end)

-- ---- 毎コマ

-- 入力をロジックの形に直す：上下左右はカメラから見た前後左右、ボタンは今の立場で使える犯則
local function steer(i)
	local me = mirror.me
	if not me then
		return i
	end
	local a = renderer.heading()
	local c, s = math.cos(a), math.sin(a)
	local foul = i.act
	if foul and string.sub(foul, 1, 4) == "foul" then
		local kinds = me.loadout[me.role]
		foul = kinds and kinds[tonumber(string.sub(foul, 5)) + 1]
	end
	return {
		x = -i.y * c - i.x * s,
		y = -i.y * s + i.x * c,
		dash = i.dash,
		jump = i.jump,
		press = i.press,
		emote = i.emote,
		foul = foul,
	}
end

local function stepMatch(dt: number)
	owed = math.min(owed + dt, 0.1)
	while owed >= STEP do
		owed -= STEP
		local early = mirror:step(steer(input.read()))
		if world and #early > 0 then
			renderer.react(world, early)
		end
		sent += 1
		if sent % 2 == 0 and menus.state == "play" then
			local packed = mirror:outbox()
			if packed then
				Keys:FireServer(packed)
			end
		end
	end
	world = mirror:view(os.clock(), dt) or world
	if not world then
		return
	end
	-- 新しいラウンドは演出を片付けて始める。席だけが変わったときは、カメラを向け直すだけ
	if shownRound ~= info.id or shownSeat ~= info.me then
		local fresh = shownRound ~= info.id
		if fresh then
			dressMatch()
		end
		renderer.reset(world, fresh)
		shownRound, shownSeat = info.id, info.me
	end
	renderer.react(world, world.events)
	world.events = {}
end

RunService.RenderStepped:Connect(function(real: number)
	local dt = math.min(real, 0.1)
	-- 席に着けたとき、または次のラウンドが始まったとき。最初の状態が届いてから、画面を移る
	if playing() then
		local waiting = menus.state == "ready" or menus.state == "final"
		if info.phase ~= "round" then
			if joining then
				enter()
			end
		elseif #mirror.snaps > 0 and (joining or waiting) then
			resume()
		end
	end
	local state = menus.state
	local field = state == "play" or state == "pause"
	input.enable(state == "play")
	input.frame(dt)
	if state == "play" then
		renderer.turn(input.look(dt))
	end
	if playing() and info.phase == "round" then
		stepMatch(dt)
	end
	local shown = if field then world else nil
	local size = gui.AbsoluteSize
	renderer.render(shown, dt, math.max(size.X, 1) / math.max(size.Y, 1))
	local me = shown and state == "play" and List.find(shown.actors, function(a)
		return a.isPlayer
	end)
	local save = menus.save()
	touch.sync(shown, me or nil, input.how().play, if save then hud.emoteIcon(save.equip.express) else "")
	Kit.step(dt)
	menus.step(dt, restAt - os.clock())
	Sound.step(dt)
	-- 記録を読んでいる間と、保存できないときの案内
	local text = if not save then Strings.T.loading elseif state == "title" and not kept then Strings.T.serverNote else ""
	if note.Text ~= text then
		note.Text = text
	end
end)

Ask:FireServer("hello")
