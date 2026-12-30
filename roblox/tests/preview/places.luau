local Engine = require("../lib/engine")
local dump = require("./dump")
local fs = require("@lune/fs")
local process = require("@lune/process")
local e = Engine.new()
local id = process.args[1]
local S = e.load("shared/View/Scene")
if id == "props" then
	local w = e.load("shared/Logic/World").createWorld({ seed = 3, mode = "live" })
	w.clock = 1.2
	table.insert(w.traps, { x = 0, y = 0, z = 0, arm = 0, owner = "dogu" })
	table.insert(w.clouds, { x = 110, y = 0, z = 0, left = 1.5 })
	table.insert(w.props, { x = 200, y = 0, left = 1, dir = { x = 1, y = 0.4 } })
	for i, a in w.actors do
		a.holding = nil
		if i == 1 then
			a.x, a.y, a.motion = 280, 0, { kind = "burrow" }
			a.face = { x = 1, y = 0.3 }
		end
	end
	table.insert(w.trinkets, { owner = "a", id = 1, x = -80, y = 0, z = 0 })
	local P = e.load("shared/View/Props").createProps(e.workspace)
	P.wave(0, -60, 200)
	P.update(w, 0.4, function()
		return "crown"
	end)
	P.flush()
	local F = e.load("shared/View/Effects").createEffects(e.workspace)
	F.burst(-140, 0)
	F.dust(-60, 40)
	F.chips(60, 30, "confetti", 20)
	F.splash(-200, 0, "leaf")
	F.update(0.12)
	w.referee.x, w.referee.y, w.referee.view = -100, 150, -0.6
	w.stage = {
		bounds = { x = -300, y = -200, w = 700, h = 500 },
		obstacles = { { x = 20, y = 60, w = 40, h = 40, tall = true } },
		zones = {},
	}
	e.load("shared/View/ConeView").createCone(e.workspace).update(w)
else
	e.load("shared/View/Places").createPlaces(e.workspace).show(id, { x = 0, z = 0 })
	local C = e.load("shared/View/Characters")
	local ch = C.createCharacter("pyoko", { skin = "normal", accessory = "none" }, e.workspace)
	ch.root.position.y = if id == "podium" then 20 else 0
	S.pose(ch.root)
end
S.flush()
fs.writeFile("/tmp/port/parts.json", dump(e.workspace))
