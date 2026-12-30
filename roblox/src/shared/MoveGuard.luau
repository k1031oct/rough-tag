-- 人の体は、本人の端末が動かした結果がサーバーに届く（Roblox の標準の仕組み）。
-- そのままだと瞬間移動や速度の改造が通るので、出せる速さの範囲かをサーバーが確かめる。
local Config = require("./Config")
local Geometry = require("./Geometry")

local G = Config.Guard
local MoveGuard = {}

-- 位置を (x, y, z) に置き直す。サーバーが体を動かしたときにも呼ぶ
function MoveGuard.reset(p)
	return { x = p.x, y = p.y, z = p.z, elapsed = 0, budget = 0, wait = G.grace }
end

-- speed: 今出せる速さ。戻すべきなら false（呼び手が state の位置へ戻す）
function MoveGuard.step(state, p, speed, stage, dt)
	state.wait -= dt
	state.elapsed += dt
	state.budget += speed * dt
	if state.wait > 0 or state.elapsed < G.window then
		return true
	end
	local outside = math.abs(p.x) > stage.halfWidth + 1 or math.abs(p.z) > stage.halfDepth + 1
	if outside or p.y > G.maxHeight or p.y < -3 or Geometry.dist(state, p) > state.budget * G.tolerance + G.slack then
		return false
	end
	state.x, state.y, state.z = p.x, p.y, p.z
	state.elapsed, state.budget = 0, 0
	return true
end

return MoveGuard
