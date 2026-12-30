-- 実際の描画（Renderer）を代用の画面表示とつないで、1場面を parts.json に書き出す。
-- lune run tests/preview/scene <play|title|home> [ステージ・場所など]
local Engine = require("../lib/engine")
local dump = require("./dump")
local fs = require("@lune/fs")
local process = require("@lune/process")
local e = Engine.new()
local roblox = require("@lune/roblox")
local cam = roblox.Instance.new("Camera")
cam.Parent = e.workspace
e.workspace.CurrentCamera = cam
local kind, id = process.args[1], process.args[2]
local hud = { rays = function() end, draw = function() end, hide = function() end }
local r = e.load("shared/View/Renderer").createRenderer(hud)
local aspect = 16 / 9
if kind == "play" then
	local W = e.load("shared/Logic/World")
	local stages = e.load("shared/Logic/Stages").STAGES
	local w = W.createWorld({ seed = 5, mode = "live", playerId = "pyoko", stage = id and stages[id] or nil })
	r.reset(w, true)
	local t0 = os.clock()
	local n = tonumber(process.args[3]) or 420
	for i = 1, n do
		W.step(w, {}, 1 / 60)
		r.react(w, w.events)
		r.render(w, 1 / 60, aspect)
	end
	print("1コマ(ms)", (os.clock() - t0) / n * 1000)
elseif kind == "title" then
	r.showHero("pyoko", { title = true })
	for _ = 1, tonumber(id) or 60 do
		r.render(nil, 1 / 60, aspect)
	end
else
	r.showHero("pyoko", { place = id, window = { x = 0.31, y = 0.15, w = 0.38, h = 0.8 } })
	for _ = 1, 60 do
		r.render(nil, 1 / 60, aspect)
	end
end
fs.writeFile("/tmp/port/parts.json", dump(e.workspace))
local p, q = cam.CFrame.Position, cam.CFrame.Position + cam.CFrame.LookVector * 20
fs.writeFile("/tmp/port/cam.txt", `{p.X} {p.Y} {p.Z} {q.X} {q.Y} {q.Z} {cam.FieldOfView}`)
