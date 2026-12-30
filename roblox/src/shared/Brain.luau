-- AIの仮の頭。鬼なら一番近い相手を追い、逃げる側なら鬼から遠い所へ逃げる。
local Config = require("./Config")
local Geometry = require("./Geometry")

local B = Config.Brain
local Brain = {}

-- 逃げる先の候補から、鬼から遠く、行く途中で鬼に近づかない点を選ぶ
local function refuge(nav, me, oni, random)
	local best, bestScore
	local now = Geometry.dist(me, oni)
	for _ = 1, 14 do
		local p = nav.cells[math.floor(random() * #nav.cells) + 1]
		local mine = Geometry.dist(me, p)
		if mine > 8 then
			local step = Geometry.steerPoint(nav, me, p)
			local d = math.max(Geometry.dist(me, step), 1e-6)
			local reach = math.min(d, 8)
			local ahead = { x = me.x + (step.x - me.x) / d * reach, z = me.z + (step.z - me.z) / d * reach }
			local score = Geometry.dist(oni, p) - mine * 0.4 + (Geometry.dist(oni, ahead) - now) * 4
			if bestScore == nil or score > bestScore then
				best, bestScore = p, score
			end
		end
	end
	return best or me
end

-- memory: 席ごとに持ち続ける空のテーブル
-- 返り値：次に向かう点（nil なら止まる）、走るか、跳ぶか
function Brain.think(match, nav, id, bodies, memory)
	local slot, me = match.slots[id], bodies[id]
	if me == nil or slot.frozen > 0 or match.phase == "result" then
		memory.goal = nil
		return nil, false, false
	end

	if slot.role == "oni" then
		local target, best
		for _, other in match.slots do
			local body = bodies[other.id]
			local immune = match.noTagBack and match.noTagBack.id == other.id
			if other ~= slot and body and not immune then
				-- 追っている相手を少しひいきして、目移りを防ぐ
				local d = Geometry.dist(me, body) - (if memory.target == other.id then 6 else 0)
				if best == nil or d < best then
					target, best = other.id, d
				end
			end
		end
		memory.target = target
		if target == nil then
			return nil, false, false
		end
		local prey = bodies[target]
		local d = Geometry.dist(me, prey)
		if d < B.pounce and prey.y - me.y > 1.2 then
			return prey, true, true -- 遊具の上の相手
		end
		return Geometry.steerPoint(nav, me, prey), d < B.chaseSprint, false
	end

	local oni = bodies[match:oni().id]
	local d = if oni then Geometry.dist(me, oni) else math.huge
	if d < B.danger then
		-- 近いほど、こまめに逃げ先を選び直す
		memory.hold = (memory.hold or 0) - 1
		if memory.goal == nil or not memory.fleeing or memory.hold <= 0 or Geometry.dist(me, memory.goal) < 3 then
			memory.goal = refuge(nav, me, oni, match.random)
			memory.hold = if d < B.sprint then 2 else 5
		end
		memory.fleeing = true
	elseif memory.goal == nil or memory.fleeing or Geometry.dist(me, memory.goal) < 3 then
		memory.goal = nav.cells[math.floor(match.random() * #nav.cells) + 1] -- ぶらぶら歩く
		memory.fleeing = false
	end
	return Geometry.steerPoint(nav, me, memory.goal), d < B.sprint, false
end

return Brain
