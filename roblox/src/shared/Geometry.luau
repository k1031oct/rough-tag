-- 平面（x, z）の計算と、校庭の経路探し。Roblox の機能を使わないので、Studio の外でも試験できる。
local Geometry = {}

local CELL = 3 -- 経路探しのマスの大きさ
local CLEARANCE = 1.9 -- 体の半径と少しのゆとり

function Geometry.dist(a, b)
	local dx, dz = a.x - b.x, a.z - b.z
	return math.sqrt(dx * dx + dz * dz)
end

function Geometry.angleDiff(a, b)
	return (a - b + math.pi) % (2 * math.pi) - math.pi
end

-- a から (dx, dz) へ伸ばした線が、pad だけ広げた箱に入る位置（0〜1）。当たらなければ nil
local function hit(a, dx, dz, s, pad)
	local near, far = 0, 1
	for axis = 1, 2 do
		local from = if axis == 1 then a.x - s.x else a.z - s.z
		local d = if axis == 1 then dx else dz
		local half = (if axis == 1 then s.w else s.d) / 2 + pad
		if math.abs(d) < 1e-9 then
			if math.abs(from) >= half then
				return nil
			end
		else
			local t1, t2 = (-half - from) / d, (half - from) / d
			near = math.max(near, math.min(t1, t2))
			far = math.min(far, math.max(t1, t2))
		end
	end
	return if near < far then near else nil
end

function Geometry.sightClear(stage, a, b)
	for _, s in stage.solids do
		if s.blocksView and hit(a, b.x - a.x, b.z - a.z, s, 0) then
			return false
		end
	end
	return true
end

-- angle の向きへ、視線がどこまで届くか（視界の表示用）
function Geometry.sightDistance(stage, a, angle, range)
	local dx, dz = math.cos(angle) * range, math.sin(angle) * range
	local t = 1
	for _, s in stage.solids do
		if s.blocksView then
			t = math.min(t, hit(a, dx, dz, s, 0) or 1)
		end
	end
	for _, wall in { { a.x, dx, stage.halfWidth }, { a.z, dz, stage.halfDepth } } do
		local from, d, half = wall[1], wall[2], wall[3]
		if math.abs(d) > 1e-9 then
			local edge = ((if d > 0 then half else -half) - from) / d
			t = math.clamp(edge, 0, t)
		end
	end
	return t * range
end

function Geometry.walkClear(stage, a, b)
	for _, s in stage.solids do
		if hit(a, b.x - a.x, b.z - a.z, s, CLEARANCE - 0.1) then
			return false
		end
	end
	return true
end

function Geometry.isFree(stage, p, clearance)
	local c = clearance or CLEARANCE
	if math.abs(p.x) > stage.halfWidth - c or math.abs(p.z) > stage.halfDepth - c then
		return false
	end
	for _, s in stage.solids do
		if math.abs(p.x - s.x) < s.w / 2 + c and math.abs(p.z - s.z) < s.d / 2 + c then
			return false
		end
	end
	return true
end

-- 校庭をマスに分けた地図。1度だけ作って使い回す
function Geometry.newNav(stage)
	local nav = {
		stage = stage,
		cols = math.floor(stage.halfWidth * 2 / CELL),
		rows = math.floor(stage.halfDepth * 2 / CELL),
		free = {},
		cells = {}, -- 空いているマスの中心
	}
	for i = 0, nav.cols * nav.rows - 1 do
		local p = Geometry.cellCenter(nav, i)
		nav.free[i] = Geometry.isFree(stage, p)
		if nav.free[i] then
			table.insert(nav.cells, p)
		end
	end
	return nav
end

function Geometry.cellCenter(nav, i)
	return {
		x = (i % nav.cols + 0.5) * CELL - nav.cols * CELL / 2,
		z = (i // nav.cols + 0.5) * CELL - nav.rows * CELL / 2,
	}
end

-- p のマス。ふさがっていれば、一番近い空いたマス
local function cellOf(nav, p)
	local cx = math.clamp(math.floor((p.x + nav.cols * CELL / 2) / CELL), 0, nav.cols - 1)
	local cz = math.clamp(math.floor((p.z + nav.rows * CELL / 2) / CELL), 0, nav.rows - 1)
	local at = cz * nav.cols + cx
	if nav.free[at] then
		return at
	end
	local best, bestDist = at, math.huge
	for i, free in nav.free do
		if free then
			local d = Geometry.dist(p, Geometry.cellCenter(nav, i))
			if d < bestDist then
				best, bestDist = i, d
			end
		end
	end
	return best
end

local STEPS = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 }, { 1, 1 }, { 1, -1 }, { -1, 1 }, { -1, -1 } }

-- from から to へ行くために、次に目指す点。まっすぐ行けるなら to そのもの
function Geometry.steerPoint(nav, from, to)
	if Geometry.walkClear(nav.stage, from, to) then
		return to
	end
	-- to から幅優先で広げ、from のマスに着いたら、たどって戻る
	local start, goal = cellOf(nav, from), cellOf(nav, to)
	local parent = { [goal] = goal }
	local queue, head = { goal }, 1
	while queue[head] and parent[start] == nil do
		local at = queue[head]
		head += 1
		local cx, cz = at % nav.cols, at // nav.cols
		for _, step in STEPS do
			local nx, nz = cx + step[1], cz + step[2]
			if nx >= 0 and nx < nav.cols and nz >= 0 and nz < nav.rows then
				local i = nz * nav.cols + nx
				-- 斜めは、両どなりも空いているときだけ（角をけずらない）
				if nav.free[i] and parent[i] == nil and nav.free[cz * nav.cols + nx] and nav.free[nz * nav.cols + cx] then
					parent[i] = at
					table.insert(queue, i)
				end
			end
		end
	end
	if parent[start] == nil then
		return to
	end
	-- まっすぐ行ける中で、一番先の点を選ぶ
	local at = start
	local best = Geometry.cellCenter(nav, start)
	while at ~= goal do
		at = parent[at]
		local p = Geometry.cellCenter(nav, at)
		if not Geometry.walkClear(nav.stage, from, p) then
			break
		end
		best = p
	end
	return best
end

return Geometry
