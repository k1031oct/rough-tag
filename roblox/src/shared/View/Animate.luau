local List = require("../Logic/List")
-- ロジックの状態から毎フレームの姿勢を作る（骨格や収録済みの動きは使わない）。
local Config = require("../Logic/Config")
local FOULS = Config.FOULS
local Emotes = require("./Emotes")
local EMOTE_POSES = Emotes.EMOTE_POSES
local Jelly = require("./Jelly")
local bump = Jelly.bump
local pull = Jelly.pull
local sink = Jelly.sink
local slump = Jelly.slump
local spring = Jelly.spring
local weight = Jelly.weight
local windup = Jelly.windup
local Scene = require("./Scene")
local Persona = require("./Persona")
local PERSONA = Persona.PERSONA

local limbs

local sin = math.sin
local cos = math.cos
local abs = math.abs
local min = math.min
local max = math.max
local PI = math.pi
local atan2 = math.atan2
local exp = math.exp
local function ease(from, to, rate, dt)
	return from + (to - from) * (1 - exp(-rate * dt))
end

local function turn(from, to, rate, dt)
	return from + atan2(sin(to - from), cos(to - from)) * (1 - exp(-rate * dt))
end

-- 溜めの姿：動作の前に、一瞬だけ反対へ引く
local COCKED = {
	punch = { lean = -0.34, armX = { 1.5, -0.7 }, roll = -0.2, squash = 0.86 },
	reach = { lean = -0.34, armX = { 1.5, -0.7 }, squash = 0.86 },
	slide = { lean = -0.3, squash = 0.78 },
	rocket = { lean = -0.4, squash = 0.76 },
	dive = { lean = -0.2, squash = 0.7 },
	jump = { squash = 0.7, armX = { 0.9, 0.9 } },
	hurl = { lean = -0.5, squash = 0.84 },
	seize = { lean = -0.28, squash = 0.86, armX = { 0.8, 0.8 } },
	sand = { lean = 0.24, legX = { 0.9, 0 }, squash = 0.86 },
	kick = { lean = 0.24, legX = { 0.9, 0 }, squash = 0.86 },
}
-- この姿になった瞬間に、体へ加わる衝撃（正の値で沈み、負の値で伸びる）
local SHOCK = {
	stun = 0.34,
	shoved = -0.2,
	flung = -0.2,
	held = 0.3,
	stiff = 0.12,
	jump = -0.16,
	vaulted = -0.3,
	penalty = 0.3,
	win = -0.12,
}
local AIRY = List.set({ "jump", "vaulted", "dive", "emerge" })

-- 着地や衝突の瞬間に外から呼ぶ。体が沈んで、弾んで戻る
local function jolt(ch, power)
	return bump(limbs(ch).squash, power)
end

function limbs(ch)
	if ch.jelly == nil then
		ch.jelly = { weight = spring(), squash = spring(), lean = spring(), roll = spring(), headX = spring(), headZ = spring() }
	end
	return ch.jelly
end

-- 数値でも [右, 左] でも、片方の値を返す（i は 0 か 1）
local function half(v, i)
	return if type(v) == "table" then v[i + 1] else v
end

local QUICK = List.set({ "slide", "slide2", "punch", "reach", "roll", "dive", "rocket", "sand", "kick", "hurl" })

-- 半透明にする（壁すり抜け中）。戻すときは元の不透明に直す
local function ghost(ch, on)
	if ch.ghost == on or ch.ghost == nil and not on then
		return
	end
	ch.ghost = on
	Scene.eachPart(ch.root, function(part)
		if part.Transparency < 1 then
			part.Transparency = if on then 0.6 else 0
		end
	end)
end

