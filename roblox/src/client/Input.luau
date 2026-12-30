-- マウス・キーボード・タッチ・コントローラーを、1ステップ分の入力と、メニューの操作にまとめる（元の input.js と gamepad.js）。
local GuiService = game:GetService("GuiService")
local UserInputService = game:GetService("UserInputService")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Hints = require(Shared.View.Hints)

local ACTS = { "special", "foul0", "foul1", "foul2", "seize", "taunt" }
local BUTTONS = {
	[Enum.UserInputType.MouseButton1] = "foul0",
	[Enum.UserInputType.MouseButton3] = "seize",
	[Enum.UserInputType.MouseButton2] = "foul1",
}
local ARROWS = { up = { 0, -1 }, down = { 0, 1 }, left = { -1, 0 }, right = { 1, 0 } }

local TAP = 0.2 -- タッチのダッシュボタンをこの時間より早く離すと、ジャンプになる
local LOOK_SPEED = 2.4 -- C / V で回る速さ（毎秒ラジアン）
local LOOK_MOUSE = 0.0026 -- マウスを1画素動かして回る角度
local LOOK_DRAG = 4.5 -- 画面の幅いっぱいになぞって回る角度
local DEAD, FULL = 0.25, 0.9 -- スティックの遊び
local TILT = 0.5 -- メニューで、向きを入れたとみなす傾き
local REPEAT = { 0.4, 0.14 } -- 倒し続けたとき、2つ目へ動くまでと、その後の間隔
local REACH = 44

local function hypot(x: number, y: number): number
	return math.sqrt(x * x + y * y)
end
local function stickOf(x: number, y: number)
	local l = hypot(x, y)
	if l < DEAD then
		return 0, 0
	end
	local k = if l >= FULL then 1 / l else 1
	return x * k, y * k
end
local function axis(v: number): number
	return math.sign(v) * math.min(1, math.max(0, math.abs(v) - DEAD) / (FULL - DEAD))
end

local Input = {}

