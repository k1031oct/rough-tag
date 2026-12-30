local List = require("../Logic/List")
-- ホー先生の視界の形を求める。ロジックの canSee と同じ条件（距離・角度・背の高い障害物）で光線を切る。
local Config = require("../Logic/Config")
local REFEREE = Config.REFEREE
local Geometry = require("../Logic/Geometry")
local angleDiff = Geometry.angleDiff
local segRect = Geometry.segRect
local veilsOf = Geometry.veilsOf

local cast

local STEPS = 20
local EPS = 1e-4

-- 視線をさえぎるもの：背の高い障害物、茂み、上がっている噴水
local function blockers(world)
	return List.concat(
		List.filter(world.stage.obstacles, function(o)
			return o.tall
		end),
		veilsOf(world.stage)
	)
end

-- 視界の外周の点を角度順に返す。障害物の角の前後にも光線を足し、輪郭がずれないようにする。
local function viewOutline(world)
	local h = world.referee
	local half = REFEREE.viewHalfAngle
	local offsets = {}
	for i = 0, STEPS do
		table.insert(offsets, i / STEPS * 2 * half - half)
	end
	local b = world.stage.bounds
	local function corners(r)
		return { { r.x, r.y }, { r.x + r.w, r.y }, { r.x, r.y + r.h }, { r.x + r.w, r.y + r.h } }
	end

	for _, r in List.concat({ b }, blockers(world)) do
		for _, v in corners(r) do
			local x = v[1]
			local y = v[2]
			local d = angleDiff(math.atan2(y - h.y, x - h.x), h.view)
			for _, e in { d - EPS, d + EPS } do
				if math.abs(e) < half then
					table.insert(offsets, e)
				end
			end
		end
	end
	return List.map(
		List.sort(offsets, function(p, q)
			return p - q
		end),
		function(o)
			return cast(world, h.view + o)
		end
	)
end

function cast(world, angle)
	local h = world.referee
	local dx = math.cos(angle) * REFEREE.viewRange
	local dy = math.sin(angle) * REFEREE.viewRange
	local b = world.stage.bounds
	local t = 1
	if dx > 0 then
		t = math.min(t, (b.x + b.w - h.x) / dx)
	end
	if dx < 0 then
		t = math.min(t, (b.x - h.x) / dx)
	end
	if dy > 0 then
		t = math.min(t, (b.y + b.h - h.y) / dy)
	end
	if dy < 0 then
		t = math.min(t, (b.y - h.y) / dy)
	end
	local far = { x = h.x + dx, y = h.y + dy }
	for _, o in blockers(world) do
		t = math.min(t, segRect(h, far, o) or 1)
	end
	return { x = h.x + dx * t, y = h.y + dy * t }
end

-- 一直線に並んだ途中の点を省く（部品の数を減らす）
local function slim(pts)
	local out = { pts[1] }
	for i = 2, #pts - 1 do
		local a, p, q = out[#out], pts[i], pts[i + 1]
		local l = math.max(0.01, List.hypot(q.x - a.x, q.y - a.y))
		local off = math.abs((q.x - a.x) * (a.y - p.y) - (a.x - p.x) * (q.y - a.y)) / l
		if off > 0.6 then
			table.insert(out, p)
		end
	end
	table.insert(out, pts[#pts])
	return out
end

return { viewOutline = viewOutline, slim = slim }