-- face: 向き（ロジックの平面）, act: 犯則の種類 または stiff|stun|fall|penalty|count|out|win|lose|emerge|emote
-- emote: act が emote のときの種類（emotes.js）
-- glare: にらむ（タイトル画面）
-- idle: ホーム画面の待機（息づかいを大きくし、体と腕を揺らす）
-- punch: グローブの伸び（1→0）, reach: グローブの届く距離, wobble: ふらつき中か, mood: 表情
local function animate(ch, arg, dt)
	local x = arg.x
	local y = arg.y
	local z = if arg.z == nil then 0 else arg.z
	local face = arg.face
	local moving = arg.moving
	local dashing = arg.dashing
	local act = arg.act
	local punch = if arg.punch == nil then 0 else arg.punch
	local reach = if arg.reach == nil then 62 else arg.reach
	local oni = if arg.oni == nil then false else arg.oni
	local wobble = if arg.wobble == nil then false else arg.wobble
	local idle = if arg.idle == nil then false else arg.idle
	local mood = if arg.mood == nil then "normal" else arg.mood
	local emote = if arg.emote == nil then nil else arg.emote
	ch.t += dt
	local t = ch.t
	if act == "slide2" then
		act = "slide"
	end
	if act == "sprint" then
		act = nil
	end
	Scene.set(ch.root.position, x, z, y)
	ch.root.visible = act ~= "burrow"
	ghost(ch, act == "phase")
	local yaw = atan2(face.x, face.y)
	ch.yaw = if QUICK[act] then turn(ch.yaw, yaw, 40, dt) else turn(ch.yaw, yaw, 13, dt)
	ch.speed = ease(ch.speed, if moving then (if dashing then 1.5 else 1) else 0, 12, dt)
	local own = PERSONA[ch.id] -- ホー先生にはない
	ch.stride += dt * (10.5 + ch.speed * 5.5) * min(1, ch.speed + 0.001) * (own and own.rate or 1)
	local s = ch.speed
	local swing = sin(ch.stride)
	local j = limbs(ch)
	local lag = weight(j.weight, if moving then (if dashing then 1.5 else 1) else 0, dt)
	local beaten = act == "out" or act == "lose"
	local down = act == "fall" or act == "penalty" or act == "stun" or beaten
	if act ~= ch.last then
		if SHOCK[act] then
			bump(j.squash, SHOCK[act])
		elseif AIRY[ch.last] then
			bump(j.squash, 0.26) -- 宙から戻った
		end
		ch.since = 0
		ch.last = act
	end
	ch.since = (ch.since or 0) + dt
	-- 目標の姿勢
	local p = {
		tip = 0,
		lift = 0,
		shift = 0, -- 全身の倒れ・高さ・前後のずらし
		lean = s * 0.16 + (if dashing then 0.16 else 0),
		roll = swing * 0.2 * min(1, s),
		bob = abs(cos(ch.stride)) * 4 * min(1, s),
		squash = 1 + sin(t * 1.7) * 0.03 * (1 - min(1, s)) + (abs(cos(ch.stride)) - 0.5) * 0.09 * min(1, s),
		-- 立ち止まると、ゆっくり船をこぐ
		headX = -s * 0.08 + max(0, sin(t * 0.9)) * 0.12 * (1 - min(1, s)),
		headZ = -swing * 0.14 * min(1, s) + sin(t * 0.7) * 0.06 * (1 - min(1, s)),
		armX = { swing * 0.95 * min(1, s), -swing * 0.95 * min(1, s) },
		armZ = 0.24 + s * 0.3,
		legX = { -swing * 0.95 * min(1, s), swing * 0.95 * min(1, s) },
	}
	if idle and not act then
		p.squash = 1 + sin(t * 1.7) * 0.04
		p.roll = sin(t * 0.85) * 0.06
		p.headX = max(0, sin(t * 0.85)) * 0.16
		p.headZ = sin(t * 0.85 + 0.6) * 0.12
		p.armX = { sin(t * 0.85) * 0.12, -sin(t * 0.85) * 0.12 }
		p.armZ = 0.26 + sin(t * 1.7) * 0.06
	end
	if own and not act then
		local c = { t = t, s = min(1, s), fast = dashing, swing = swing, step = ch.stride }
		if s < 0.98 and mood ~= "scared" and not wobble then
			local base = table.clone(p)
			own.idle(p, c)
			if s > 0.02 then
				for _, k in { "lean", "bob", "squash", "headX", "headZ", "roll" } do
					p[k] = base[k] + (p[k] - base[k]) * (1 - min(1, s * 3))
				end
			end
		end
		if s > 0.02 then
			own.walk(p, c)
		end
	end
	if not act then
		-- 走ると、頭と腕が足から遅れて左右に振れる。走り出しと停止では、体が置いていかれる
		local k = min(1, s) * (own and own.flop or 0.5)
		local late = sin(ch.stride - 1)
		p.roll += swing * 0.1 * k
		p.headZ += late * 0.24 * k
		p.headX += abs(late) * 0.14 * k + lag * 0.5
		p.armX = List.map0(p.armX, function(a, i)
			return a + (if i ~= 0 then -1 else 1) * late * 0.5 * k - lag * 1.7
		end)
		p.armZ = List.map({ 0, 1 }, function(i)
			return half(p.armZ, i) + max(0, (if i ~= 0 then -1 else 1) * late) * 0.55 * k + abs(lag) * 0.7
		end)
		p.lean += lag
		p.squash -= abs(lag) * 0.16
	end
	if act == "slide" then
		-- 足から低く滑る
		p.tip = -1.02
		p.lift = 3
		p.shift = 22
		p.lean = 0
		p.roll = 0
		p.bob = 0
		p.headX = 0.62
		p.headZ = 0
		p.armX = { 0.5, -2.2 }
		p.armZ = 0.8
		p.legX = { -0.55, -0.1 }
		p.squash = 1
	elseif act == "punch" or act == "reach" or act == "stiff" then
		local k = if act == "stiff" then 0.4 else 1
		p.lean = 0.3 * k + (if act == "stiff" then 0.12 else 0)
		p.armX = { -1.35 * k, 0.7 }
		p.headX = -0.2
	elseif act == "stun" then
		-- 骨が抜けたように、ぐにゃっと座り込む。頭だけが遅れて回る
		local k = slump(ch.since)
		p.lift = -8 * k
		p.bob = 0
		p.lean = 0.1 * k + sin(t * 4) * 0.12
		p.roll = cos(t * 4) * 0.22
		p.headX = 0.08 * k + sin(t * 4 - 1.2) * 0.22
		p.headZ = cos(t * 4 - 1.2) * 0.44
		p.armX = { 0.25 + sin(t * 4) * 0.2, 0.25 - sin(t * 4) * 0.2 }
		p.armZ = 0.75 - 0.5 * k
		p.legX = { -1.25 * k, -1.05 * k }
		p.squash = 1 - 0.2 * k
	elseif act == "shoved" or act == "flung" then
		-- 殴られて吹っ飛ぶ。手足は置いていかれる
		local k = min(1, ch.since / 0.34)
		p.tip = -0.8 * sin(k * PI) - 0.12
		p.lift = sin(k * PI) * 26
		p.bob = 0
		p.lean = -0.25
		p.roll = sin(t * 13) * 0.16
		p.headX = 0.5
		p.headZ = sin(t * 13) * 0.3
		p.armX = { -1.7, -1.5 }
		p.armZ = 0.8
		p.legX = { -1.3, -1 }
		p.squash = 1.14
	elseif act == "fall" then
		-- あおむけに転ぶ。着地で一度弾む
		local hop = max(0, sin(min(1, ch.since / 0.38) * PI)) * 15
		p.tip = -1.5
		p.lift = 11 + hop
		p.shift = 30
		p.lean = 0
		p.roll = sin(t * 7) * 0.05
		p.headX = 0.12
		p.armX = { -0.4, -0.4 }
		p.armZ = 1.5
		p.legX = { -0.5 + sin(t * 9) * 0.16, -0.5 - sin(t * 9) * 0.16 }
	elseif own and beaten then
		own.lose(p, { t = t })
	elseif own and act == "win" then
		own.win(p, { t = t })
	elseif act == "emote" then
		EMOTE_POSES[emote].pose(p, { t = t })
	elseif act == "glare" then
		-- 悪だくみ：背中を丸めて、上目づかいでにらむ
		p.lean = 0.2
		p.headX = 0.04
		p.headZ = sin(t * 3) * 0.05
		p.bob = 0
		p.roll = 0
		p.armX = { -0.75, -0.75 }
		p.armZ = -0.12 + sin(t * 9) * 0.06
		p.squash = 0.95 + sin(t * 9) * 0.015
	elseif act == "emerge" then
		-- 土の中から、両手を上げて飛び出す
		local k = min(1, ch.since / 0.5)
		p.lift = sin(k * PI) * 34
		p.bob = 0
		p.roll = 0
		p.lean = -0.1
		p.headX = -0.3
		p.spin = k * PI * 2
		p.armX = { -0.3, -0.3 }
		p.armZ = 2.2
		p.legX = { 0.4, -0.4 }
		p.squash = 1.16 - k * 0.16
	elseif act == "penalty" then
		-- しょんぼり座り込む
		p.lift = -6
		p.lean = 0.12
		p.headX = 0.38
		p.headZ = sin(t * 2) * 0.08
		p.armX = { -0.3, -0.3 }
		p.armZ = 0.25
		p.legX = { -1.35, -1.35 }
		p.squash = 0.94
	elseif act == "count" then
		-- 鬼になって気合いをためる
		p.bob = abs(sin(t * 8)) * 6
		p.armX = { -2.6, -2.6 }
		p.armZ = 0.5
		p.squash = 1 + sin(t * 16) * 0.05
	elseif act == "dive" then
		-- 前のめりに滑空する
		p.tip = 1.05
		p.lift = 16 + sin(min(1, ch.since / FOULS.dive.time) * PI) * 62
		p.shift = -14
		p.lean = 0
		p.roll = 0
		p.bob = 0
		p.headX = -0.7
		p.armX = { 0, 0 }
		p.armZ = 1.5 + sin(t * 30) * 0.12
		p.legX = { 0.7, 0.7 }
	elseif act == "rocket" then
		-- 頭から突っ込む
		p.lean = 0.75
		p.headX = -0.55
		p.armX = { 1.5, 1.5 }
		p.armZ = 0.35
		p.legX = { sin(t * 45) * 1.1, -sin(t * 45) * 1.1 }
		p.squash = 0.96
	elseif act == "phase" then
		-- 両手を前に出して、すうっと抜ける
		p.lift = 7
		p.lean = 0.25
		p.roll = sin(t * 14) * 0.1
		p.armX = { -1.5, -1.5 }
		p.armZ = 0.2
		p.legX = { 0.4, 0.4 }
		p.bob = 0
	elseif act == "jump" then
		-- 手足をひらいて、ぽよんと跳ぶ
		p.bob = 0
		p.roll = 0
		p.headX = -0.12
		p.armX = { -0.4, -0.4 }
		p.armZ = 1.5
		p.legX = { 0.5, -0.4 }
		p.squash = 1.1
	elseif act == "climb" then
		-- 両手で交互につかんで登る
		p.bob = 0
		p.lean = -0.1
		p.roll = sin(t * 11) * 0.12
		p.headX = -0.4
		p.armX = { -2.5 + sin(t * 11) * 0.5, -2.5 - sin(t * 11) * 0.5 }
		p.armZ = 0.25
		p.legX = { -0.6 - sin(t * 11) * 0.5, -0.6 + sin(t * 11) * 0.5 }
	elseif act == "chute" then
		-- 座って滑り降りる
		p.tip = -0.5
		p.lift = 1
		p.shift = 6
		p.lean = 0
		p.roll = sin(t * 9) * 0.06
		p.bob = 0
		p.headX = 0.3
		p.armX = { -2.7, -2.7 }
		p.armZ = 0.7
		p.legX = { -1, -1 }
	elseif act == "skid" then
		-- 足を取られて、のけぞる
		p.tip = -0.45
		p.lean = 0
		p.roll = sin(t * 22) * 0.25
		p.bob = 0
		p.armX = { sin(t * 34) * 2, -sin(t * 34) * 2 }
		p.armZ = 1.2
		p.legX = { -0.9, -0.5 }
	elseif act == "vaulted" then
		-- 踏切板：体を丸めて高く跳ぶ
		local k = min(1, ch.since / 0.5)
		p.bob = 0
		p.roll = 0
		p.lean = 0.5 * sin(k * PI)
		p.headX = 0.2
		p.armX = { -2.6, -2.6 }
		p.armZ = 0.5
		p.legX = { -1.2 * sin(k * PI), -1.2 * sin(k * PI) }
		p.squash = 1.06
	elseif own and act == "held" then
		-- もがき方もキャラごと
		own.held(p, { t = t })
	elseif act == "held" then
		-- じたばたもがく
		p.lift = 3
		p.roll = sin(t * 26) * 0.2
		p.lean = sin(t * 19) * 0.12
		p.headZ = sin(t * 23) * 0.22
		p.armX = { -1.6 + sin(t * 31) * 0.9, -1.6 - sin(t * 31) * 0.9 }
		p.armZ = 0.9
		p.legX = { sin(t * 34) * 0.8, -sin(t * 34) * 0.8 }
		p.squash = 1 + sin(t * 28) * 0.06
	elseif act == "grab" then
		-- 両手でがっちりつかむ
		p.lean = 0.32
		p.roll = sin(t * 26) * 0.06
		p.headX = -0.2
		p.armX = { -1.5, -1.5 }
		p.armZ = 0.05
	elseif act == "hurl" then
		-- 振りかぶって放り投げる
		p.lean = 0.6
		p.headX = -0.35
		p.armX = { -2.7, -2.7 }
		p.armZ = 0.2
		p.legX = { 0.7, -0.5 }
		p.squash = 1.08
	elseif act == "seize" then
		-- 両手を伸ばして飛びつく
		p.lean = 0.42
		p.headX = -0.25
		p.armX = { -1.6, -1.6 }
		p.armZ = 0.3
	elseif act == "sand" or act == "kick" then
		-- 片足をけり上げる
		p.lean = -0.3
		p.armX = { 0.7, -0.6 }
		p.armZ = 0.9
		p.legX = { -1.6, 0.25 }
	elseif act == "decoy" then
		-- 印を結んで、どろん
		p.lean = 0.04
		p.bob = sin(min(1, ch.since / 0.5) * PI) * 16
		p.headX = 0.1
		p.armX = { -1.65, -1.4 }
		p.armZ = -0.38
		p.legX = { 0.3, 0.3 }
		p.squash = 1.08
	elseif act == "cloud" then
		-- くるりとしっぽを向けて、お尻をふる
		p.spin = PI
		p.lean = 0.55
		p.headX = -0.5
		p.headY = 0.7
		p.roll = sin(t * 26) * 0.16
		p.armX = { -0.9, -0.9 }
		p.armZ = 0.3
		p.tailX = -0.35
		p.tailZ = sin(t * 26) * 0.4
		p.squash = 0.9
	elseif act == "trap" then
		-- しゃがんで置く
		p.lift = -4
		p.lean = 0.45
		p.squash = 0.8
		p.armX = { -0.9, -0.9 }
		p.armZ = 0.3
	elseif act == "lure" then
		-- 口に手を当てて呼ぶ
		p.lean = -0.12
		p.headX = -0.25
		p.armX = { -2.3, -2.3 }
		p.armZ = 0.05
		p.squash = 1.06
	end
	if wobble and not act then
		-- 足元がふらつく
		p.roll += sin(t * 6) * 0.3
		p.headZ += cos(t * 6) * 0.25
	end
	if COCKED[act] then
		local k = windup(ch.since)
		for key, to in COCKED[act] do
			p[key] = if List.isArray(to)
				then List.map0(to, function(v, i)
					return half(p[key], i) * (1 - k) + v * k
				end)
				else p[key] * (1 - k) + to * k
		end
	end
	local dent = sink(j.squash, dt)
	local r = if act == "slide" or act == "fall" then 22 else 16
	if act == "roll" then
		-- 丸まって前転する。回転の中心を体の真ん中に置く
		local spin = ch.since * 17
		local h = 30
		ch.pose.rotation.x = spin
		Scene.set(ch.pose.position, 0, h - 6 - h * cos(spin), -h * sin(spin))
		p.lean = 0.5
		p.headX = 0.7
		p.headZ = 0
		p.roll = 0
		p.bob = 0
		p.armX = { -1.2, -1.2 }
		p.armZ = 0
		p.legX = { -1.5, -1.5 }
		p.squash = 0.82
	else
		if ch.pose.rotation.x > PI then
			ch.pose.rotation.x = 0 -- 前転の残りを巻き戻さない
		end
		ch.pose.rotation.x = ease(ch.pose.rotation.x, p.tip, r, dt)
		ch.pose.position.y = ease(ch.pose.position.y, p.lift, 26, dt)
		ch.pose.position.z = ease(ch.pose.position.z, p.shift, 20, dt)
	end
	ch.body.position.y = ease(ch.body.position.y, p.bob, 30, dt)
	-- 体と頭はばねで動かす。頭の方が重く、遅れて揺れ残る
	local snap = if QUICK[act] then 34 else 19
	ch.body.rotation.x = pull(j.lean, p.lean, snap, 0.5, dt)
	ch.body.rotation.z = pull(j.roll, p.roll, snap, 0.5, dt)
	local bw, bh, bd = table.unpack(ch.build)
	local tall = max(0.5, p.squash - dent)
	Scene.set(ch.body.scale, bw / math.sqrt(tall), bh * tall, bd / math.sqrt(tall))
	ch.spin = turn(ch.spin, p.spin or 0, 18, dt)
	ch.root.rotation.y = ch.yaw + ch.spin
	ch.head.rotation.x = pull(j.headX, p.headX - 0.1, 17, 0.36, dt) + dent * 0.7
	ch.head.rotation.y = ease(ch.head.rotation.y, p.headY or 0, 9, dt)
	ch.head.rotation.z = pull(j.headZ, p.headZ, 17, 0.36, dt)
	List.forEach(ch.arms, function(a, i)
		local side = if i ~= 0 then -1 else 1
		a.rotation.x = ease(a.rotation.x, p.armX[i + 1], 24, dt)
		a.rotation.z =
			ease(a.rotation.z, side * (half(p.armZ, i) + (if ch.wings then 0.3 + abs(swing) * 0.5 * min(1, s) else 0)), 18, dt)
		if ch.wings then
			-- 飛ぶときは翼を大きく広げる
			ch.span =
				ease(ch.span or 1, if act == "dive" then 2.1 else if act == "jump" or act == "vaulted" then 1.45 else 1, 16, dt)
			Scene.set(a.scale, ch.limb, ch.limb * ch.span, ch.limb * (1 + (ch.span - 1) * 0.7))
		end
		ch.legs[i + 1].rotation.x = ease(ch.legs[i + 1].rotation.x, p.legX[i + 1], 24, dt)
	end)
	-- 耳・しっぽ・スカーフは遅れてついてくる
	ch.lag = ease(ch.lag, s + (if act == "slide" then 1 else 0), 7, dt)
	List.forEach(ch.ears, function(e, i)
		local side = if i ~= 0 then -1 else 1
		e.rotation.x = -ch.lag * 0.55 + sin(ch.stride * 2) * 0.12 * min(1, s) + (if down then -0.5 else 0)
		e.rotation.z = -side * (ch.earSpread + (if down then 0.5 else 0) + sin(t * 1.7 + i) * 0.03)
	end)
	if ch.tail then
		Scene.set(
			ch.tail.rotation,
			ch.lag * 0.16 + (p.tailX or 0),
			sin(t * 3 + ch.stride * 0.5) * (0.16 + 0.16 * min(1, s)),
			p.tailZ or 0
		)
		ch.puff = ease(ch.puff or 1, if act == "cloud" then 1.5 else 1, 14, dt)
		Scene.setAll(ch.tail.scale, ch.puff)
	end
	if ch.urchin then
		-- ハリ玉：転がる間だけ、全身を針の玉が包む
		ch.bristle = ease(ch.bristle or 0, if act == "roll" then 1 else 0, 22, dt)
		ch.urchin.visible = ch.bristle > 0.05
		Scene.setAll(ch.urchin.scale, max(0.01, ch.bristle))
	end
	if ch.cape then
		Scene.set(
			ch.cape.rotation,
			-1.05 + ch.lag * 0.85 + sin(t * 11) * 0.13 * min(1, s),
			sin(t * 7) * 0.2 * min(1, s) + 0.25,
			0
		)
	end
	ch.setMood(if down and not beaten or wobble or act == "shoved" or act == "flung" or act == "skid" then "dizzy" else mood)
	ch.horns.visible = oni
	ch.glove.visible = punch > 0
	if punch > 0 then
		local k = sin(min(1, (1 - punch) * 1.5) * PI)
		Scene.set(ch.glove.scale, 0.85 + k * 0.25, 0.85 + k * 0.25, 0.35 + k * (reach / 52 - 0.35))
	end
	ch.stars.visible = down and not beaten
	if down then
		local top = if act == "fall" then 32 else if act == "penalty" then 54 else if act == "stun" then 50 else 62
		local back = if act == "fall" then -10 else 0
		List.forEach(ch.stars.children, function(m, i)
			local a = t * 4.2 + i * PI / 2
			Scene.set(m.position, cos(a) * 21, top + sin(a * 2) * 3, back + sin(a) * 21)
			Scene.set(m.rotation, -0.5, -ch.yaw, t * 3)
		end)
	end
end

return {
	jolt = jolt,
	animate = animate,
}
