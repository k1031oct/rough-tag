-- 試合の正本。6つの席、ラウンドの進行、鬼の交代、捕獲、スタミナを持つ。
-- Roblox の機能を使わない。体の位置は外（サーバー）から渡してもらい、起きたことは events で返す。
local Config = require("./Config")
local Geometry = require("./Geometry")

local Match = {}
Match.__index = Match

-- random: 0以上1未満を返す関数
function Match.new(stage, random)
	local self = setmetatable({
		stage = stage,
		random = random,
		phase = "result", -- countdown（開始前）→ playing → result → countdown …
		left = 0,
		round = 0,
		slots = {},
		waiting = {}, -- 満員のあいだに来た人。先頭から席に着く
		lastStarter = nil, -- 前のラウンドで最初に鬼だった席
		noTagBack = nil, -- { id, left } 交代直後に、新しい鬼が触れられない相手
		events = {},
	}, Match)
	for id = 1, Config.SLOTS do
		self.slots[id] = {
			id = id,
			userId = nil, -- nil なら AI
			name = nil,
			role = "runner",
			frozen = 0,
			stamina = Config.Move.staminaMax,
			exhausted = false,
			wantsRun = false,
			running = false,
			idle = 0, -- 鬼の人が動いていない時間
			autopilot = false, -- 人の席を、AI が代わりに動かしている
			catches = 0,
			caught = 0,
		}
	end
	self:startRound()
	return self
end

function Match:emit(event)
	table.insert(self.events, event)
end

function Match:oni()
	for _, slot in self.slots do
		if slot.role == "oni" then
			return slot
		end
	end
	error("鬼がいない")
end

-- 満員なら false（空くまで待つ）
function Match:join(userId, name)
	local seat
	for _, slot in self.slots do
		-- 来てすぐ鬼にならないよう、逃げている AI の席を優先する
		if slot.userId == nil and (seat == nil or (seat.role == "oni" and slot.role ~= "oni")) then
			seat = slot
		end
	end
	if seat == nil then
		table.insert(self.waiting, { userId = userId, name = name })
		return false
	end
	seat.userId, seat.name = userId, name
	seat.idle, seat.autopilot = 0, false
	seat.wantsRun = false
	seat.stamina, seat.exhausted = Config.Move.staminaMax, false
	seat.catches, seat.caught = 0, 0
	if seat.role == "oni" then
		seat.frozen = math.max(seat.frozen, Config.Tag.freeze)
	end
	self:emit({ type = "seat", id = seat.id })
	return true
end

function Match:leave(userId)
	for i, person in self.waiting do
		if person.userId == userId then
			table.remove(self.waiting, i)
			return
		end
	end
	for _, slot in self.slots do
		if slot.userId == userId then
			slot.userId, slot.name = nil, nil
			slot.idle, slot.autopilot = 0, false
			slot.wantsRun = false
			slot.catches, slot.caught = 0, 0
			local nextUp = table.remove(self.waiting, 1)
			if nextUp then
				self:join(nextUp.userId, nextUp.name)
			else
				self:emit({ type = "seat", id = slot.id })
			end
			return
		end
	end
end

function Match:setAutopilot(slot, on)
	slot.idle = 0
	if slot.autopilot ~= on then
		slot.autopilot = on
		slot.wantsRun = false
		self:emit({ type = "autopilot", id = slot.id })
	end
end

-- 本人が何か操作した
function Match:wake(userId)
	for _, slot in self.slots do
		if slot.userId == userId then
			self:setAutopilot(slot, false)
		end
	end
end

function Match:setWantsRun(userId, wantsRun)
	if wantsRun then
		self:wake(userId)
	end
	for _, slot in self.slots do
		if slot.userId == userId then
			slot.wantsRun = wantsRun
		end
	end
end

