local List = require("./List")
local Config = require("./Config")
local TERRAIN = Config.TERRAIN

local function dist(a, b)
	return List.hypot(a.x - b.x, a.y - b.y)
end

local function clamp(v, lo, hi)
	return math.max(lo, math.min(hi, v))
end

local function angleDiff(a, b)
	return math.atan2(math.sin(a - b), math.cos(a - b))
end

local function norm(x, y)
	local l = List.hypot(x, y)
	return if l > 1e-6 then { x = x / l, y = y / l } else { x = 0, y = 0 }
end

-- 線分 a→b が、pad だけ広げた矩形に最初に当たる位置（0〜1）。当たらなければ nil。
local function segRect(a, b, r, pad)
	if pad == nil then
		pad = 0
	end
	local t0 = 0
	local t1 = 1
	for axis = 0, 1 do
		local p = if axis == 1 then a.y else a.x
		local d = if axis == 1 then b.y - a.y else b.x - a.x
		local lo = (if axis == 1 then r.y else r.x) - pad
		local hi = (if axis == 1 then r.y + r.h else r.x + r.w) + pad
		if math.abs(d) < 1e-9 then
			if p <= lo or p >= hi then
				return nil
			end
			continue
		end
		local u = (lo - p) / d
		local v = (hi - p) / d
		t0 = math.max(t0, math.min(u, v))
		t1 = math.min(t1, math.max(u, v))
		if t0 >= t1 then
			return nil
		end
	end
	return t0
end

local function pathClear(stage, a, b, pad)
	return List.every(stage.obstacles, function(o)
		return segRect(a, b, o, pad) == nil
	end)
end

-- 手が届くか：背の高い障害物だけがさえぎる
local function wallClear(stage, a, b)
	return List.every(stage.obstacles, function(o)
		return not o.tall or segRect(a, b, o) == nil
	end)
end

-- 目に見えるか：背の高い障害物に加えて、茂みも視線を通さない（中にいる者も、その向こうも見えない）
local bushes = setmetatable({}, { __mode = "k" }) -- 毎ステップ何度も使うので、ステージごとに1度だけ選び出す
local function bushesOf(stage)
	local zones = stage.zones
	if not bushes[zones] then
		local list = {}
		for _, z in zones do
			if z.kind == "bush" then
				table.insert(list, List.merge(z, { tall = true }))
			end
		end
		bushes[zones] = list
	end
	return bushes[zones]
end

-- 上がっている最中の噴水も、水の幕で視線をさえぎる（gushing は Terrain の stepStage が更新する）
local function veilsOf(stage)
	return if stage.gushing
		then List.concat(
			bushesOf(stage),
			List.filter(stage.obstacles, function(o)
				return o.jet
			end)
		)
		else bushesOf(stage)
end

local function sightClear(stage, a, b)
	return wallClear(stage, a, b) and List.every(veilsOf(stage), function(o)
		return segRect(a, b, o) == nil
	end)
end

-- 池を矩形で表す。k で小さめに取れる
local function pondsOf(p, k)
	local zones = p.zones
	if k == nil then
		k = 1
	end
	return List.map(
		List.filter(zones or {}, function(z)
			return z.kind == "pond"
		end),
		function(p)
			local x = p.x
			local y = p.y
			local rx = p.rx
			local ry = p.ry
			return { kind = "pond", x = x - rx * k, y = y - ry * k, w = rx * k * 2, h = ry * k * 2 }
		end
	)
end

-- ホー先生が入らない水場。流れるプールも含む（AIのキャラは、流れには平気で入る）
local function watersOf(stage)
	return List.concat(
		pondsOf(stage),
		List.filter(stage.zones or {}, function(z)
			return z.kind == "stream"
		end)
	)
end

local function inRect(p, o, pad)
	if pad == nil then
		pad = 0
	end
	return p.x >= o.x - pad and p.x <= o.x + o.w + pad and p.y >= o.y - pad and p.y <= o.y + o.h + pad
end

-- 障害物の上面の高さ。坂（rise）は場所によって変わる。背の高いものには乗れない
local function topAt(o, x, y)
	if not o.rise then
		return o.top or (if o.tall then math.huge else 18)
	end
	local axis = o.rise.axis
	local from = o.rise.from
	local to = o.rise.to
	local t = if axis == "x" then (x - o.x) / o.w else (y - o.y) / o.h
	return from + (to - from) * clamp(t, 0, 1)
end

local function peakOf(o)
	return if o.rise then math.max(o.rise.from, o.rise.to) else topAt(o)
end

