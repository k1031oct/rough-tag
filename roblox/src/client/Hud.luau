-- 画面の表示：残り時間、自分の役、スタミナ、出来事、結果の表。
local Hud = {}
Hud.__index = Hud

local INK = Color3.fromRGB(48, 44, 52)
local PAPER = Color3.fromRGB(252, 248, 236)
local ONI = Color3.fromRGB(226, 52, 40)
local RUNNER = Color3.fromRGB(46, 120, 196)
local SEEN = Color3.fromRGB(200, 140, 0)

local function make(class, parent, props)
	local item = Instance.new(class)
	for key, value in props do
		item[key] = value
	end
	item.Parent = parent
	return item
end

local function panel(parent, props)
	local frame = make("Frame", parent, props)
	frame.BackgroundColor3 = PAPER
	frame.BorderSizePixel = 0
	make("UICorner", frame, { CornerRadius = UDim.new(0, 10) })
	return frame
end

local function text(parent, props)
	local item = make("TextLabel", parent, {
		BackgroundTransparency = 1,
		Font = Enum.Font.GothamBold,
		TextColor3 = INK,
		TextScaled = true,
		Text = "",
	})
	for key, value in props do
		item[key] = value
	end
	make("UITextSizeConstraint", item, { MaxTextSize = 34 })
	return item
end

function Hud.new(playerGui)
	local gui = make("ScreenGui", playerGui, { Name = "Hud", ResetOnSpawn = false })
	local top = panel(gui, {
		AnchorPoint = Vector2.new(0.5, 0),
		Position = UDim2.new(0.5, 0, 0, 8),
		Size = UDim2.fromOffset(250, 76),
	})
	local stamina = panel(gui, {
		AnchorPoint = Vector2.new(0.5, 1),
		Position = UDim2.new(0.5, 0, 1, -18),
		Size = UDim2.fromOffset(240, 16),
	})
	local bar = panel(stamina, { Position = UDim2.fromOffset(2, 2), Size = UDim2.new(1, -4, 1, -4) })
	local result = panel(gui, {
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.52),
		Size = UDim2.fromOffset(380, 280),
		Visible = false,
	})
	local rows = {}
	for i = 0, 6 do
		rows[i] = text(result, {
			Position = UDim2.new(0, 16, 0, 12 + i * 37),
			Size = UDim2.new(1, -32, 0, 30),
			TextXAlignment = Enum.TextXAlignment.Left,
		})
	end
	return setmetatable({
		clock = text(top, { Position = UDim2.fromOffset(8, 4), Size = UDim2.new(1, -16, 0, 38) }),
		role = text(top, { Position = UDim2.fromOffset(8, 44), Size = UDim2.new(1, -16, 0, 26) }),
		news = text(gui, {
			AnchorPoint = Vector2.new(0.5, 0),
			Position = UDim2.new(0.5, 0, 0, 94),
			Size = UDim2.fromOffset(520, 34),
			TextColor3 = Color3.new(1, 1, 1),
			TextStrokeTransparency = 0.2,
		}),
		newsUntil = 0,
		stamina = stamina,
		bar = bar,
		result = result,
		rows = rows,
	}, Hud)
end

function Hud:announce(kind, first, second)
	local lines = {
		roundStart = `最初の鬼は {first}！ にげろ！`,
		go = "鬼が動き出した！",
		tag = `{first} が {second} をつかまえた！ 鬼は {second}`,
		roundEnd = `おしまい！ 最後の鬼は {first}`,
	}
	self.news.Text = lines[kind] or ""
	self.newsUntil = os.clock() + 3
end

function Hud:showResult(mine, bodies)
	local list = {}
	for _, model in bodies:GetChildren() do
		if model:GetAttribute("Slot") then
			table.insert(list, model)
		end
	end
	-- 最後の鬼を一番下に、ほかは捕まった回数の少ない順
	table.sort(list, function(a, b)
		local ao, bo = a:GetAttribute("Role") == "oni", b:GetAttribute("Role") == "oni"
		if ao ~= bo then
			return bo
		end
		local ac, bc = a:GetAttribute("Caught") or 0, b:GetAttribute("Caught") or 0
		if ac ~= bc then
			return ac < bc
		end
		return a:GetAttribute("Slot") < b:GetAttribute("Slot")
	end)
	self.rows[0].Text = "けっか"
	for i = 1, 6 do
		local model, row = list[i], self.rows[i]
		row.Text = ""
		if model then
			local oni = model:GetAttribute("Role") == "oni"
			local name = model:GetAttribute("DisplayName") or ""
			local caught, catches = model:GetAttribute("Caught") or 0, model:GetAttribute("Catches") or 0
			row.Text = `{if oni then "おに" else i}  {name}  捕まった {caught}  捕まえた {catches}`
			row.TextColor3 = if model == mine then RUNNER elseif oni then ONI else INK
		end
	end
end

function Hud:update(state, mine, bodies)
	local phase, left = state:GetAttribute("Phase"), state:GetAttribute("SecondsLeft") or 0
	local round = state:GetAttribute("Round") or 0
	if phase == "countdown" then
		self.clock.Text = `開始まで {left}`
	elseif phase == "playing" then
		self.clock.Text = `のこり {left}`
	else
		self.clock.Text = `次のラウンドまで {left}`
	end

	if mine and mine.Parent then
		local oni = mine:GetAttribute("Role") == "oni"
		if mine:GetAttribute("Autopilot") then
			self.role.Text = "AIが代わり中 ／ 何か押すと戻る"
			self.role.TextColor3 = ONI
		elseif mine:GetAttribute("Seen") then
			self.role.Text = if oni then "おに ／ 見られている" else "にげる ／ 見られている"
			self.role.TextColor3 = SEEN
		else
			self.role.Text = if oni then "あなたは おに" else "あなたは にげる側"
			self.role.TextColor3 = if oni then ONI else RUNNER
		end
		local share = (mine:GetAttribute("Stamina") or 0) / 100
		self.stamina.Visible = true
		self.bar.Size = UDim2.new(share, -4 * share, 1, -4)
		self.bar.BackgroundColor3 = if mine:GetAttribute("Exhausted") then ONI else Color3.fromRGB(84, 176, 96)
	else
		self.stamina.Visible = false
		self.role.Text = `第{round}ラウンド ／ 空きを待っています`
		self.role.TextColor3 = INK
	end

	self.news.Visible = os.clock() < self.newsUntil
	self.result.Visible = phase == "result"
	if self.result.Visible then
		self:showResult(mine, bodies)
	end
end

return Hud