function Match:startRound()
	self.round += 1
	self.phase = "countdown"
	self.left = Config.Round.countdown
	self.noTagBack = nil

	-- 同じ席が、続けて最初の鬼にならないようにする
	local candidates = {}
	for _, slot in self.slots do
		if slot.id ~= self.lastStarter then
			table.insert(candidates, slot.id)
		end
	end
	local starter = candidates[math.floor(self.random() * #candidates) + 1]
	self.lastStarter = starter

	-- 鬼は1番目の開始位置、ほかは残りをまぜて配る
	local places = {}
	for i = 2, #self.stage.spawns do
		table.insert(places, math.floor(self.random() * (#places + 1)) + 1, self.stage.spawns[i])
	end
	local spawns = {}
	for _, slot in self.slots do
		slot.role = if slot.id == starter then "oni" else "runner"
		slot.frozen = if slot.role == "oni" then Config.Round.countdown else 0
		slot.stamina, slot.exhausted = Config.Move.staminaMax, false
		slot.catches, slot.caught = 0, 0
		slot.idle = 0
		spawns[slot.id] = if slot.role == "oni" then self.stage.spawns[1] else table.remove(places)
	end
	self:emit({ type = "roundStart", round = self.round, oni = starter, spawns = spawns })
end

-- 今出せる速さ
function Match:speedOf(slot)
	if slot.frozen > 0 then
		return 0
	end
	local speed = if slot.running then Config.Move.run else Config.Move.walk
	return if slot.role == "oni" then speed * Config.Move.oniMul else speed
end

local function stepStamina(slot, moving, dt)
	local M = Config.Move
	slot.running = slot.wantsRun and moving and not slot.exhausted and slot.frozen <= 0
	if slot.running then
		slot.stamina = math.max(0, slot.stamina - M.runCost * dt)
		if slot.stamina <= 0 then
			slot.exhausted = true
			slot.running = false
		end
	else
		slot.stamina = math.min(M.staminaMax, slot.stamina + (if moving then M.regenMove else M.regenIdle) * dt)
		if slot.stamina >= M.exhaustedUntil then
			slot.exhausted = false
		end
	end
end

-- 鬼が触れている相手のうち、一番近い者
function Match:touched(oni, bodies)
	local from = bodies[oni.id]
	local best, bestDist
	for _, slot in self.slots do
		local body = bodies[slot.id]
		local immune = self.noTagBack and self.noTagBack.id == slot.id
		if slot ~= oni and body and from and not immune then
			local d = Geometry.dist(from, body)
			if d <= Config.Tag.range and math.abs(from.y - body.y) <= Config.Tag.height and (bestDist == nil or d < bestDist) then
				best, bestDist = slot, d
			end
		end
	end
	return best
end

-- bodies[席] = { x, y, z, moving }。体がまだない席は nil。起きたことの一覧を返す
function Match:step(dt, bodies)
	for _, slot in self.slots do
		slot.frozen = math.max(0, slot.frozen - dt)
		local body = bodies[slot.id]
		stepStamina(slot, body ~= nil and body.moving, dt)
	end
	if self.noTagBack then
		self.noTagBack.left -= dt
		if self.noTagBack.left <= 0 then
			self.noTagBack = nil
		end
	end

	self.left -= dt
	if self.phase == "playing" and self.left > 0 then
		local oni = self:oni()
		local target = if oni.frozen <= 0 then self:touched(oni, bodies) else nil
		if target then
			oni.role, target.role = "runner", "oni"
			oni.catches += 1
			target.caught += 1
			target.frozen = Config.Tag.freeze
			target.idle = 0
			self.noTagBack = { id = oni.id, left = Config.Tag.noTagBack }
			self:emit({ type = "tag", by = oni.id, id = target.id })
			self:setAutopilot(oni, false) -- 逃げる側に戻ったら、体を返す
		elseif oni.userId and not oni.autopilot and oni.frozen <= 0 then
			local body = bodies[oni.id]
			oni.idle = if body and body.moving then 0 else oni.idle + dt
			if oni.idle >= Config.Tag.idle then
				self:setAutopilot(oni, true)
			end
		end
	elseif self.left <= 0 then
		if self.phase == "countdown" then
			self.phase = "playing"
			self.left += Config.Round.time
			self:emit({ type = "go" })
		elseif self.phase == "playing" then
			self.phase = "result"
			self.left += Config.Round.result
			self:emit({ type = "roundEnd", round = self.round, oni = self:oni().id })
			self:setAutopilot(self:oni(), false)
		else
			self:startRound()
		end
	end

	local events = self.events
	self.events = {}
	return events
end

return Match
