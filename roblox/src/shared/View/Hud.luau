-- 3D画面の上に重ねる2D表示：ゲージ、残り時間、名札、吹き出し（元の hud.js）。
-- 部品は最初に作っておき、毎コマ、位置と中身だけを直す。
local Config = require("../Logic/Config")
local Fouls = require("../Logic/Fouls")
local Hints = require("./Hints")
local Kit = require("./Kit")
local List = require("../Logic/List")
local Referee = require("../Logic/Referee")
local Shop = require("../Meta/Shop")
local Strings = require("../Meta/Strings")
local Terrain = require("../Logic/Terrain")

local FOULS, SPEC, STRUGGLE = Config.FOULS, Config.SPEC, Config.STRUGGLE
local slotKind, canFoul = Fouls.slotKind, Fouls.canFoul
local INK = Kit.INK

-- 犯則のキー：共通犯則（左クリック・右クリック・Q）と固有（E）、あおり（F）、掴む（G）
local KEYS = { { "L", "Z" }, { "R", "X" }, { "Q" } }
local COLORS = { special = "#2f6fb0", taunt = "#7a45b0", seize = "#c26a1c" }

-- 犯則の準備状況。ボタン（タッチ）と画面下の札（PC）で共用する
local function foulState(world, me, slot)
	local kind = slotKind(world, me, slot)
	if kind == "pickup" then
		return { kind = kind, wait = 0, tired = false, ready = canFoul(world, me, slot) } -- 反則ではなく、待ち時間もない
	end
	return {
		kind = kind,
		wait = if kind == "slide2"
				or kind == "hurl"
				or kind == "pitch"
			then 0
			else math.clamp((me.cooldown[slot] or 0) / FOULS[kind].cooldown, 0, 1),
		tired = me.stamina < FOULS[kind].stamina,
		ready = canFoul(world, me, slot),
	}
end

local Hud = { foulState = foulState }

-- 頭の上に出す札を、使い回しながら並べる
local function pool(make)
	local list, used = {}, 0
	return {
		start = function()
			used = 0
		end,
		next = function()
			used += 1
			if not list[used] then
				list[used] = make()
			end
			local o = list[used]
			o.frame.Visible = true
			return o
		end,
		finish = function()
			for i = used + 1, #list do
				list[i].frame.Visible = false
			end
		end,
	}
end
local function put(f, x: number, y: number)
	f.Position = UDim2.fromOffset(x, y)
end
local function say(label, str: string)
	if label.Text ~= str then
		label.Text = str
	end
end
local function paint(label, color: any)
	local c = Kit.color(color)
	if label.TextColor3 ~= c then
		label.TextColor3 = c
	end
end

