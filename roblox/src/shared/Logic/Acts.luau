-- 犯則に共通する土台：届くかどうか、成功と目撃の数え方、行動不能。
-- 掴む・投げ込む・小物・ギミック・地形のどれもがここを使う（モジュールが互いを読み合わないように分けてある）
local Config = require("./Config")
local Geometry = require("./Geometry")
local List = require("./List")
local Referee = require("./Referee")

local FOULS = Config.FOULS
local TERRAIN = Config.TERRAIN
local TRICKS = Config.TRICKS
local R = Config.TRICK_RULE
local angleDiff = Geometry.angleDiff
local dist = Geometry.dist
local witness = Referee.witness

local function getOni(world)
	return List.find(world.actors, function(a)
		return a.role == "oni"
	end)
end

-- 地中にいる間は、触れることも触れられることもない
local function intangible(a)
	return (a.motion and a.motion.kind) == "burrow"
end

-- 相手をつかんでいる最中の鬼は無防備で、殴れば仲間を助けられる
local function vulnerable(a)
	return a.role ~= "out"
		and (not a.lock or a.lock.kind == "grab")
		and a.guard <= 0
		and not intangible(a)
		and (a.motion and a.motion.kind) ~= "roll"
end

local function enemiesOf(world, a)
	return List.filter(world.actors, function(o)
		return if a.role == "oni" then o.role == "runner" else o.role == "oni"
	end)
end

-- 高さが違いすぎる相手には届かない
local function level(a, b, reach)
	if reach == nil then
		reach = TERRAIN.reach
	end
	return math.abs((a.z or 0) - (b.z or 0)) <= reach
end

local function nearest(a, list, range, reach)
	local best = nil
	local d = range
	for _, o in list do
		local q = dist(a, o)
		if q <= d and level(a, o, reach) then
			d = q
			best = o
		end
	end
	return best
end

local function facing(a, o)
	return math.abs(angleDiff(math.atan2(o.y - a.y, o.x - a.x), math.atan2(a.face.y, a.face.x)))
end

local function taggable(world)
	return List.filter(world.actors, function(a)
		return a.role == "runner"
			and not intangible(a)
			and a.slippery <= 0
			and not (a.id == world.lastOniId and world.noTagBack > 0)
	end)
end

-- 得点する。間隔が空いていなければ何も起きない。上限に達していれば paid が 0 になる
local function award(world, a, kind)
	if (a.trickWait[kind] or 0) > 0 then
		return
	end
	a.trickWait[kind] = R.cooldown
	local paid = math.min(TRICKS[kind], R.max - a.stats.tricks)
	a.stats.tricks += paid
	table.insert(world.events, { type = "trick", id = a.id, kind = kind, paid = paid })
end

-- 評価の元になる成功数を1つ増やす。評価に数えない犯則（あがき）は増やさない
local function tally(world, foul, key)
	if not FOULS[foul.kind].unscored then
		List.find(world.actors, function(a)
			return a.id == foul.by
		end).stats[key] += 1
	end
end

-- 行為が終わり、効果も出ていて、一度も見られていなければ「目撃ゼロ成功」
local function credit(world, foul)
	if not foul.hit or not foul.done or foul.seen or foul.credited then
		return
	end
	foul.credited = true
	tally(world, foul, "unseenFouls")
	if foul.trick then
		award(
			world,
			List.find(world.actors, function(a)
				return a.id == foul.by
			end),
			foul.trick
		)
	end
	table.insert(world.events, { type = "unseen", id = foul.by })
end

-- 効果が出た。1回の犯則につき成功は1度だけ数える
local function succeed(world, foul, target)
	table.insert(world.events, { type = "hit", kind = foul.kind, id = foul.by, targetId = target and target.id or nil })
	if foul.hit then
		return
	end
	foul.hit = true
	tally(world, foul, "fouls")
	credit(world, foul)
end

local function finishFoul(world, foul)
	foul.done = true
	credit(world, foul)
end

-- その場で終わる犯則の締め
local function instant(world, a, foul)
	witness(world, a, foul)
	finishFoul(world, foul)
end

local function stopMotion(world, a)
	local m = a.motion
	a.motion = nil
	if m and m.foul then
		finishFoul(world, m.foul)
	end
end

local function disable(world, target, kind, left)
	stopMotion(world, target)
	target.lock = { kind = kind, left = left }
end

-- 物が当たって、一瞬よろける。つかみ合いの最中・倒れている・起き上がった直後の相手には効かない
-- （投げ物で、捕獲を止めたり、起き上がれないようにしたりはできない）
local function stagger(world, target, foul, time)
	if target.lock or not vulnerable(target) then
		return false
	end
	disable(world, target, "stiff", time)
	succeed(world, foul, target)
	return true
end

-- 味方に当てられた逃走者は、次のラウンドで仕返しに来る。仕返しを果たせば気が済む
local function resent(a, target)
	if target.role == a.role then
		target.nextGrudge = a.id
	end
	if a.grudge == target.id then
		a.grudge = nil
	end
end

-- 捕獲がロケットダッシュによるものなら成功に数える
local function creditCapture(world, oni, target)
	if (oni.motion and oni.motion.kind) == "rocket" then
		succeed(world, oni.motion.foul, target)
	end
end

return {
	getOni = getOni,
	intangible = intangible,
	vulnerable = vulnerable,
	enemiesOf = enemiesOf,
	level = level,
	nearest = nearest,
	facing = facing,
	taggable = taggable,
	award = award,
	succeed = succeed,
	finishFoul = finishFoul,
	instant = instant,
	stopMotion = stopMotion,
	disable = disable,
	stagger = stagger,
	resent = resent,
	creditCapture = creditCapture,
}
