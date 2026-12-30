-- ホー先生の最小形：決まった道を歩き、首を振り、だれが視界にいるかを答える。
local Config = require("./Config")
local Geometry = require("./Geometry")

local O = Config.Owl
local Owl = {}
Owl.__index = Owl

function Owl.new(stage)
	local first = stage.patrol[1]
	return setmetatable({
		stage = stage,
		x = first.x,
		z = first.z,
		waypoint = 2,
		heading = 0, -- 歩く向き（ラジアン。+x が 0、+z が π/2）
		view = 0, -- 見ている向き
		clock = 0,
	}, Owl)
end

function Owl:step(dt)
	self.clock += dt
	local goal = self.stage.patrol[self.waypoint]
	local d = Geometry.dist(self, goal)
	local move = math.min(d, O.speed * dt)
	if d > 1e-6 then
		self.heading = math.atan2(goal.z - self.z, goal.x - self.x)
		self.x += (goal.x - self.x) / d * move
		self.z += (goal.z - self.z) / d * move
	end
	if d - move < 0.01 then
		self.waypoint = self.waypoint % #self.stage.patrol + 1
	end
	-- 視線は進む向きを中心に、一定のリズムで行き来する
	local want = self.heading + math.sin(self.clock * O.scanFreq) * O.scanSwing
	local turn = O.turnRate * dt
	self.view = Geometry.angleDiff(self.view + math.clamp(Geometry.angleDiff(want, self.view), -turn, turn), 0)
end

function Owl:canSee(p)
	local d = Geometry.dist(self, p)
	if d > O.viewRange then
		return false
	end
	if d > 0.5 and math.abs(Geometry.angleDiff(math.atan2(p.z - self.z, p.x - self.x), self.view)) > O.viewHalfAngle then
		return false
	end
	return Geometry.sightClear(self.stage, self, p)
end

return Owl