-- menu: { move(dx, dy), ok(), back(), flip(what, by), scroll(amount), pause() } メニューの操作を受け取る物
-- touch: タッチのボタンの絵（Touch.luau）
function Input.create(menu, touch)
	local held: { [string]: boolean } = {}
	local pressed: { [string]: boolean } = {}
	local enabled = false
	local used = Hints.START
	local angle = 0
	local pad = { x = 0, y = 0, turnX = 0, turnY = 0, dir = {} :: { [string]: boolean }, dash = false }
	local way: string? = nil
	local wait = 0
	local settled = true
	local stick = { id = nil :: InputObject?, x = 0, y = 0, ox = 0, oy = 0 }
	local drag = { id = nil :: InputObject?, x = 0 }
	local fingers: { [InputObject]: { act: string, at: number } } = {}
	local api = { changed = nil :: (() -> ())? }

	local function using(by: string, code: string?)
		local now = Hints.lastUsed(used, by, enabled, code)
		if now.menu ~= used.menu or now.play ~= used.play then
			used = now
			if api.changed then
				api.changed()
			end
		end
	end
	local function down(k: string)
		pressed[k] = true
		held[k] = true
	end
	local function up(k: string?)
		if k then
			held[k] = nil
		end
	end
	local function clear()
		table.clear(held)
		table.clear(pressed)
		table.clear(fingers)
		stick.id, stick.x, stick.y = nil, 0, 0
		drag.id = nil
		pad.dash = false
		angle = 0
		touch.stick(nil)
	end
	-- 画面の左上を (0, 0) とする位置
	local function spot(input: InputObject): (number, number)
		local inset = GuiService:GetGuiInset()
		return input.Position.X + inset.X, input.Position.Y + inset.Y
	end

	local function key(name: string)
		using("keys", name)
		if name == "P" then
			menu.pause()
			return
		end
		if enabled then
			local k = Hints.KEYS[name]
			if k then
				down(k)
			end
			return
		end
		local k = Hints.KEYS[name]
		if k and ARROWS[k] then
			menu.move(ARROWS[k][1], ARROWS[k][2])
		elseif name == "Return" or name == "KeypadEnter" or name == "Space" then
			menu.ok()
		elseif name == "Backspace" then
			menu.back()
		end
	end
	local PADS = {
		[Enum.UserInputType.Gamepad1] = true,
		[Enum.UserInputType.Gamepad2] = true,
		[Enum.UserInputType.Gamepad3] = true,
		[Enum.UserInputType.Gamepad4] = true,
	}
	local CROSS = { DPadUp = "up", DPadDown = "down", DPadLeft = "left", DPadRight = "right" }
	local function button(name: string)
		using("pad")
		if CROSS[name] then
			pad.dir[CROSS[name]] = true
			return
		end
		if enabled then
			for _, k in Hints.PLAY[name] or {} do
				down(k)
			end
			return
		end
		if name == "ButtonA" then
			menu.ok()
		elseif name == "ButtonB" then
			menu.back()
		elseif Hints.FLIP[name] then
			menu.flip(Hints.FLIP[name][1], Hints.FLIP[name][2])
		end
	end

	UserInputService.InputBegan:Connect(function(input: InputObject, taken: boolean)
		local kind = input.UserInputType
		if kind == Enum.UserInputType.Keyboard then
			if not taken then
				key(input.KeyCode.Name)
			end
		elseif PADS[kind] then
			button(input.KeyCode.Name)
		elseif BUTTONS[kind] then
			using("mouse")
			if enabled and not taken then
				down(BUTTONS[kind])
			end
		elseif kind == Enum.UserInputType.Touch then
			using("touch")
			if not enabled or taken then
				return
			end
			local x, y = spot(input)
			local act = touch.hit(x, y)
			if act == "pause" then
				menu.pause()
			elseif act then
				fingers[input] = { act = act, at = os.clock() }
				down(act)
			elseif not stick.id and touch.inStick(x, y) then
				stick.id, stick.ox, stick.oy = input, x, y
				touch.stick(x, y, 0, 0)
			elseif not drag.id then
				drag.id, drag.x = input, x
			end
		end
	end)
	UserInputService.InputChanged:Connect(function(input: InputObject)
		local kind = input.UserInputType
		if kind == Enum.UserInputType.MouseMovement then
			if enabled then
				angle += input.Delta.X * LOOK_MOUSE
			end
		elseif kind == Enum.UserInputType.Touch then
			local x, y = spot(input)
			if input == stick.id then
				local dx, dy = (x - stick.ox) / REACH, (y - stick.oy) / REACH
				local l = math.max(1, hypot(dx, dy))
				stick.x, stick.y = dx / l, dy / l
				touch.stick(stick.ox, stick.oy, stick.x * REACH, stick.y * REACH)
			elseif input == drag.id then
				angle += (x - drag.x) / touch.width() * LOOK_DRAG
				drag.x = x
			end
		elseif PADS[kind] then
			local name = input.KeyCode.Name
			if name == "Thumbstick1" then
				pad.x, pad.y = stickOf(input.Position.X, -input.Position.Y)
				if hypot(pad.x, pad.y) > TILT then
					using("pad")
				end
			elseif name == "Thumbstick2" then
				pad.turnX, pad.turnY = axis(input.Position.X), axis(-input.Position.Y)
				if math.max(math.abs(pad.turnX), math.abs(pad.turnY)) > TILT then
					using("pad")
				end
			end
		end
	end)
	UserInputService.InputEnded:Connect(function(input: InputObject)
		local kind = input.UserInputType
		if kind == Enum.UserInputType.Keyboard then
			up(Hints.KEYS[input.KeyCode.Name])
		elseif PADS[kind] then
			local name = input.KeyCode.Name
			if CROSS[name] then
				pad.dir[CROSS[name]] = nil
			elseif name == "Thumbstick1" then
				pad.x, pad.y = 0, 0
			elseif name == "Thumbstick2" then
				pad.turnX, pad.turnY = 0, 0
			end
			for _, k in Hints.PLAY[name] or {} do
				up(k)
			end
		elseif BUTTONS[kind] then
			up(BUTTONS[kind])
		elseif kind == Enum.UserInputType.Touch then
			local f = fingers[input]
			if f then
				-- タッチのジャンプは、ダッシュのボタンのちょん押し。指を離した分は、あがきの操作（press）には数えない
				if f.act == "dash" and held.dash and os.clock() - f.at < TAP then
					pressed.hop = true
				end
				up(f.act)
				fingers[input] = nil
			end
			if input == stick.id then
				stick.id, stick.x, stick.y = nil, 0, 0
				touch.stick(nil)
			elseif input == drag.id then
				drag.id = nil
			end
		end
	end)
	-- 使っている最中にコントローラーが切れたら（電池切れなど）、一時停止する
	UserInputService.GamepadDisconnected:Connect(function()
		pad.x, pad.y, pad.turnX, pad.turnY, pad.dir = 0, 0, 0, 0, {}
		if enabled and used.play == "pad" then
			menu.pause()
		end
	end)

	function api.enable(on: boolean)
		if on ~= enabled then
			enabled = on
			clear()
			settled, way = false, nil -- 画面が変わったら、一度離すまでメニューの向きを受け付けない
		end
	end
	function api.how()
		return used
	end
	function api.begin(by: string)
		using(by)
	end
	-- 毎コマ呼ぶ。マウスは、遊んでいる間だけ真ん中に固定する
	function api.frame(dt: number)
		local lock = enabled and used.play ~= "touch"
		UserInputService.MouseBehavior = if lock then Enum.MouseBehavior.LockCenter else Enum.MouseBehavior.Default
		UserInputService.MouseIconEnabled = not (enabled or used.menu == "pad")
		if enabled then
			return
		end
		-- メニューの向き。斜めでふらつかないよう、いまの向きが入っている間は変えない
		local x = pad.x + (if pad.dir.right then 1 else 0) - (if pad.dir.left then 1 else 0)
		local y = pad.y + (if pad.dir.down then 1 else 0) - (if pad.dir.up then 1 else 0)
		local function on(name: string): number
			return ARROWS[name][1] * x + ARROWS[name][2] * y
		end
		local next: string? = nil
		if way and on(way) > TILT then
			next = way
		else
			local best = TILT
			for name in ARROWS do
				if on(name) > best then
					next, best = name, on(name)
				end
			end
		end
		if not settled then
			settled = next == nil
		elseif next ~= way then
			way, wait = next, REPEAT[1]
			if way then
				menu.move(ARROWS[way][1], ARROWS[way][2])
			end
		elseif way then
			wait -= dt
			if wait <= 0 then
				wait = REPEAT[2]
				menu.move(ARROWS[way][1], ARROWS[way][2])
			end
		end
		if pad.turnY ~= 0 then
			menu.scroll(pad.turnY * 700 * dt)
		end
	end
	-- この1コマで回す角度（正の値で右を向く）
	function api.look(dt: number): number
		local keys = (if held.lookR then 1 else 0) - (if held.lookL then 1 else 0)
		local out = math.clamp(keys + pad.turnX, -1, 1) * LOOK_SPEED * dt + angle
		angle = 0
		return out
	end
	-- 1ステップ分の入力。押した瞬間の操作は1度だけ渡す
	function api.read()
		if not enabled then
			return { x = 0, y = 0 }
		end
		local x = (if held.right then 1 else 0) - (if held.left then 1 else 0)
		local y = (if held.down then 1 else 0) - (if held.up then 1 else 0)
		if hypot(stick.x, stick.y) > 0.25 then
			x, y = stick.x, stick.y
		elseif x == 0 and y == 0 then
			x = pad.x + (if pad.dir.right then 1 else 0) - (if pad.dir.left then 1 else 0)
			y = pad.y + (if pad.dir.down then 1 else 0) - (if pad.dir.up then 1 else 0)
		end
		local act: string? = nil
		for _, k in ACTS do
			if pressed[k] then
				act = k
				break
			end
		end
		local out = {
			x = x,
			y = y,
			act = act,
			dash = held.dash == true,
			jump = pressed.jump == true or pressed.hop == true,
			emote = pressed.emote == true,
			press = act ~= nil or pressed.dash == true or pressed.jump == true,
		}
		table.clear(pressed)
		return out
	end
	return api
end

return Input