function Hud.create(gui)
	local at = Kit.layout(gui, { w = 960, h = 540, min = 0.62, max = 1.6, name = "Hud" })
	local root = at.root
	local how = "mouse" -- 最後に使った操作
	local info = { no = 1, left = 0 } -- Roblox のボタンが左上にあるので、その分だけ左の道具を下げる
	local clock = 0

	-- ---- 集中線
	local rays = {}
	local rayBox = Kit.box(root, 0, 0, { w = 1, h = 1, z = 0, name = "Rays" })
	rayBox.Visible = false
	local function drawRays(k: number, p, time: number)
		rayBox.Visible = k > 0.01 and p ~= nil
		if not rayBox.Visible then
			return
		end
		local W, H = at.W, at.H
		local q = at.point(p)
		local far = math.sqrt(W * W + H * H)
		local step = math.floor(time * 12) -- コマ送りのように、ときどき形を変える
		local function rough(i)
			local v = math.sin(i * 127.1 + step * 31.7) * 43758.5
			return v - math.floor(v)
		end
		for i = 0, 63 do
			local a = i / 64 * math.pi * 2 + rough(i) * 0.07
			local near = 1.25 - k * (0.3 + rough(i + 99) * 0.2)
			local wide = 0.008 + rough(i + 7) * 0.02
			local c, s = math.cos(a), math.sin(a)
			local from = List.hypot(near * W * 0.5 * c, near * H * 0.62 * s)
			for j = 1, 3 do -- だんだん太くなる3本で、とがった線に見せる
				local n = i * 3 + j
				local f = rays[n]
				if not f then
					f = Kit.box(rayBox, 0, 0, { w = 1, h = 1, color = if i % 5 == 0 then "#d8343f" else INK, ax = 0.5, ay = 0.5 })
					rays[n] = f
				end
				local r0 = from + (far - from) * (j - 1) / 3
				local r1 = from + (far - from) * j / 3
				local mid = (r0 + r1) / 2
				put(f, q.x + c * mid, q.y + s * mid)
				f.Size = UDim2.fromOffset(math.max(1, r1 - r0), 2 * wide * far * (j - 0.55) / 3)
				f.Rotation = math.deg(a)
			end
		end
	end

	local play = Kit.box(root, 0, 0, { w = 1, h = 1, name = "Play" })

	-- ---- 名札など
	local function makePill()
		local f = Kit.box(play, 0, 0, { w = 40, h = 20, color = "#e02f3c", ax = 0.5, ay = 0.5, round = 7 })
		Kit.stroke(f, "#ffffff", 1.5, true)
		local t = Kit.text(f, "", 0, 0, { w = 40, h = 20, size = 13, color = "#ffffff", align = "center" })
		return { frame = f, label = t }
	end
	local pills = pool(makePill)
	local function pill(x: number, y: number, str: string, color)
		local o = pills.next()
		local w = Kit.measure(str, 13) + 14
		o.frame.Size = UDim2.fromOffset(w, 20)
		o.label.Size = o.frame.Size
		o.frame.BackgroundColor3 = Kit.color(color)
		say(o.label, str)
		put(o.frame, x, y)
	end
	local bars = pool(function()
		local f = Kit.box(play, 0, 0, { w = 34, h = 6, color = INK })
		return { frame = f, fill = Kit.box(f, 1, 1, { w = 32, h = 4, color = "#ffc93d" }) }
	end)
	local marks = pool(function()
		return {
			frame = Kit.text(
				play,
				"!",
				0,
				0,
				{ w = 40, h = 34, ax = 0.5, ay = 0.5, size = 28, color = "#ff5a45", align = "center", edge = "#ffffff" }
			),
		}
	end)
	local floatPool = pool(function()
		local t =
			Kit.text(play, "", 0, 0, { w = 400, h = 24, ax = 0.5, ay = 0.5, size = 19, align = "center", edge = INK, z = 3 })
		return { frame = t, edge = t:FindFirstChildOfClass("UIStroke") }
	end)
	local bubblePool = pool(function()
		local f = Kit.box(play, 0, 0, { w = 40, h = 28, color = "#ffffff", ax = 0.5, ay = 0.5, round = 10, z = 4 })
		Kit.stroke(f, INK, 2, true)
		return { frame = f, label = Kit.text(f, "", 0, 0, { w = 40, h = 28, size = 14, align = "center" }) }
	end)
	-- 画面外の相手の方向：とがった矢印を縦の帯で作る（先は x = 1.25、後ろはくぼむ）
	local arrowPool = pool(function()
		local f = Kit.box(play, 0, 0, { w = 60, h = 60, ax = 0.5, ay = 0.5, z = 5 })
		local fills = {}
		for _, layer in { { 3, "#ffffff" }, { 0, "#e02f3c" } } do
			local grow = layer[1]
			for i = 0, 13 do
				local x = -0.7 + 1.95 * (i + 0.5) / 14
				local half = (1.25 - x) / 1.95
				local notch = if x < -0.3 then (-0.3 - x) / 0.4 else 0
				for _, k in if notch > 0 then { -1, 1 } else { 0 } do
					local tall = half - notch
					local w = 1.95 / 14 * 14 + 0.8
					local b = Kit.box(f, 30 + x * 14, 30 + k * (notch + tall / 2) * 14, {
						w = w + grow * 1.4,
						h = (if k == 0 then half * 2 else tall) * 14 + grow * 2,
						ax = 0.5,
						ay = 0.5,
						color = layer[2],
						z = if grow > 0 then 1 else 2,
					})
					if grow == 0 then
						table.insert(fills, b)
					end
				end
			end
		end
		local scale = Instance.new("UIScale")
		scale.Parent = f
		return { frame = f, fills = fills, scale = scale }
	end)

	-- ---- ゲージと残り時間
	local function gauge()
		local f = Kit.box(play, 0, 0, { w = 214, h = 50 })
		Kit.slab(f, 0, 26, 214, 24, INK, 6)
		Kit.slab(f, 4, 30, 206, 16, "#554a61", 4)
		local bar = Kit.slab(f, 4, 30, 206, 16, "#5fd18a", 4)
		local label = Kit.text(f, "", 6, 8, { w = 200, h = 20, size = 16, color = "#ffffff", edge = INK })
		return { frame = f, bar = bar, label = label }
	end
	local stamina, infamy = gauge(), gauge()
	Kit.slab(infamy.frame, 4 + 206 * SPEC.markAt / SPEC.infamyMax - 1, 30, 3, 16, "#ffffff", 4, 3)
	local timer = Kit.box(play, 0, 30, { w = 92, h = 50, ax = 0.5, ay = 0.5, turn = -2 })
	local timerSlab = Kit.slab(timer, 0, 0, 92, 50, INK, 6)
	local timerText = Kit.text(timer, "", 0, 0, { w = 92, h = 52, size = 42, color = "#ffffff", align = "center", z = 2 })
	local timerZoom = Instance.new("UIScale")
	timerZoom.Parent = timer
	local function line(size, color, w)
		return Kit.text(
			play,
			"",
			0,
			0,
			{ w = w or 700, h = size * 1.4, ax = 0.5, ay = 0.5, size = size, color = color, align = "center", edge = INK, z = 6 }
		)
	end
	local round = line(15, "#ffffff", 300)
	local warn = line(18, "#ffe14d", 300)
	warn.AnchorPoint = Vector2.new(1, 0.5)
	warn.TextXAlignment = Enum.TextXAlignment.Right
	local hide = line(18, "#ffe9a8")
	local head = line(30, "#ffffff")
	local count = line(66, "#ffe14d", 200)
	local shout = line(40, "#ffe14d")
	local under = line(16, "#ffffff")
	local auto = line(18, "#ffe14d")

	-- あがき：動く印が明るい帯に入った瞬間を狙う
	local struggle = Kit.box(play, 0, 0, { w = 350, h = 34, color = INK, ax = 0.5, z = 7 })
	Kit.box(struggle, 5, 5, { w = 340, h = 24, color = "#554a61" })
	Kit.box(struggle, 5, 5, { w = STRUGGLE.deaf / STRUGGLE.time * 340, h = 24, color = "#3d3449", z = 2 })
	local zone = Kit.box(struggle, 5, 5, { w = 10, h = 24, color = "#5fd18a", z = 3 })
	local needle = Kit.box(struggle, 5, -4, { w = 8, h = 42, color = "#ffe14d", z = 4 })
	-- 掴まれている：連打すると早く抜けられる
	local mash = Kit.box(play, 0, 0, { w = 270, h = 26, color = INK, ax = 0.5, z = 7 })
	local mashBar = Kit.box(mash, 5, 5, { w = 260, h = 16, color = "#ff9c5a" })

	-- ---- 画面下の技：大きなキーの札と、その下の名前だけ。待ち時間は、札が下から色づいて分かる
	local CAP = 42
	local chips = {}
	local function chipAt(slot: string)
		local c = chips[slot]
		if c then
			return c
		end
		local f = Kit.box(play, 0, 0, { w = 126, h = 70, ax = 0.5 })
		local cap = Kit.box(f, 63, CAP, { w = CAP, h = CAP, ax = 0.5, ay = 1 })
		local zoom = Instance.new("UIScale")
		zoom.Parent = cap
		local edge = Kit.slab(cap, -3, -3, CAP + 6, CAP + 6, INK, 4)
		local back = Kit.slab(cap, 0, 0, CAP, CAP, "#554a61", 3)
		local color = COLORS[slot] or "#d8343f"
		-- 下から色づく分は、横の帯を下から順に出す
		local fill = Kit.slab(cap, 0, 0, CAP, CAP, color, 3, 2)
		local rows = fill.frame:GetChildren()
		table.sort(rows, function(a: any, b: any)
			return a.Position.Y.Offset > b.Position.Y.Offset
		end)
		local key = Kit.text(cap, "", 0, 0, { w = CAP, h = CAP, size = 23, color = "#ffffff", align = "center", z = 4 })
		-- マウスの絵。押す側のボタンを塗る
		local mouse = Kit.box(cap, CAP / 2, CAP / 2, { w = 19, h = 27, color = "#ffffff", ax = 0.5, ay = 0.5, round = 9, z = 4 })
		local press = Kit.box(mouse, 2, 2, { w = 7, h = 10, color = INK, round = 4 })
		Kit.box(mouse, 9, 2, { w = 1, h = 10, color = INK })
		local name = Kit.text(f, "", 0, 50, { w = 126, h = 18, size = 13, color = "#ffffff", align = "center", edge = INK })
		c = {
			frame = f,
			zoom = zoom,
			edge = edge,
			back = back,
			rows = rows,
			shown = #rows,
			key = key,
			mouse = mouse,
			press = press,
			name = name,
		}
		chips[slot] = c
		return c
	end
	local function chip(x: number, key: string, world, me, slot: string, hot: boolean)
		local c = chipAt(slot)
		local f = foulState(world, me, slot)
		c.frame.Visible = true
		put(c.frame, x, at.H - 70)
		local lit = hot and f.ready
		c.zoom.Scale = if lit then 1.1 + math.sin(clock * 11) * 0.04 else 1 -- 今が使いどき
		c.edge.paint(if lit then "#ffe14d" else INK)
		local n = if f.wait > 0 then math.floor(#c.rows * (1 - f.wait)) else #c.rows
		if n ~= c.shown then
			c.shown = n
			for i, r in c.rows do
				r.Visible = i <= n
			end
		end
		local click = key == "L" or key == "R"
		c.mouse.Visible, c.key.Visible = click, not click
		if click then
			c.press.Position = UDim2.fromOffset(if key == "L" then 2 else 10, 2)
		else
			say(c.key, key)
		end
		c.key.TextTransparency = if f.ready then 0 else 0.3
		c.name.TextTransparency = c.key.TextTransparency
		say(c.name, Strings.foulName(f.kind))
		paint(c.name, if f.tired then "#ff9c8f" elseif lit then "#ffe14d" else "#ffffff")
	end

	-- ---- 操作の案内：札の並びの外側、下の両隅に小さく
	local hintBox = Kit.box(play, 0, 0, { w = 1, h = 1, name = "Hints" })
	local hinted = nil
	local function hints()
		local key = `{how}/{math.floor(at.W)}/{math.floor(at.H)}/{Strings.LANG}`
		if hinted == key then
			return
		end
		hinted = key
		for _, c in hintBox:GetChildren() do
			c:Destroy()
		end
		local rows = Hints.play(how)
		local size = if how == "touch" then math.max(11, 10 / at.scale) else 11
		local half = math.ceil(#rows / 2)
		local T = Strings.T
		for i, r in rows do
			local names = List.map(r[1], function(k)
				return T.hintKeys[k] or k
			end)
			local wide = 3
			for _, n in names do
				wide += Kit.measure(n, size) + 13
			end
			local what = T.hints[r[2]]
			wide += Kit.measure(what, size)
			local x, y
			if how == "touch" then
				x, y = (at.W - 100 / at.scale) / 2 - wide / 2, at.H - size - (#rows - i) * size * 1.7
			elseif i <= half then
				x, y = 14, at.H - 14 - (half - i) * 20
			else
				x, y = at.W - 14 - wide, at.H - 14 - (#rows - i) * 20
			end
			for _, n in names do
				local w = Kit.measure(n, size) + 10
				Kit.slab(hintBox, x, y - size * 0.73, w, size * 1.46, INK, 2)
				Kit.text(
					hintBox,
					n,
					x,
					y - size * 0.73,
					{ w = w, h = size * 1.46, size = size, color = "#ffffff", align = "center", z = 2 }
				)
				x += w + 3
			end
			Kit.text(
				hintBox,
				what,
				x + 3,
				y - size * 0.73,
				{ w = 200, h = size * 1.46, size = size, color = "#ffffff", edge = INK }
			)
		end
	end

	-- 画面外の相手の方向：画面の縁に矢印を出す。hot なら大きく点滅させる
	local arrows = {}
	local function pointer(p, b, label: string, color, hot: boolean?)
		local W, H = at.W, at.H
		local l, r, t, bt = 30, W - 30, 92, H - 92
		if p.front and p.x > 0 and p.x < W and p.y > 44 and p.y < H then
			return
		end
		local d = math.max(1e-6, List.hypot(b.x, b.y))
		local dx, dy = b.x / d, -b.y / d
		local cx, cy = (l + r) / 2, (t + bt) / 2
		local k = math.min((r - l) / 2 / math.max(1e-6, math.abs(dx)), (bt - t) / 2 / math.max(1e-6, math.abs(dy)))
		local x, y = cx + dx * k, cy + dy * k
		for _, q in arrows do
			if List.hypot(q.x - x, q.y - y) < 46 then -- 重なったら縁に沿ってずらす
				if math.abs(x - cx) > (r - l) / 2 - 1 then
					y += if y > cy then -48 else 48
				else
					x += if x > cx then -60 else 60
				end
				break
			end
		end
		-- タッチのスティックとボタンに重ならないよう、下の両端では上へ逃がす
		if how == "touch" and (x < 170 / at.scale or x > W - 260 / at.scale) then
			y = math.min(y, H - 240 / at.scale)
		end
		table.insert(arrows, { x = x, y = y })
		local size = if hot then 19 + math.sin(clock * 14) * 3 else 14
		local o = arrowPool.next()
		put(o.frame, x, y)
		o.frame.Rotation = math.deg(math.atan2(dy, dx))
		o.scale.Scale = size / 14
		local c = Kit.color(color)
		if o.fills[1].BackgroundColor3 ~= c then
			for _, f in o.fills do
				f.BackgroundColor3 = c
			end
		end
		local wide = 24 + utf8.len(label) * 5
		pill(math.clamp(x - dx * (size + wide * 0.8), wide, math.max(wide, W - wide)), y - dy * (size + 16), label, color)
	end

	local api = {}
	api.layout = at
	function api.setHow(next: string)
		how = next
	end
	-- info: { no = 何ラウンド目, left = 左上に空ける幅（実際の画素）, solo = 観戦中の案内, auto = AI が代わっているか }
	function api.setInfo(next)
		info = List.merge(info, next)
	end
	api.rays = drawRays
	function api.hide()
		play.Visible = false
	end

	-- seen: 追って映している相手。本人が席にいないときは鬼
	function api.draw(world, seen, project, bearing, o)
		play.Visible = true
		clock += 1 / 60
		local T = Strings.T
		local W, H = at.W, at.H
		local me = seen.isPlayer and seen or nil
		local function spot(id, h)
			return at.point(project(id, h))
		end
		pills.start()
		bars.start()
		marks.start()
		floatPool.start()
		bubblePool.start()
		arrowPool.start()
		arrows = {}
		for _, a in world.actors do
			local p = spot(a.id, 76)
			if not p.front then
				continue
			end
			if a.role == "oni" and not a.isPlayer then
				pill(p.x, p.y - 8, T.it, "#e02f3c")
			end
			if a.infamy > 0 and not a.isPlayer then
				local f = spot(a.id, 0)
				local b = bars.next()
				put(b.frame, f.x - 17, f.y + 12)
				b.fill.Size = UDim2.fromOffset(32 * a.infamy / SPEC.infamyMax, 4)
				b.fill.BackgroundColor3 = Kit.color(if a.infamy >= SPEC.markAt then "#ff5a45" else "#ffc93d")
			end
			if world.referee.markedId == a.id then
				put(marks.next().frame, p.x + 30, p.y + 14)
			end
		end
		for _, f in o.floats do
			local p = spot(f.id, 86)
			if p.front then
				local t = floatPool.next()
				say(t.frame, f.str)
				paint(t.frame, f.color)
				local fade = 1 - math.min(1, (1 - f.age / f.life) * 2)
				t.frame.TextTransparency, t.edge.Transparency = fade, fade
				put(t.frame, p.x, p.y - 14 - f.age * 26 - (f.lift or 0))
			end
		end
		for id, b in o.bubbles do
			local p = spot(id, 80)
			if p.front then
				local q = bubblePool.next()
				local w = Kit.measure(b.text, 14) + 20
				q.frame.Size = UDim2.fromOffset(w, 28)
				q.label.Size = q.frame.Size
				say(q.label, b.text)
				put(q.frame, math.clamp(p.x, w / 2 + 6, math.max(w / 2 + 6, W - w / 2 - 6)), math.max(64, p.y - 30))
			end
		end

		-- 画面の外にいる鬼（自分が鬼なら一番近い逃走者）とホー先生の方向
		local watched = me ~= nil and Referee.canSee(world, me)
		pointer(spot("hoo", 40), bearing("hoo"), T.hoo, if watched then "#c98a00" else "#2f6b4f", watched)
		if me and me.role == "oni" then
			local near, far = nil, math.huge
			for _, a in world.actors do
				if a.role == "runner" and not Terrain.concealed(a) then
					local d = bearing(a.id).far
					if d < far then
						near, far = a, d
					end
				end
			end
			if near then
				pointer(spot(near.id, 40), bearing(near.id), T.names[near.id], "#4d5f8f")
			end
		elseif me then
			for _, a in world.actors do
				if a.role == "oni" then
					pointer(spot(a.id, 40), bearing(a.id), T.it, "#e02f3c", bearing(a.id).far < 170)
				end
			end
		end

		-- 上の道具
		stamina.frame.Visible, infamy.frame.Visible = me ~= nil, me ~= nil
		local left = math.max(16, info.left / at.scale + 6)
		put(stamina.frame, left, 0)
		put(infamy.frame, W - 230, 0)
		say(stamina.label, T.stamina)
		say(infamy.label, T.infamy)
		if me then
			stamina.bar.set(me.stamina / SPEC.staminaMax)
			stamina.bar.paint(if me.exhausted then "#9a93a5" else "#5fd18a")
			infamy.bar.set(me.infamy / SPEC.infamyMax)
			infamy.bar.paint(if me.infamy >= SPEC.markAt then "#ff5a45" else "#ffc93d")
		end
		local sec = math.max(0, math.ceil(world.timeLeft))
		local hurry = sec <= 10 and world.phase == "play"
		local mid = math.max(W / 2, left + 214 + 60)
		put(timer, mid, 30)
		timerSlab.paint(if hurry then "#d8343f" else INK)
		timerZoom.Scale = if hurry then 1.08 + math.sin(clock * 12.5) * 0.05 else 1
		say(timerText, tostring(sec))
		put(round, mid, 70)
		say(round, T.round(info.no, SPEC.rounds))

		-- 技の札
		for _, c in chips do
			c.frame.Visible = false
		end
		if me and how ~= "touch" then
			local pad = how == "pad"
			local slots = {}
			for i, _ in me.loadout[me.role] or {} do
				table.insert(
					slots,
					{
						`foul{i - 1}`,
						if pad then Hints.PAD_KEY[`foul{i - 1}`] else KEYS[i][if how == "keys" then #KEYS[i] else 1],
					}
				)
			end
			table.insert(slots, { "special", if pad then "RB" else "E" })
			table.insert(slots, { "taunt", if pad then "LB" else "F" })
			table.insert(slots, { "seize", if pad then "RT" else "G" })
			local gap = math.min(126, (W - 40) / #slots)
			local first = W / 2 - (#slots - 1) * gap / 2
			for i, s in slots do
				local slot = if string.sub(s[1], 1, 4) == "foul" then me.loadout[me.role][i] else s[1]
				local hot = false
				if slot == "taunt" then
					hot = Fouls.tauntTarget(world, me) ~= nil -- 相手に届く距離なら光る
				elseif slot == "seize" then
					hot = me.seizing ~= nil
						or me.holding ~= nil
						or slotKind(world, me, "seize") == "pickup"
						or Fouls.seizeTarget(world, me) ~= nil
				end
				chip(first + (i - 1) * gap, s[2], world, me, slot, hot)
			end
		end
		hintBox.Visible = me ~= nil
		if me then
			hints()
		end

		-- 知らせ
		local marked = me ~= nil and world.referee.markedId == me.id
		warn.Visible = marked or watched
		put(warn, W - 14, 66)
		say(warn, if marked then `⚠ {T.marked}` else T.watched)
		paint(warn, if marked then "#ff8b78" else "#ffe14d")
		local note, tone = nil, "#ffe9a8"
		if me and Terrain.covered(me) then
			local safe = Terrain.concealed(me)
			note, tone = if safe then T.hidden else T.rustling, if safe then "#b8f5c0" else "#ffc93d"
		elseif me and me.zone == "sandbox" and me.role ~= "oni" then
			note = T.sandPower
		end
		hide.Visible = note ~= nil
		if note then
			put(hide, W / 2, H - 92)
			say(hide, note)
			paint(hide, tone)
		end
		local solo = info.solo or (if info.auto then T.autoplay else nil)
		auto.Visible = solo ~= nil
		if solo then
			put(auto, W / 2, H - 116)
			say(auto, solo)
		end

		local phase = world.phase
		local g = me and phase == "play" and world.grab
		local caught = g and g.preyId == me.id
		local holder = nil
		if me and phase == "play" and me.lock and me.lock.kind == "seized" then
			holder = List.find(world.actors, function(a)
				return a.seizing ~= nil and a.seizing.id == me.id
			end)
		end
		struggle.Visible, mash.Visible = caught == true, holder ~= nil and not caught
		head.Visible, count.Visible, shout.Visible, under.Visible = false, false, false, false
		local how3 = if how == "mouse" then "keys" else how
		if caught then
			put(struggle, W / 2, H * 0.34 - 5)
			zone.Position = UDim2.fromOffset(5 + (g.at - g.width / 2) * 340, 5)
			zone.Size = UDim2.fromOffset(g.width * 340, 24)
			needle.Position = UDim2.fromOffset(1 + math.min(1, g.t / STRUGGLE.time) * 340, -4)
			shout.Visible, under.Visible = true, true
			put(shout, W / 2, H * 0.34 - 34)
			say(shout, T.struggle)
			put(under, W / 2, H * 0.34 + 50)
			say(under, T.struggleHow[how3])
		elseif holder then
			put(mash, W / 2, H * 0.34 - 5)
			mashBar.Size = UDim2.fromOffset(260 * math.clamp(holder.seizing.left / FOULS.seize.hold, 0, 1), 16)
			shout.Visible, under.Visible = true, true
			put(shout, W / 2, H * 0.34 - 32)
			say(shout, T.mash)
			put(under, W / 2, H * 0.34 + 42)
			say(under, T.mashHow[how3])
		elseif phase == "countdown" then
			head.Visible, count.Visible = true, true
			for _, a in world.actors do
				if a.role == "oni" then
					say(head, if a.isPlayer then T.oni else T.itIs(T.names[a.id]))
				end
			end
			put(head, W / 2, H * 0.27)
			put(count, W / 2, H * 0.27 + 54)
			say(count, tostring(math.ceil(world.countdown)))
		elseif o.banner and o.banner.left > 0 then
			shout.Visible = true
			put(shout, W / 2, 106)
			say(shout, o.banner.str)
		end
		pills.finish()
		bars.finish()
		marks.finish()
		floatPool.finish()
		bubblePool.finish()
		arrowPool.finish()
	end
	api.emoteIcon = function(id: string): string
		return Shop.emoteOf(id).icon
	end
	return api
end

return Hud
