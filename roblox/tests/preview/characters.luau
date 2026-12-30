local Engine = require("../lib/engine")
local dump = require("./dump")
local fs = require("@lune/fs")
local process = require("@lune/process")
local e = Engine.new()
local C = e.load("shared/View/Characters")
local A = e.load("shared/View/Animate")
local S = e.load("shared/View/Scene")
local mood = process.args[1] or "normal"
local act = if process.args[2] ~= "-" then process.args[2] else nil
local acc = process.args[3] or "none"
for i, id in { "pyoko", "dogu", "tanukeru", "hariki", "puko", "kuroe", "hoo" } do
	local ch = C.createCharacter(id, { skin = "normal", accessory = acc }, e.workspace)
	for _ = 1, 30 do
		A.animate(
			ch,
			{
				x = (i - 4) * 64,
				y = 0,
				z = 0,
				face = { x = 0.15, y = 1 },
				moving = false,
				dashing = false,
				act = act,
				mood = mood,
				oni = i == 4,
				punch = if act == "punch" then 0.6 else 0,
				emote = act == "emote" and "tongue" or nil,
			},
			1 / 30
		)
	end
	S.pose(ch.root)
end
S.flush()
fs.writeFile("/tmp/port/parts.json", dump(e.workspace))
