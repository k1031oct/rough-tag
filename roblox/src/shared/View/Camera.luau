-- プレイヤーを追う三人称カメラと、ホーム画面用の固定カメラ。
-- 追うのは位置だけ。向きは移動では変わらず、プレイヤーが回したとき（turn）だけ変わる。
-- 向きは角度 yaw で持つ。前方は、ロジックの平面で (cos yaw, sin yaw)。

local FOV = 54
local BACK = 262 -- プレイヤーからの距離
local HEIGHT = 122
local AHEAD = 92 -- 注視点をプレイヤーの前方へずらす量
local BODY = { w = 112, h = 122, mid = 49 } -- 窓に収める広さと、その真ん中の高さ（耳や帽子の先まで入る）
local RIGHT = { x = 0.46, y = 0, w = 0.54, h = 1 } -- 窓の指定がないとき
local MARGIN = 62 -- 柵の外へ出てよい距離
local Scene = require("./Scene")
local U = Scene.U

-- camera: { fov（縦、度）, aspect, position（px）, cf（スタッド） }。実際のカメラへは Renderer が写す
local function createCamera(bounds)
	local camera = { fov = FOV, aspect = 16 / 9, position = Vector3.zero, cf = CFrame.identity }
	local function look(px, py, pz, x, y, z, roll: number?)
		camera.position = Vector3.new(px, py, pz)
		camera.cf = CFrame.lookAt(camera.position * U, Vector3.new(x, y, z) * U) * CFrame.Angles(0, 0, roll or 0)
	end
	local at = { x = 0, z = 0, h = 0 } -- h: 追っている相手の足元の高さ
	local yaw = 0
	local back = BACK
	local snap = true
	local function lens(fov)
		camera.fov = fov
	end

	local function resize(aspect)
		camera.aspect = aspect
	end

	-- 柵の外へ出すぎないよう、壁際では距離を詰める
	local function room(dx, dz)
		local t = 1
		local function limit(p, d, lo, hi)
			if d > 0 then
				t = math.min(t, (hi + MARGIN - p) / d)
			end
			if d < 0 then
				t = math.min(t, (lo - MARGIN - p) / d)
			end
		end

		limit(at.x, dx * BACK, bounds.x, bounds.x + bounds.w)
		limit(at.z, dz * BACK, bounds.y, bounds.y + bounds.h)
		return math.max(0.3, t) * BACK
	end

	-- 場外の相手を追うときは、先の方を見て、場内の奥まで映す
	local function follow(me, dt)
		local ahead = if me.role == "out" then AHEAD * 1.7 else AHEAD
		lens(FOV)
		local k = if snap then 1 else 1 - math.exp(-12 * dt)
		at.x += (me.x - at.x) * k
		at.z += (me.y - at.z) * k
		at.h += ((me.z or 0) * 0.7 - at.h) * (if snap then 1 else 1 - math.exp(-5 * dt)) -- 高さはゆっくり追い、跳ぶたびに画面が揺れないようにする
		local fx, fz = math.cos(yaw), math.sin(yaw)
		back += (room(-fx, -fz) - back) * (if snap then 1 else 1 - math.exp(-6 * dt))
		snap = false
		local near = BACK - back -- 詰めたぶん高くして、足元と前方を見せる
		look(
			at.x - fx * back,
			HEIGHT + near * 0.34 + at.h,
			at.z - fz * back,
			at.x + fx * ahead,
			38 - near * 0.12 + at.h,
			at.z + fz * ahead
		)
	end

	-- 次のコマで、me の背後から target を見る位置へ置き直す
	local function reset(me, target)
		yaw = math.atan2(target.y - me.y, target.x - me.x)
		snap = true
	end

	-- メニュー：低い位置から、(x, z) のキャラの全身を窓いっぱいに収める
	-- box: 画面の中の窓 { x, y, w, h }（0〜1） / lift: 台の高さ
	local function home(x, z, box, lift)
		if box == nil then
			box = RIGHT
		end
		if lift == nil then
			lift = 0
		end
		local fov = 27
		lens(fov)
		local tall = math.max(BODY.h / box.h, BODY.w / (box.w * camera.aspect))
		local distance = tall / (2 * math.tan(fov * math.pi / 360))
		local cx = x - tall * camera.aspect * (box.x + box.w / 2 - 0.5)
		local cy = lift + BODY.mid + tall * (box.y + box.h / 2 - 0.5)
		look(cx, cy + distance * 0.13, z + distance, cx, cy, z)
	end

	-- タイトル画面：全員を画面の右寄りに収め、ゆっくり左右へ流れながら奥行きを見せる
	-- push: 寄る強さ 0〜1 / shake: 揺れ 0〜1 / drift: 流れる位置 -1〜1
	local function title(x, z, arg)
		arg = arg or {}
		local push = arg.push or 0
		local shake = arg.shake or 0
		local drift = arg.drift or 0
		local fov = 30
		lens(fov)
		local narrow = math.min(1, math.max(0, 1.7 - camera.aspect) / 0.3) -- 横が狭いほど導線の幅が目立つ
		local tall = math.max(166, (312 + narrow * 40) / camera.aspect) -- 全員が入るまで引く
		local distance = tall / (2 * math.tan(fov * math.pi / 360)) * (1 - push * 0.1)
		local right = 0.18 + narrow * 0.03
		local cx = x - tall * camera.aspect * right * (1 - push * 0.1) - push * 7
		local jolt = shake * shake * 5
		look(
			cx + drift * 20 + math.sin(shake * 40) * jolt,
			80 - push * 16 + math.cos(shake * 33) * jolt,
			z + distance,
			cx,
			64 - push * 3,
			z,
			push * -0.045
		)
		return distance
	end
	-- 画面の中の位置（0〜1、左上が原点）。p: px の座標
	local function project(p: Vector3)
		local q = camera.cf:PointToObjectSpace(p * U)
		local d = math.max(1e-3, -q.Z) * math.tan(math.rad(camera.fov) / 2)
		return { x = 0.5 + q.X / (2 * d * camera.aspect), y = 0.5 - q.Y / (2 * d), front = q.Z < -0.7 }
	end

	return {
		camera = camera,
		resize = resize,
		follow = follow,
		title = title,
		project = project,
		turn = function(angle)
			yaw += angle
		end,
		reset = reset,
		home = home,
		heading = function()
			return yaw
		end,
	}
end

return {
	createCamera = createCamera,
}
