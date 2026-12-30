local Engine = require("../lib/engine")
local dump = require("./dump")
local fs = require("@lune/fs")
local process = require("@lune/process")
local e = Engine.new()
local Stages = e.load("shared/Logic/Stages")
local M = e.load("shared/View/StageMesh")
local S = e.load("shared/View/Scene")
local id = process.args[1]
for _, st in Stages.STAGES do
	if st.id == id then
		local s = M.createStage(st, e.workspace)
		for _ = 1, 40 do
			s.update(nil, vector.create(0, 0, 0), 0.1, nil)
		end
		S.flush()
		print(id, st.bounds.x, st.bounds.y, st.bounds.w, st.bounds.h, #e.workspace:GetDescendants())
	end
end
fs.writeFile("/tmp/port/parts.json", dump(e.workspace))
