-- BGMの譜面が読めるか、音の出口が動くか
local Engine = require("./lib/engine")
local e = Engine.new()
local M = e.load("shared/View/Music")
for k, s in M.SONGS do
	local a = M.arrange(s)
	print(k, #a.notes, a.steps, a.step * a.steps)
	assert(#string.split(s.chords, " ") * 8 == a.steps, k)
end
