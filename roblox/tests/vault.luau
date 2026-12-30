-- 記録の保存（Vault）と、読み込んだ値の直し方（Profile）の試験。時計と保存先は代用品
local Engine = require("./lib/engine")
local e = Engine.new(nil, { warn = function() end })
local Vault = e.load("shared/Game/Vault")
local Profile = e.load("shared/Meta/Profile")
local function ok(text)
	print("ok   " .. text)
end

local shelf, down, calls = {}, 0, 0
local store = {
	UpdateAsync = function(_, name, change)
		calls += 1
		coroutine.yield(0.2) -- 通信にかかる時間
		if down > 0 then
			down -= 1
			error("503")
		end
		change(shelf[name]) -- 本物と同じく、やり直されることがある
		local new = change(shelf[name])
		if new ~= nil then
			shelf[name] = new
		end
		return new
	end,
}
-- 待ち時間のある処理を、時刻の順に進める
local now, jobs = 0, {}
local function go(fn)
	local t = coroutine.create(fn)
	table.insert(jobs, { at = now, t = t })
end
local function run()
	while #jobs > 0 do
		table.sort(jobs, function(a, b)
			return a.at < b.at
		end)
		local j = table.remove(jobs, 1)
		now = j.at
		local fine, left = coroutine.resume(j.t)
		assert(fine, left)
		if coroutine.status(j.t) ~= "dead" then
			j.at = now + left
			table.insert(jobs, j)
		end
	end
end
local function server(job)
	return Vault.new({ store = store, job = job, wait = coroutine.yield })
end
local A, B = server("a"), server("b")

go(function()
	local save, kept = A:open(1)
	assert(save == nil and kept)
	local s = Profile.clean(save)
	s.points = 120
	A:put(1, s)
	local n = calls
	A:put(1, s)
	assert(calls == n, "変わっていないのに書いた")
	A:put(1, s, true)
	assert(shelf.u1.save.points == 120 and shelf.u1.job == nil)
end)
run()
ok("新しい人の記録を作り、変わったときだけ書き、抜けると印を外す")

-- 前のサーバーの保存が終わる前に、次のサーバーへ入る
local got
go(function()
	local s = Profile.clean((A:open(1)))
	s.points = 300
	coroutine.yield(3)
	A:put(1, s, true)
end)
go(function()
	coroutine.yield(1)
	got = B:open(1)
	assert(got.points == 300, "前のサーバーの保存を待っていない")
end)
run()
assert(got)
ok("急いで入り直しても、前のサーバーの保存を待って、新しい記録を読む")

-- 前のサーバー（B）が落ちて、印が残った
go(function()
	local s, kept = A:open(1)
	assert(kept and s.points == 300)
	B:put(1, { points = 0 })
	B:put(1, { points = 0 }, true)
	assert(shelf.u1.save.points == 300 and shelf.u1.job == "a", "印のないサーバーが書いた")
	A:release(1)
	assert(shelf.u1.save.points == 300 and shelf.u1.job == nil)
end)
run()
ok("落ちたサーバーの印は引き継ぎ、遅れて来た古い保存は受け付けない")

go(function()
	down = 2
	local s, kept = A:open(1)
	assert(kept and s.points == 300, "2回の失敗で諦めた")
	down = 99
	s.points = 310
	A:put(1, s)
	down = 0
	A:put(1, s, true)
	assert(shelf.u1.save.points == 310, "失敗のあとの保存が漏れた")
	down = 99
	local none, bad = B:open(1)
	assert(none == nil and not bad)
	down = 0
	B:put(1, { points = 0 }, true)
	assert(shelf.u1.save.points == 310, "読めなかった人の記録を上書きした")
	shelf.u2 = { format = 99, save = {} }
	local _, new = B:open(2)
	assert(not new and shelf.u2.format == 99, "新しい形の記録に触った")
	local _, off = Vault.new({ job = "c", wait = coroutine.yield }):open(3)
	assert(not off)
end)
run()
ok("一時的な失敗はやり直す。読めなかった記録には書かない。保存できない場所でも遊べる")

-- 自動保存の途中で抜けても、最後の値が残る
go(function()
	local s = Profile.clean((A:open(1)))
	s.points = 400
	go(function()
		A:put(1, s)
	end)
	go(function()
		coroutine.yield(0.05)
		s.points = 500
		A:put(1, s, true)
	end)
end)
run()
assert(shelf.u1.save.points == 500 and shelf.u1.job == nil and not next(A.busy))
ok("自動保存と、抜けるときの保存が重なっても、最後の値が残る")

local bad = Profile.clean({
	points = 0 / 0,
	owned = { ["skill/breath"] = true, x = 1 },
	equip = { skills = { "breath", "legs", 3 }, taunt = 5 },
	season = { no = "x" },
	best = { ["live/pyoko"] = { points = 5, stars = 9 }, y = 2 },
	looks = { pyoko = { skin = "nai", accessory = 4 } },
	lastChar = "dare",
	common = "nai",
	volume = 7,
	lang = "fr",
})
assert(bad.points == 0 and #bad.equip.skills == 1 and bad.season == nil and bad.best["live/pyoko"].stars == 3)
assert(bad.looks.pyoko.skin == "normal" and bad.lastChar == nil and bad.common == "rocket" and bad.volume == 3 and not bad.lang)
assert(Profile.clean("x").points == 0)
ok("おかしな値は、使える形に直す")
