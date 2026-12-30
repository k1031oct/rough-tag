-- サーバーと端末の入口（Main）を、代用の通信でつなぎ、キーを押して全部の画面を通す試験。
--   lune run tests/smoke [menu|match|pad]   部分ごとに分けて、同時に走らせられる
-- 物理・見た目・本物の通信は代用品なので、Studio での確認の代わりにはならない。
local Engine = require("./lib/engine")
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local roblox = require("@lune/roblox")
local part = require("@lune/process").args[1] or "menu"
local Enum, Instance, Vector2, Vector3 = roblox.Enum, roblox.Instance, roblox.Vector2, roblox.Vector3
local signal = Engine.signal

local function ok(text)
	print("ok   " .. text)
end

-- ---- 本物と同じ決まりで値を写す通信。関数、混ざった表、数でない数は送れない
local function send(v, depth)
	depth = depth or 0
	assert(depth < 12, "表が深すぎる（輪になっている）")
	local kind = typeof(v)
	if kind == "number" then
		assert(v == v, "NaN を送った")
		return v
	elseif kind ~= "table" then
		assert(kind ~= "function" and kind ~= "thread", kind .. " は送れない")
		return v
	end
	if v.UserId then
		return v -- Player
	end
	local out, n, named = {}, 0, false
	for k, x in v do
		if type(k) == "number" then
			n += 1
		else
			assert(type(k) == "string", "名前が文字でない")
			named = true
		end
		out[k] = send(x, depth + 1)
	end
	assert(not (named and n > 0), "番号と名前が混ざった表は、届くと欠ける")
	assert(n == #v, "抜けのある並びは、届くと欠ける")
	return out
end
local now = 100
local clock = {
	clock = function()
		return now
	end,
	time = function()
		return 1798600000 + math.floor(now)
	end,
}
local wires, mail = {}, {}
local counts = {}
for _, name in { "Tell", "Ask", "Snap", "Keys" } do
	wires[name] = signal()
end
local function post(fn)
	table.insert(mail, { at = now + 0.05, fn = fn })
end

-- ---- 代用のサービス
roblox.implementMethod("Instance", "GetPropertyChangedSignal", signal)
roblox.implementMethod("Lighting", "GetSunDirection", function(self)
	local a, b = (self.ClockTime - 12) / 12 * math.pi, math.rad(self.GeographicLatitude)
	return Vector3.new(-math.sin(a) * math.cos(b), math.cos(a) * math.cos(b), math.sin(b))
end)
roblox.implementMethod("Workspace", "GetServerTimeNow", function()
	return clock.time()
end)
roblox.implementMethod("Sound", "Play", function() end)
roblox.implementMethod("Sound", "Stop", function() end)

local function service(o)
	o.GetService = nil
	function o:WaitForChild(name)
		return assert(self[name], name .. " がない")
	end
	function o:GetPropertyChangedSignal()
		return signal()
	end
	return o
end
-- 道筋だけを持つ、モジュールの代わり
local function path(at)
	return setmetatable({}, {
		__index = function(_, k)
			return if k == "path_" then at else path(`{at}/{k}`)
		end,
	})
end
local function boot(file, services)
	local e = Engine.new(services, {
		task = {
			spawn = function(fn, ...)
				local t = coroutine.create(fn)
				assert(coroutine.resume(t, ...))
			end,
			wait = function()
				coroutine.yield() -- 自動保存の待ちは、ここで止めておく
			end,
			delay = function() end,
		},
		os = setmetatable(clock, { __index = os }),
		Random = {
			new = function()
				local r = Engine.new().load("shared/Logic/Rng").createRng(11)
				return {
					NextNumber = function()
						return r()
					end,
					NextInteger = function()
						return 1
					end,
				}
			end,
		},
		typeof = typeof,
	})
	local light = e.place:GetService("Lighting")
	light.ClockTime, light.GeographicLatitude = 14, 40
	local camera = Instance.new("Camera")
	camera.Parent = e.workspace
	e.workspace.CurrentCamera = camera
	local env = table.clone(e.globals)
	env.script = { Parent = path(string.match(file, "^(.*)/")) }
	env.Instance = {
		new = function(class)
			local o = Instance.new(class)
			if class == "ScreenGui" then
				o.AbsoluteSize, o.AbsolutePosition = Vector2.new(1280, 720), Vector2.new(0, -58)
			end
			return o
		end,
	}
	local own = {}
	env.require = function(m)
		local at = m.path_
		if string.sub(at, 1, 6) == "shared" then
			return e.load(at)
		end
		if own[at] == nil then
			own[at] = luau.load(fs.readFile(`src/{at}.luau`), { debugName = at, environment = env, injectGlobals = true })()
		end
		return own[at]
	end
	luau.load(fs.readFile(`src/{file}.luau`), { debugName = file, environment = env, injectGlobals = true })()
	return e
end

local heartbeat = signal()
-- 保存の代わり。JSON のように、値を写して覚える
local shelf = {}
local DataStoreService = {
	GetDataStore = function()
		return {
			UpdateAsync = function(_, name, change)
				local new = change(shelf[name] and send(shelf[name]))
				if new ~= nil then
					shelf[name] = send(new)
				end
				return new
			end,
		}
	end,
}
local serverPlayers = service({ PlayerRemoving = signal() })
local function count(name, v)
	counts[name] = counts[name] or { n = 0, most = 0 }
	local c = counts[name]
	c.n += 1
	c.most = math.max(c.most, if typeof(v) == "buffer" then buffer.len(v) else 0)
end
local function outlet(name)
	return {
		FireClient = function(_, player, ...)
			local pack = send({ ... })
			count(name, (...))
			post(function()
				if player.Parent then
					player.wires[name].fire(table.unpack(pack))
				end
			end)
		end,
		OnServerEvent = wires[name],
	}
end
local remotes = service({ Tell = outlet("Tell"), Ask = outlet("Ask"), Snap = outlet("Snap"), Keys = outlet("Keys") })
boot("server/Main.server", {
	Players = serverPlayers,
	DataStoreService = DataStoreService,
	RunService = {
		Heartbeat = heartbeat,
		IsStudio = function()
			return false
		end,
	},
	ReplicatedStorage = service({ Shared = path("shared"), Remotes = remotes }),
})

local clients = {}
local function join(id, name, devices)
	local player = { UserId = id, DisplayName = name, Parent = serverPlayers, wires = {} }
	for n in wires do
		player.wires[n] = signal()
	end
	local gui = Instance.new("Folder")
	local function toServer(n)
		return {
			FireServer = function(_, ...)
				local pack = send({ ... })
				count(n .. "↑", (...))
				post(function()
					wires[n].fire(player, table.unpack(pack))
				end)
			end,
			OnClientEvent = player.wires[n],
		}
	end
	local uis = service({
		InputBegan = signal(),
		InputChanged = signal(),
		InputEnded = signal(),
		GamepadDisconnected = signal(),
		WindowFocusReleased = signal(),
		TouchEnabled = devices == "touch",
		MouseEnabled = devices ~= "touch",
		KeyboardEnabled = devices == nil,
		GamepadEnabled = devices == "pad",
	})
	local render = signal()
	local c = { player = player, uis = uis, render = render, gui = gui }
	c.engine = boot("client/Main.client", {
		GuiService = service({ TopbarInset = { Min = Vector2.new(104, 0), Height = 58 }, MenuOpened = signal() }),
		LocalizationService = { RobloxLocaleId = if devices then "en-us" else "ja-jp" },
		Players = { LocalPlayer = service({ PlayerGui = gui }) },
		RunService = { RenderStepped = render },
		StarterGui = { SetCoreGuiEnabled = function() end, SetCore = function() end },
		UserInputService = uis,
		ReplicatedStorage = service({
			Shared = path("shared"),
			Remotes = service({
				Tell = toServer("Tell"),
				Ask = toServer("Ask"),
				Snap = toServer("Snap"),
				Keys = toServer("Keys"),
			}),
		}),
	})
	table.insert(clients, c)
	return c
end

local slow, frames = 0, 0
local every = 1 -- 端末が何コマに1回描くか（長く回すときは間引く）
local function run(seconds, each)
	for _ = 1, math.ceil(seconds * 60) do
		now += 1 / 60
		local due = {}
		for i = #mail, 1, -1 do
			if mail[i].at <= now then
				table.insert(due, 1, table.remove(mail, i))
			end
		end
		for _, m in due do
			m.fn()
		end
		heartbeat.fire(1 / 60)
		local t = os.clock()
		if math.round(now * 60) % every == 0 then
			for _, c in clients do
				c.render.fire(every / 60)
			end
			frames += 1
		end
		slow += os.clock() - t
		if each and each() then
			return true
		end
	end
	return false
end
-- いまの画面の名前。試合中はメニューの板が空になる
local function screen(c)
	local root = c.gui.Rough.Menus
	for _, f in root:GetChildren() do
		if f:IsA("Frame") and f.Name ~= "Hints" then
			return f.Name
		end
	end
	return "play"
end
local function key(c, name, up)
	local input = { UserInputType = Enum.UserInputType.Keyboard, KeyCode = Enum.KeyCode[name], Position = Vector3.zero }
	c.uis[if up then "InputEnded" else "InputBegan"].fire(input, false)
end
local function tap(c, ...)
	for _, name in { ... } do
		key(c, name)
		run(0.05)
		key(c, name, true)
	end
end
local function pad(c, name)
	local input = { UserInputType = Enum.UserInputType.Gamepad1, KeyCode = Enum.KeyCode[name], Position = Vector3.zero }
	c.uis.InputBegan.fire(input, false)
	run(0.05)
	c.uis.InputEnded.fire(input, false)
end
local function expect(c, name, wait)
	run(wait or 0.5, function()
		return screen(c) == name
	end)
	assert(screen(c) == name, `画面が {name} でなく {screen(c)}`)
end

if part == "menu" then
	local c = join(1, "ひとり")
	expect(c, "title")
	assert(not c.gui.Rough.Hud.Play.Visible, "タイトルで HUD が出ている")
	ok("入るとタイトルが出る")
	-- 矢印・決定・もどるを、でたらめに押し続ける
	local random = Engine.new().load("shared/Logic/Rng").createRng(3)
	local seen = {}
	local KEYS = { "Up", "Down", "Left", "Right", "Down", "Right", "Return", "Return", "Return", "Backspace" }
	for lap = 1, 900 do
		tap(c, if screen(c) == "play" then "P" else KEYS[math.floor(random() * #KEYS) + 1])
		seen[screen(c)] = true
		if lap % 40 == 0 then
			c.uis.InputChanged.fire({
				UserInputType = Enum.UserInputType.Gamepad1,
				KeyCode = Enum.KeyCode.Thumbstick2,
				Position = Vector3.new(0, random() - 0.5, 0),
			})
			pad(c, ({ "ButtonL1", "ButtonR1", "ButtonL2", "ButtonR2" })[lap // 40 % 4 + 1])
		end
	end
	for _, name in { "title", "settings", "custom", "shop", "season", "char", "play", "pause" } do
		assert(seen[name], name .. " を通っていない")
	end
	print(
		"     通った画面：",
		table.concat(
			(function()
				local l = {}
				for k in seen do
					table.insert(l, k)
				end
				return l
			end)(),
			" "
		)
	)
	tap(c, "P")
	for _ = 1, 3 do
		if screen(c) ~= "title" then
			tap(c, "Backspace")
		end
		if screen(c) == "play" then
			tap(c, "P", "Down", "Return")
		end
	end
	expect(c, "title")
	ok("矢印・決定・もどるだけで、どの画面でも止まらない")
elseif part == "match" then
	local c = join(1, "ひとり")
	expect(c, "title")
	tap(c, "Return")
	expect(c, "char")
	tap(c, "Return")
	expect(c, "play", 1)
	ok("あそぶ → キャラを選ぶ → 試合に入る")
	key(c, "W")
	run(2)
	local others = join(2, "ふたり")
	run(1)
	assert(others and screen(others) == "title")
	tap(c, "Z", "E", "Q", "F", "G", "Space", "R", "X", "C")
	run(1)
	tap(c, "P")
	expect(c, "pause")
	tap(c, "Return")
	expect(c, "play")
	ok("操作、一時停止、再開")
	others.player.Parent = nil
	serverPlayers.PlayerRemoving.fire(others.player)
	assert(shelf.u2 and shelf.u2.job == nil and shelf.u2.save.volume == 3, "抜けた人の記録が保存されていない")
	assert(shelf.u1.job, "遊んでいる人の印がない")
	ok("抜けると記録が保存される")
	table.remove(clients, 2)
	local was, shown = "play", { "play" }
	every = 4
	local ended = run(360, function()
		if math.random() < 0.02 then
			key(c, ({ "W", "A", "S", "D" })[math.random(4)], math.random() < 0.5)
		end
		local at = screen(c)
		if at ~= was then
			was = at
			table.insert(shown, at)
		end
		return #shown >= 7 and at == "play"
	end)
	print("     画面の移り変わり：" .. table.concat(shown, " → "))
	assert(ended and table.find(shown, "final"), "3ラウンドを通せない")
	ok("ラウンドの合間と、3ラウンドの結果を通り、次の試合に自動で入る")
elseif part == "pad" then
	local c = join(1, "Pad", "pad")
	expect(c, "title")
	pad(c, "ButtonA")
	expect(c, "char")
	pad(c, "ButtonA")
	expect(c, "play", 1)
	c.uis.GamepadDisconnected.fire()
	expect(c, "pause")
	pad(c, "ButtonB")
	expect(c, "play")
	ok("コントローラーで遊べる。切れたら一時停止")
	c.player.Parent = nil
	serverPlayers.PlayerRemoving.fire(c.player)
	clients = {}
	local t = join(2, "Touch", "touch")
	expect(t, "title")
	key(t, "Return")
	expect(t, "char")
	key(t, "Return")
	expect(t, "play", 1)
	local function touch(kind, id, x, y)
		id.UserInputType, id.KeyCode, id.Position = Enum.UserInputType.Touch, { Name = "Unknown" }, Vector3.new(x, y - 58, 0)
		t.uis[kind].fire(id, false)
	end
	local a, b, d = {}, {}, {}
	touch("InputBegan", a, 150, 560)
	run(0.2)
	assert(t.gui.Rough.Touch.Visible, "タッチのボタンが出ない")
	touch("InputChanged", a, 190, 520)
	touch("InputBegan", b, 700, 300)
	touch("InputChanged", b, 800, 300)
	run(1)
	touch("InputEnded", b, 800, 300)
	touch("InputEnded", a, 190, 520)
	touch("InputBegan", d, 1280 - 14 * 1.7 - 68, 720 - 14 * 1.7 - 68)
	run(0.05)
	touch("InputEnded", d, 1200, 620)
	run(0.3)
	ok("タッチの移動・カメラ・ボタン")
end
print(string.format("     端末の計算 1コマ %.1f ミリ秒", slow / frames * 1000))
for name, c in counts do
	print(`     {name} {c.n} 回{if c.most > 0 then `、最大 {c.most} バイト` else ""}`)
end