-- 円を障害物と外枠の外へ押し出す。押し出した向き（法線の和）と、当たった障害物を返す。
local function resolveCollision(stage, c, r)
	local nx = 0
	local ny = 0
	local hit = {}
	for _, o in stage.obstacles do
		if c.x < o.x - r or c.x > o.x + o.w + r or c.y < o.y - r or c.y > o.y + o.h + r then
			continue
		end
		local px = clamp(c.x, o.x, o.x + o.w)
		local py = clamp(c.y, o.y, o.y + o.h)
		if o.round then
			-- 丸い遊具
			local ox, oy, R = o.x + o.w / 2, o.y + o.h / 2, o.w / 2
			local l = dist(c, { x = ox, y = oy })
			local k = if l > R then R / l else 1
			px = ox + (c.x - ox) * k
			py = oy + (c.y - oy) * k
		end
		if (c.z or 0) + TERRAIN.stepUp >= topAt(o, px, py) then
			continue -- 上に乗っている、または跳び越えている
		end
		local dx = c.x - px
		local dy = c.y - py
		local d = List.hypot(dx, dy)
		if d >= r then
			continue
		end
		if d > 1e-6 then
			dx /= d
			dy /= d
			c.x = px + dx * r
			c.y = py + dy * r
		else
			-- 中心が内側に入った場合は最も近い辺へ出す
			local gaps = List.sort({
				{ c.x - o.x, -1, 0 },
				{ o.x + o.w - c.x, 1, 0 },
				{ c.y - o.y, 0, -1 },
				{ o.y + o.h - c.y, 0, 1 },
			}, function(p, q)
				return p[1] - q[1]
			end)
			dx, dy = gaps[1][2], gaps[1][3]
			c.x += dx * (gaps[1][1] + r)
			c.y += dy * (gaps[1][1] + r)
		end
		nx += dx
		ny += dy
		table.insert(hit, o)
	end
	local b = stage.bounds
	local x = clamp(c.x, b.x + r, b.x + b.w - r)
	local y = clamp(c.y, b.y + r, b.y + b.h - r)
	nx += math.sign(x - c.x)
	ny += math.sign(y - c.y)
	c.x = x
	c.y = y
	return { x = nx, y = ny, hit = hit }
end

-- 目的地へ直進できなければ、障害物の角を経由する簡易ステアリング。次に向かう点を返す。
-- まず角を1つ経由する道を探し、なければ2つ経由する道まで見る。どちらもなければ、近づける角へ向かう。
local function steerPoint(stage, from, to, r)
	if pathClear(stage, from, to, r - 1) then
		return to
	end
	local b = stage.bounds
	local m = r + 5
	local corners = {}
	for _, o in stage.obstacles do
		for _, x in { o.x - m, o.x + o.w + m } do
			for _, y in { o.y - m, o.y + o.h + m } do
				if x < b.x + r or x > b.x + b.w - r or y < b.y + r or y > b.y + b.h - r then
					continue
				end
				local p = { x = x, y = y }
				table.insert(corners, { p = p, rest = dist(p, to), open = pathClear(stage, p, to, r - 1) })
			end
		end
	end
	local near = List.filter(corners, function(p)
		local p = p.p
		return dist(from, p) >= 6 and pathClear(stage, from, p, r - 1)
	end)
	local best = to
	local bestCost = math.huge
	local function offer(p, cost)
		if cost >= bestCost then
			return
		end
		bestCost = cost
		best = p
	end

	for _, v in near do
		local p = v.p
		local rest = v.rest
		local open = v.open
		if open then
			offer(p, dist(from, p) + rest)
		end
	end
	if best ~= to then
		return best
	end
	local last = List.filter(corners, function(c)
		return c.open
	end)
	for _, v in near do
		local p = v.p
		for _, c in last do
			local cost = dist(from, p) + dist(p, c.p) + c.rest
			if cost < bestCost and pathClear(stage, p, c.p, r - 1) then
				offer(p, cost)
			end
		end
	end
	if best == to then
		for _, v in near do
			local p = v.p
			local rest = v.rest
			offer(p, dist(from, p) + rest)
		end
	end
	return best
end

return {
	dist = dist,
	clamp = clamp,
	angleDiff = angleDiff,
	norm = norm,
	segRect = segRect,
	pathClear = pathClear,
	wallClear = wallClear,
	bushesOf = bushesOf,
	veilsOf = veilsOf,
	sightClear = sightClear,
	pondsOf = pondsOf,
	watersOf = watersOf,
	inRect = inRect,
	topAt = topAt,
	peakOf = peakOf,
	resolveCollision = resolveCollision,
	steerPoint = steerPoint,
}
