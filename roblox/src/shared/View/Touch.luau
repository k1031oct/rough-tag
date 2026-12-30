-- タッチのスティックとボタン（元の style.css の .act と .stick）。絵を出すのと、どこを押したかを答えるだけ。
local Hud = require("./Hud")
local Kit = require("./Kit")
local Strings = require("../Meta/Strings")

-- 右端と下端からの距離（画素）、大きさ、色
local BUTTONS = {
	{ act = "dash", r = 14, b = 14, size = 80, color = "#288255", font = 13 },
	{ act = "foul0", r = 102, b = 12, size = 68, color = "#d8343f" },
	{ act = "foul1", r = 86, b = 88, size = 68, color = "#d8343f" },
	{ act = "foul2", r = 10, b = 102, size = 68, color = "#d8343f" },
	{ act = "special", r = 178, b = 12, size = 68, color = "#2f6fb0" },
	{ act = "taunt", r = 162, b = 88, size = 68, color = "#7a45b0" },
	{ act = "seize", r = 94, b = 164, size = 68, color = "#c26a1c" },
	{ act = "emote", r = 18, b = 178, size = 52, color = "#2b2233", font = 22 },
}

local Touch = {}
function Touch.create(gui)
	local at = Kit.layout(gui, { w = 740, h = 360, min = 0.8, max = 1.7, name = "Touch", z = 2 })
	local root = at.root
	root.Visible = false
	local shown = false
	local list = {}
	for _, o in BUTTONS do
		local f = Kit.box(
			root,
			0,
			0,
			{ w = o.size, h = o.size, color = o.color, alpha = 0.6, ax = 0.5, ay = 0.5, round = 999, name = o.act }
		)
		local edge = Kit.stroke(f, "#ffffff", 3, true)
		edge.Transparency = 0.4
		-- 待ち時間：上から暗い幕が短くなっていく
		local veil = Kit.box(f, 0, 0, { w = o.size, h = 0, clip = true })
		Kit.box(veil, 0, 0, { w = o.size, h = o.size, color = "#140e1a", alpha = 0.7, round = 999 })
		local label = Kit.text(
			f,
			"",
			3,
			0,
			{ w = o.size - 6, h = o.size, size = o.font or 11, color = "#ffffff", align = "center", wrap = true, z = 3 }
		)
		table.insert(list, { o = o, frame = f, veil = veil, label = label, x = 0, y = 0 })
	end
	local base = Kit.box(
		root,
		90,
		270,
		{ w = 112, h = 112, color = "#2b2233", alpha = 0.35, ax = 0.5, ay = 0.5, round = 999, name = "Stick" }
	)
	Kit.stroke(base, "#ffffff", 3, true).Transparency = 0.4
	local knob = Kit.box(base, 56, 56, { w = 58, h = 58, color = "#ffffff", alpha = 0.8, ax = 0.5, ay = 0.5, round = 999 })
	local pause = Kit.box(root, 0, 0, { w = 44, h = 44, color = "#2b2233", alpha = 0.7 })
	Kit.text(pause, "II", 0, 0, { w = 44, h = 44, size = 17, color = "#ffffff", align = "center" })

	local api = {}
	local px, py = 0, 0
	function api.resize(w: number, h: number, left: number?, right: number?)
		at.resize(w, h, left, right)
		for _, b in list do
			b.x, b.y = at.W - b.o.r - b.o.size / 2, at.H - b.o.b - b.o.size / 2
			b.frame.Position = UDim2.fromOffset(b.x, b.y)
		end
		px, py = at.W - 52, 88
		pause.Position = UDim2.fromOffset(px, py)
		api.stick(nil)
	end
	-- 画面の位置（画素）→ 板の上の位置
	local function on(x: number, y: number)
		return (x - at.left) / at.scale, y / at.scale
	end
	-- 入力の位置と板の位置の差（ノッチや上の帯の分）
	function api.origin(): (number, number)
		return gui.AbsolutePosition.X, gui.AbsolutePosition.Y
	end
	function api.width(): number
		return at.full
	end
	function api.hit(x: number, y: number): string?
		if not shown then
			return nil
		end
		x, y = on(x, y)
		if x > px - 4 and x < px + 48 and y > py - 4 and y < py + 48 then
			return "pause"
		end
		local best, near = nil, 1.12
		for _, b in list do
			local d = math.sqrt((x - b.x) ^ 2 + (y - b.y) ^ 2) / (b.o.size / 2)
			if b.frame.Visible and d < near then
				best, near = b.o.act, d
			end
		end
		return best
	end
	function api.inStick(x: number, y: number): boolean
		x, y = on(x, y)
		return shown and x < at.W / 2 and y > at.H * 0.25
	end
	function api.stick(x: number?, y: number?, dx: number?, dy: number?)
		if x then
			local bx, by = on(x, y :: number)
			base.Position = UDim2.fromOffset(bx, by)
			knob.Position = UDim2.fromOffset(56 + (dx :: number) / at.scale, 56 + (dy :: number) / at.scale)
		else
			base.Position = UDim2.fromOffset(90, at.H - 90)
			knob.Position = UDim2.fromOffset(56, 56)
		end
	end
	-- 毎コマ呼ぶ。world: 試合の状態 / me: 自分（いなければ出さない） / how: 最後に使った操作 / icon: エモートの絵
	function api.sync(world, me, how: string, icon: string)
		shown = me ~= nil and how == "touch"
		root.Visible = shown
		if not shown then
			return
		end
		local kinds = me.loadout[me.role] or {}
		for _, b in list do
			local act = b.o.act
			local slot = if string.sub(act, 1, 4) == "foul" then kinds[tonumber(string.sub(act, 5)) + 1] else act
			local name, wait, ready = nil, 0, true
			if act == "dash" then
				name = Strings.T.dash
			elseif act == "emote" then
				name = icon
			elseif slot then
				local f = Hud.foulState(world, me, slot)
				name, wait, ready = Strings.foulName(f.kind), f.wait, f.ready
			end
			b.frame.Visible = name ~= nil
			if name then
				if b.label.Text ~= name then
					b.label.Text = name
				end
				b.frame.BackgroundTransparency = if ready then 0.4 else 0.6
				b.veil.Size = UDim2.fromOffset(b.o.size, b.o.size * wait)
			end
		end
	end
	return api
end
return Touch
