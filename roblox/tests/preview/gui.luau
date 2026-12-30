-- 画面（GUI）を1枚、gui.json に書き出す。3Dの背景は parts.json（render.mjs で画像にしてから、gui.mjs が重ねる）。
--   lune run tests/preview/gui <画面> [横] [縦] [言語] [操作]
local Engine = require("../lib/engine")
local dump = require("./dump")
local fs = require("@lune/fs")
local process = require("@lune/process")
local roblox = require("@lune/roblox")
local serde = require("@lune/serde")
local e = Engine.new()
local Instance = roblox.Instance
local cam = Instance.new("Camera")
cam.Parent = e.workspace
e.workspace.CurrentCamera = cam

local state = process.args[1] or "title"
local w, h = tonumber(process.args[2]) or 1280, tonumber(process.args[3]) or 720
local how = process.args[5] or "keys"
local Strings = e.load("shared/Meta/Strings")
Strings.use(process.args[4] or "ja")

local gui = Instance.new("ScreenGui")
gui.Parent = e.workspace
local hud = e.load("shared/View/Hud").create(gui)
local renderer = e.load("shared/View/Renderer").createRenderer(hud)
local Session = e.load("shared/Game/Session")
local List = e.load("shared/Logic/List")
local random = e.load("shared/Logic/Rng").createRng(4)
local now = 1798600000
local s = Session.new(random, function()
	return now
end)
s:join(1, "kei")
local save = s.people[1].save
save.points = 640
save.lastChar = "pyoko"
save.owned["skill/breath"] = true
save.equip.skills = { "breath" }
save.season = { no = e.load("shared/Meta/Season").current(save, now).no, xp = 170 }
s:ask(1, "play", true)

local touch = e.load("shared/View/Touch").create(gui)
hud.layout.resize(w, h)
touch.resize(w, h)
hud.setHow(how)
local api = {
	ask = function() end,
	play = function() end,
	quit = function() end,
	resume = function() end,
	volume = function() end,
	locale = function() end,
	time = function()
		return now
	end,
	topLeft = function()
		return 104
	end,
	topBar = function()
		return 44
	end,
}
hud.setInfo({ left = 104, no = 2 })

local Kit = e.load("shared/View/Kit")
if state == "play" or state == "pause" then
	local world
	for _ = 1, tonumber(process.args[6]) or 900 do
		local ev = s:step()
		world = s.world
		for _, a in world.actors do
			a.isPlayer = a.id == s.people[1].seat
		end
		if s.tick == 1 then
			renderer.reset(world, true)
			renderer.cast(s:roster(), { pay = 10, stunt = 1 })
		end
		renderer.react(world, ev or {})
		s.people[1].last = { x = 0.4, y = -1 }
	end
	renderer.render(world, 1 / 60, w / h)
	local me = List.find(world.actors, function(a)
		return a.isPlayer
	end)
	touch.sync(world, me, how, "👋")
end
local menus = e.load("shared/View/Menus").create(gui, renderer, api)
menus.resize(w, h)
menus.setHow(how)
if state == "ready" or state == "final" then
	local rounds = if state == "final" then 3 else 1
	for _ = 1, rounds do
		repeat
			s:step()
			s.people[1].active += 1
			s.people[1].last = { x = random() - 0.5, y = random() - 0.5 }
		until s.phase ~= "round"
		if _ < rounds then
			repeat
				s:step()
			until s.phase == "round"
		end
	end
	for _, m in s.out do
		if m.to == 1 or not m.to then
			if m.kind == "rest" or m.kind == "final" then
				menus.setNews(m.data)
			elseif m.kind == "round" then
				menus.setRound(m.data)
			end
		end
	end
end
menus.state = if state == "play" then "play" else state
menus.setSave(save)
if tonumber(process.args[6]) and state ~= "play" then
	menus.flip("part", tonumber(process.args[6]))
end
if state ~= "play" and state ~= "pause" then
	for _ = 1, 90 do
		renderer.render(nil, 1 / 60, w / h)
		Kit.step(1 / 60)
		menus.step(1 / 60, 9)
	end
end

local function hex(c)
	return string.format("#%02x%02x%02x", math.round(c.R * 255), math.round(c.G * 255), math.round(c.B * 255))
end
local count = 0
local function walk(o)
	count += 1
	local out = {
		k = o.ClassName,
		n = o.Name,
		x = o.Position.X.Offset + o.Position.X.Scale * 1,
		y = o.Position.Y.Offset,
		w = o.Size.X.Offset,
		h = o.Size.Y.Offset,
		ax = o.AnchorPoint.X,
		ay = o.AnchorPoint.Y,
		r = o.Rotation,
		c = hex(o.BackgroundColor3),
		a = 1 - o.BackgroundTransparency,
		z = o.ZIndex,
		clip = o.ClipsDescendants,
		s = 1,
		kids = {},
	}
	for _, c in o:GetChildren() do
		if c:IsA("UIScale") then
			out.s = c.Scale
		elseif c:IsA("UICorner") then
			out.round = if c.CornerRadius.Scale > 0 then 9999 else c.CornerRadius.Offset
		elseif c:IsA("UIStroke") then
			out.stroke = { c = hex(c.Color), t = c.Thickness, a = 1 - c.Transparency }
		elseif c:IsA("GuiObject") and c.Visible then
			table.insert(out.kids, walk(c))
		end
	end
	if o:IsA("TextLabel") then
		out.text, out.size, out.tc, out.ta = o.Text, o.TextSize, hex(o.TextColor3), 1 - o.TextTransparency
		out.wrap, out.tx, out.ty = o.TextWrapped, o.TextXAlignment.Name, o.TextYAlignment.Name
	elseif o:IsA("ScrollingFrame") then
		out.sy = o.CanvasPosition.Y
	elseif o:IsA("ViewportFrame") then
		local store = Instance.new("Folder")
		for _, p in o:GetChildren() do
			if p:IsA("BasePart") then
				p:Clone().Parent = store
			end
		end
		out.parts = dump(store, true)
	end
	return out
end
local tree = {}
for _, c in gui:GetChildren() do
	if c:IsA("GuiObject") and c.Visible then
		table.insert(tree, walk(c))
	end
end
print("GUIの部品", count)
local dir = process.args[7] or "/tmp/port"
fs.writeFile(dir .. "/gui.json", serde.encode("json", { w = w, h = h, kids = tree }))
fs.writeFile(dir .. "/parts.json", dump(e.workspace))
local p, q = cam.CFrame.Position, cam.CFrame.Position + cam.CFrame.LookVector * 20
fs.writeFile(dir .. "/cam.txt", `{p.X} {p.Y} {p.Z} {q.X} {q.Y} {q.Z} {cam.FieldOfView}`)
