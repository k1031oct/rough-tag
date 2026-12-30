-- 遊んでいる間以外の画面（元の main.js・index.html・style.css）。
-- どの画面も、開くたび・選ぶたびに丸ごと作り直す。左に一覧、真ん中に3Dのキャラ、右に説明とボタンが1つ、下に帯。
-- ここはポイントや持ち物を決めない。買う・着替えるなどは api.ask でサーバーに頼み、返事が来るまでは同じ計算で先に見せておく。
local Characters = require("../Logic/Characters")
local Config = require("../Logic/Config")
local Cosmetics = require("./Cosmetics")
local Hints = require("./Hints")
local Kit = require("./Kit")
local List = require("../Logic/List")
local Logo = require("./Logo")
local Persona = require("./Persona")
local Portrait = require("./Portrait")
local Season = require("../Meta/Season")
local Shop = require("../Meta/Shop")
local Sound = require("./Sound")
local Stages = require("../Logic/Stages")
local Strings = require("../Meta/Strings")

local IDS, CHARACTERS = Characters.CHARACTER_IDS, Characters.CHARACTERS
local FOULS, SPEC = Config.FOULS, Config.SPEC
local PERSONA = Persona.PERSONA
local ACCESSORIES, SKINS = Cosmetics.ACCESSORIES, Cosmetics.SKINS
local skinOf, accessoryOf, unlocked = Cosmetics.skinOf, Cosmetics.accessoryOf, Cosmetics.unlocked
local SEASON, TRACK = Season.SEASON, Season.TRACK
local INK, MARK, RED, GREEN = Kit.INK, Kit.MARK, Kit.RED, Kit.GREEN
local SHELF_ORDER = { "skill", "taunt", "express", "skin" }
local FOOT = 26

-- 面は、学校で見かける紙で分ける。紙の色は、場所の色に合わせる
local TONE = {
	shop = { paper = "#fff3dc", cell = "#ffffff", deep = "#f6d9c4" },
	season = { paper = "#fbfaee", cell = "#e2efd8", deep = "#cde3c2" },
	custom = { paper = "#f5fafc", cell = "#d9ebf3", deep = "#bfdce8" },
	char = { paper = "#f5fafc", cell = "#d9ebf3", deep = "#bfdce8" },
}
local PLAIN = { paper = Kit.PAPER, cell = Kit.CELL, deep = Kit.DEEP }
local PLACE_OF = { shop = "stall", season = "board", custom = "locker" }

local Menus = {}

-- renderer: 3Dの場面 / api: { ask(what, ...), play(), quit(), resume(), volume(n), locale(lang) }
function Menus.create(gui, renderer, api)
	local at = Kit.layout(gui, { w = 1180, h = 664, min = 0.62, max = 2, name = "Menus", z = 3 })
	local page = Kit.page(at.root)
	local menus = { layout = at, state = "title" }
	local save = nil -- 自分の記録
	local info = nil -- いまのラウンドの様子
	local news = nil -- 前のラウンドの結果
	local volume = 3
	local kept = false -- 記録が、抜けたあとも残るか
	local how = "keys"
	local looks = {}
	local screen = nil
	local slots = {} -- いま出ている紙 { [欄] = { holder, key, order } }
	local floating = {}
	local logo = nil
	local clock = 0
	local way = 0
	local draw = {} -- 画面ごとの描き方
	local back = {}
	local titled = false -- ロゴの登場は最初の1回だけ

	local shelf, goodId, dealNews = "skill", nil, nil
	local seen = nil :: number? -- シーズンで選んでいる段階
	local rack, trial = "skins", nil
	local guide = nil
	local final = nil

	local function lang(o)
		return o[Strings.LANG]
	end
	local function lastChar(): string
		return save and save.lastChar or "pyoko"
	end
	local function ownLook(id: string)
		local look = Cosmetics.cleanLook(id, save.looks[id])
		return if unlocked(id, skinOf(id, look), save.owned) then look else List.merge(look, { skin = "normal" })
	end
	local function menuLooks()
		local out = {}
		for _, id in IDS do
			out[id] = ownLook(id)
		end
		return out
	end
	local function dress(next)
		looks = next
		renderer.dress(next)
	end
	-- 自分の記録を、返事を待たずに直しておく
	local function remember(change)
		save = List.merge(save, change)
	end

	-- ---- 骨組み

	-- 紙を1枚置く。key がいまの紙と違えば、前の紙がめくれて消える
	local function slot(name: string, holder, key, order: number, kind: string)
		slots[name] = { holder = holder, key = key, order = order, kind = kind }
	end
	-- 中身を先に並べて、高さを測る
	local function compose(w: number, fill)
		local f = Kit.box(nil, 0, 0, { w = w, h = 10, name = "Content", z = 3 })
		local s = Kit.stack(f, 0, 0, w, 8)
		fill(f, s)
		f.Size = UDim2.fromOffset(w, s.y)
		return f, s.y
	end
	local function begin()
		local old, was = screen, slots
		Kit.stop()
		page:clear()
		slots, floating, logo = {}, {}, nil
		screen = Kit.box(nil, 0, 0, { w = at.W, h = at.H, name = menus.state })
		return function()
			screen.Parent = at.root
			for name, s in was do
				local now = slots[name]
				if now and now.key ~= s.key and s.holder.Parent then
					s.holder.Parent = screen
					local turn = if way ~= 0 then way elseif now.order < s.order then -1 else 1
					Kit.flyAway(s.holder, now.kind, turn)
				end
			end
			if old then
				old:Destroy()
			end
		end
	end
	local function columns()
		local W = at.W
		return 20, math.floor(W * 0.31) - 20, math.floor(W * 0.69), math.floor(W * 0.31) - 20
	end
	-- 真ん中の、キャラを立たせる窓
	local function stand(id: string, hero, bottom: number?, top: number?)
		local W, H = at.W, at.H
		local x = W * 0.31 - W * 0.045
		local y = top or 58
		local h = math.max(120, H - y - (bottom or 6) - FOOT)
		renderer.showHero(id, List.merge(hero or {}, { window = at.window(x, y, W * 0.38 + W * 0.09, h) }))
	end

	-- 上の段。ホームとほかのページへの導線と残高、または戻るボタンと題
	local function header(name: string)
		local T = Strings.T
		local x = math.max(20, api.topLeft() / at.scale + 10)
		local function tab(id, text, turn, on, press)
			local b = page:button(screen, x, 14, {
				id = id,
				w = 150,
				h = 48,
				text = text,
				size = 17,
				area = "header",
				turn = turn,
				color = if on then MARK else Kit.PAPER,
				press = press,
			})
			if on then
				Kit.marked(b.sheet)
			end
			x += 158
		end
		tab("home", T.home, -1, false, function()
			back[name]()
		end)
		x += 12
		for i, p in { { "shop", T.shop }, { "season", T.season }, { "custom", T.dress } } do
			tab(p[1], p[2], if i % 2 == 1 then 1 else -1, p[1] == name, function()
				menus.open(p[1])
			end)
		end
		local str = T.balance(save.points)
		local w = Kit.measure(str, 24) + 36
		local purse = Kit.paper(screen, at.W - 20 - w, 16, { w = w, h = 42, turn = 1.5 })
		Kit.text(purse, str, 0, 0, { w = w, h = 42, size = 24, align = "center" })
	end
	local function heading(backText: string?, title: string, press)
		local x = math.max(20, api.topLeft() / at.scale + 10)
		if backText then
			page:button(
				screen,
				x,
				14,
				{ id = "back", w = 150, h = 48, text = backText, size = 17, area = "header", turn = -1, press = press }
			)
			x += 178
		end
		local w = Kit.measure(title, 30) + 36
		local f = Kit.paper(screen, x, 14, { w = w, h = 48, turn = -1.5 })
		Kit.text(f, title, 0, 0, { w = w, h = 46, size = 30, align = "center" })
		return x + w + 18
	end

	-- 左の一覧。tabs: 上からのぞく見出し { { id, 名前, いまの物, 選んでいるか, 押したとき } }
	local function listCard(o, fill)
		local x, w = columns()
		local tone = o.tone or PLAIN
		local pad = 18
		local content, tall = compose(w - pad * 2, fill)
		local top = if o.tabs then 62 else 14
		local y = o.y or 74
		local room = at.H - y - 8 - FOOT - (o.bottom or 0)
		local under = o.under or 16
		local h = math.min(room, tall + top + under)
		if o.middle then
			y = math.max(20, (at.H - FOOT - h) / 2)
		end
		local paper, holder = Kit.paper(screen, x, y, { w = w, h = h, color = o.color or tone.paper, name = "List" })
		if o.deco then
			o.deco(paper, holder, w, h)
		end
		if o.tabs then
			local n = #o.tabs
			local tw = (w - pad * 2 - 5 * (n - 1)) / n
			for i, t in o.tabs do
				local th = if t.on then 60 else 52
				local b = page:button(paper, pad + (i - 1) * (tw + 5), 0, {
					id = t.id,
					w = tw,
					h = th,
					area = "list",
					flat = true,
					color = if t.on then MARK else tone.deep,
					press = t.press,
				})
				if t.on then
					Kit.marked(b.sheet, true)
				end
				Kit.text(
					b.sheet,
					t.name,
					2,
					if t.worn then 8 else 0,
					{ w = tw - 4, h = if t.worn then 24 else th, size = 17, align = "center", fit = true, z = 3 }
				)
				if t.worn then
					Kit.text(
						b.sheet,
						t.worn,
						3,
						31,
						{ w = tw - 6, h = 16, size = 11.5, align = "center", fit = true, plain = true, z = 3 }
					)
				end
			end
		end
		local leaf = Kit.scroll(paper, pad - 8, top - 4, w - pad * 2 + 16, h - top - under + 12, tall + 10)
		content.Position = UDim2.fromOffset(8, 5)
		content.Parent = leaf
		return paper, holder, leaf
	end

	-- 右の札。選んだ物の説明と、ボタンを1つ
	-- o: { key, order, kind, art(紙, 横, 縦の位置) → 高さ, what, state, good, note, news, deal = { 文字, 働き }, bottom, tone, color, tape, extra }
	local function detailCard(o)
		local _, _, x, w = columns()
		local tone = o.tone or PLAIN
		local pad = 20
		local inner = w - pad * 2
		local content, tall = compose(inner, function(f, s)
			if o.head then
				s.text(o.head, { size = 14, alpha = 0.75 })
			end
			if o.art then
				s.y += o.art(f, inner, s.y) + 4
			end
			if o.what then
				local state = o.state or ""
				local sw = Kit.measure(state, 16) + 4
				local one = Kit.measure(o.what, 25) + sw + 8 <= inner
				local y = s.y
				Kit.text(f, o.what, 0, y, { w = if one then inner - sw else inner, h = 32, size = 25, fit = true })
				if state ~= "" then
					Kit.text(f, state, 0, if one then y + 3 else y + 32, {
						w = inner,
						h = 26,
						size = 16,
						align = if one then "right" else "left",
						color = if o.good then GREEN else INK,
					})
				end
				s.y += if one or state == "" then 38 else 62
			end
			if o.note and o.note ~= "" then
				s.text(o.note, { size = 15, wrap = true, plain = true })
			end
			if o.news and o.news ~= "" then
				s.text(o.news, { size = 15, wrap = true, color = RED })
			end
			if o.extra then
				o.extra(f, s, inner)
			end
			if o.deal then
				s.gap(2)
				local y = s.room(72)
				page:button(f, 0, y, {
					id = "deal",
					w = inner,
					h = 72,
					text = o.deal[1],
					size = 27,
					area = "detail",
					color = Kit.BUTTON,
					ink = "#ffffff",
					hover = "#e5424d",
					disabled = o.deal[2] == nil,
					press = o.deal[2],
				})
			end
		end)
		local h = tall + 28
		local bottom = at.H - FOOT - 14 - (o.bottom or 0)
		local y = if o.middle then math.max(16, (at.H - FOOT - h) / 2) else math.max(70, bottom - h)
		local paper, holder = Kit.paper(screen, x, y, { w = w, h = h, color = o.color or tone.paper, name = "Detail" })
		if o.deco then
			o.deco(paper, holder, w, h)
		end
		content.Position = UDim2.fromOffset(pad, 18)
		content.Parent = paper
		slot("detail", holder, o.key, o.order or 0, o.kind or "slip")
		return holder
	end

	-- 下の帯。戻り値は、中身を置く紙と、帯の高さ
	local function strip(h: number, color)
		local f = Kit.box(screen, 0, at.H - FOOT - h, { w = at.W, h = h, color = color, name = "Strip", z = 2 })
		Kit.box(f, 0, -5, { w = at.W, h = 5, color = "#2b1432", alpha = 0.16 })
		return f
	end
	-- キャラの名札が並ぶ帯
	local function castStrip(tone, press)
		local f = strip(86, tone.paper)
		local gap = 8
		local w = (at.W - 40 - gap * (#IDS - 1)) / #IDS
		for i, id in IDS do
			local on = id == lastChar()
			local b = page:button(f, 20 + (i - 1) * (w + gap), 8, {
				id = `who/{id}`,
				w = w,
				h = 68,
				area = "strip",
				color = if on then MARK else "#ffffff",
				turn = if on then -2 else 0,
				press = function()
					press(id)
				end,
			})
			Kit.box(b.sheet, 0, 0, { w = w, h = 8, color = PERSONA[id].color, z = 2 })
			if on then
				Kit.box(b.sheet, 0, 61, { w = w, h = 7, color = Kit.BUTTON, z = 2 })
			end
			local pic = math.min(66, w * 0.45)
			Portrait.place(b.sheet, id, ownLook(id), 4, 38 - pic / 2, pic)
			Kit.text(
				b.sheet,
				Strings.T.names[id],
				pic + 6,
				6,
				{ w = w - pic - 12, h = 60, size = 17, align = "center", fit = true, z = 4 }
			)
		end
		return 86
	end
	local function tapeTop(color)
		return function(_, holder, w)
			Kit.tape(holder, w / 2, 0, 76, 21, -3, color)
		end
	end
	local function grid(color)
		return function(paper, holder, w)
			Kit.rule(paper, 16, "#3c82a5", 0.13, true)
			if color then
				Kit.tape(holder, w / 2, 0, 76, 21, -3, color)
			end
		end
	end

	-- ---- 操作の案内：画面の端に、紙の切れ端で小さく1行
	local hintBox = nil
	local function showHints()
		if hintBox then
			hintBox:Destroy()
			hintBox = nil
		end
		local state = menus.state
		if state == "play" then
			return
		end
		local count = 0
		for _, b in page.buttons do
			count += if b.disabled then 0 else 1
		end
		local scrolls = false
		for _, o in if screen then screen:GetDescendants() else {} do
			scrolls = scrolls or (o:IsA("ScrollingFrame") and o.ScrollingEnabled)
		end
		local rows = Hints.menu(how, {
			move = count > 1,
			back = if state == "pause"
				then "resume"
				elseif state == "ready" or state == "final" then "quit"
				else back[state] and "back",
			page = PLACE_OF[state] ~= nil,
			part = ({ shop = "shelf", season = "level", custom = "group", settings = "guide" })[state],
			scroll = scrolls,
		})
		local T = Strings.T
		local wide = 24
		for _, r in rows do
			for _, k in r[1] do
				wide += Kit.measure(T.hintKeys[k] or k, 11) + 18
			end
			wide += Kit.measure(T.hints[r[2]], 12) + 20
		end
		local full = state ~= "title" and state ~= "settings" and state ~= "pause"
		local x0 = if full then 0 elseif state == "settings" then at.W - wide else 0
		hintBox = Kit.box(
			at.root,
			x0,
			at.H - FOOT,
			{ w = if full then at.W else wide, h = FOOT, color = Kit.DEEP, z = 40, name = "Hints" }
		)
		local x = if full then (at.W - wide) / 2 + 12 else 12
		for _, r in rows do
			for _, k in r[1] do
				local name = T.hintKeys[k] or k
				local w = Kit.measure(name, 11) + 12
				local cap = Kit.box(hintBox, x, 4, { w = w, h = 18, color = INK })
				Kit.text(cap, name, 0, 0, { w = w, h = 18, size = 11, color = "#ffffff", align = "center" })
				x += w + 6
			end
			local str = T.hints[r[2]]
			Kit.text(hintBox, str, x, 0, { w = 200, h = FOOT, size = 12 })
			x += Kit.measure(str, 12) + 20
		end
	end

	-- 画面を作り直す。focus: 作った後に選んでおくボタン
	local function render(focus: string?)
		local state = menus.state
		if state == "play" or not save then
			Kit.stop()
			if screen then
				screen:Destroy()
				screen = nil
			end
			page:clear()
			slots, floating, logo = {}, {}, nil
			showHints()
			return
		end
		local finish = begin()
		draw[state]()
		finish()
		if focus then
			page.focus = focus
		end
		if not page:find(page.focus) or page:find(page.focus).disabled then
			page.focus = nil
			for _, b in page.buttons do
				if not b.disabled then
					page.focus = b.id
					break
				end
			end
		end
		page:select(page.focus)
		showHints()
	end
	menus.render = render

	-- ---- タイトル

	-- 水に浮かぶようにゆっくり漂う
	local function float(b, time: number, delay: number)
		table.insert(
			floating,
			{ b = b, x = b.holder.Position.X.Offset, y = b.holder.Position.Y.Offset, time = time, delay = delay }
		)
	end
	function draw.title()
		local T = Strings.T
		local W, H = at.W, at.H
		dress(menuLooks())
		renderer.showHero(lastChar(), { title = true })
		local left = math.max(W * 0.034, 18)
		local wide = math.min(W * 0.47, H * 0.92)
		local probe = Logo.create(nil, T.title, 100)
		wide = math.min(wide, H * 0.43 * 100 / probe.height)
		local tall = probe.height * wide / 100
		probe.frame:Destroy()
		local navW = math.min(wide, math.clamp(H * 0.48, 264, 350))
		local startH = math.clamp(H * 0.16, 56, 120)
		local goH = math.clamp(H * 0.13, 54, 96)
		local catchH = 36
		local total = tall + catchH + startH + goH + 40
		local y = math.max(34, (H - total) / 2)
		logo = Logo.create(screen, T.title, wide)
		logo.frame.Position = UDim2.fromOffset(left - 8, y)
		logo.frame.Rotation = -4
		logo.frame:SetAttribute("X", left - 8)
		logo.frame:SetAttribute("Y", y)
		if not titled then
			titled = true
			logo.slam()
		end
		y += tall + 10
		local cw = Kit.measure(T.catch, 20) + 34
		local catch, catchHolder = Kit.paper(screen, left, y, { w = cw, h = catchH })
		Kit.text(catch, T.catch, 0, 0, { w = cw, h = catchH - 2, size = 20, align = "center" })
		Kit.tape(catchHolder, 2, 0, 44, 17, -32)
		y += catchH + 18
		local start = page:button(screen, left, y, {
			id = "start",
			w = navW,
			h = startH,
			text = T.start,
			size = math.clamp(H * 0.084, 28, 62),
			color = Kit.BUTTON,
			ink = "#ffffff",
			hover = "#e5424d",
			turn = -2.5,
			press = function()
				menus.open("char")
			end,
		})
		Kit.tape(start.holder, navW - 10, 8, 74, 21, 38)
		float(start, 5.2, 0)
		y += startH + 8
		local gw = (navW - 16) / 3
		local list = {
			{ "shop", "🍞", T.shop, "#fff0dc", -2, 4.6, 1.2 },
			{ "season", "📌", T.season, "#eef7e2", 1.5, 5.4, 3.1 },
			{ "custom", "🧢", T.dress, "#eaf5fa", -1, 4.9, 2.2 },
		}
		for i, o in list do
			local b = page:button(screen, left + (i - 1) * (gw + 8), y, {
				id = `to/{o[1]}`,
				w = gw,
				h = goH,
				color = o[4],
				turn = o[5],
				press = function()
					menus.open(o[1])
				end,
			})
			if i == 1 then
				Kit.stripes(b.sheet, 0, 9, "#d3303b", "#ffffff", 11)
			elseif i == 2 then
				Kit.box(b.sheet, 0, goH - 7, { w = gw, h = 7, color = "#3c8a56" })
				Kit.pin(b.holder, gw / 2, 0, "#e2414b", "#a3202c")
			else
				Kit.rule(b.sheet, 12, "#3c82a5", 0.2, true)
				Kit.tape(b.holder, gw / 2, 0, 44, 15, -3, "#96cde2")
			end
			Kit.text(
				b.sheet,
				o[2],
				0,
				goH * 0.12,
				{ w = gw, h = goH * 0.5, size = math.clamp(H * 0.05, 18, 36), align = "center", z = 3 }
			)
			Kit.text(b.sheet, o[3], 2, goH * 0.62, { w = gw - 4, h = goH * 0.3, size = 14, align = "center", fit = true, z = 3 })
			float(b, o[6], o[7])
		end

		-- 名札：手前のキャラの名前・性格・得意な反則。押すと次のキャラに替わる
		local id = lastChar()
		local own = PERSONA[id].color
		local pw = math.min(W * 0.35, 420)
		local trait = T.traits[id]
		local lines = Kit.lines(trait, 15, pw - 74)
		local ph = 96 + lines * 20
		local plate = page:button(screen, W - math.max(W * 0.03, 14) - pw, math.max(H * 0.04, 12), {
			id = "plate",
			w = pw,
			h = ph,
			turn = 1.2,
			press = function()
				local next = IDS[(table.find(IDS, id) or 0) % #IDS + 1]
				remember({ lastChar = next })
				api.ask("char", next)
				render("plate")
				renderer.cheer()
			end,
		})
		local s = plate.sheet
		Kit.box(s, 0, 0, { w = 10, h = ph, color = own, z = 2 })
		local name = T.names[id]
		Kit.text(s, name, 24, 8, { w = pw - 60, h = 42, size = 36 })
		Kit.text(s, T.roles[id], 24 + Kit.measure(name, 36) + 10, 22, { w = 140, h = 22, size = 12.5 })
		Kit.text(s, trait, 24, 52, { w = pw - 74, size = 15, wrap = true, plain = true })
		local by = 56 + lines * 20
		Kit.text(s, T.goodAt, 24, by, { w = 120, h = 24, size = 14, alpha = 0.75 })
		local foul = Strings.foulName(CHARACTERS[id].signature)
		local fw = Kit.measure(foul, 14) + 18
		local tag = Kit.box(s, 24 + Kit.measure(T.goodAt, 14) + 10, by, { w = fw, h = 24, color = own })
		Kit.text(tag, foul, 0, 0, { w = fw, h = 24, size = 14, align = "center" })
		Kit.text(s, "▶", pw - 38, 0, { w = 26, h = ph, size = 18, color = Kit.BUTTON, align = "center" })
		Kit.tape(plate.holder, pw / 2, 0, 58, 18, -3)
		float(plate, 6.4, 4)

		local config = page:button(screen, W - math.max(W * 0.03, 14) - 120, H - math.max(H * 0.03, 10) - 44, {
			id = "config",
			w = 120,
			h = 44,
			text = T.settings,
			size = 15,
			color = "#fff3a8",
			press = function()
				menus.open("settings")
			end,
		})
		float(config, 5.8, 0.8)
	end

	-- ---- せってい

	local function pickRow(f, y: number, w: number, list, now, area: string, press)
		local gap = 4
		local bw = (w - gap * (#list - 1)) / #list
		for i, o in list do
			local b = page:button(f, (i - 1) * (bw + gap), y, {
				id = `{area}/{o[1]}`,
				w = bw,
				h = 44,
				text = o[2],
				size = 14,
				flat = true,
				color = if o[1] == now then MARK else Kit.CELL,
				hover = "#f6ecd8",
				press = function()
					press(o[1])
				end,
			})
			if o[1] == now then
				Kit.marked(b.sheet)
			end
		end
	end
	local function guideRows()
		local T = Strings.T
		if guide == "rules" then
			local out = {}
			for i = 1, 10 do
				table.insert(out, { T["rule" .. i] })
			end
			return out
		elseif guide == "pad" then
			return {
				{ "", "Xbox", "PlayStation" },
				{ T.move, T.padMove },
				{ T.look, T.padLook },
				{ T.punchKey, "X", "□" },
				{ T.slideKey, "B", "○" },
				{ T.dash, `LT（{T.dashHow}）`, "L2" },
				{ T.jump, "A", "✕" },
				{ T.sandSpecial, "Y / RB", "△ / R1" },
				{ T.seizeKey, "RT", "R2" },
				{ T.tauntKey, "LB / View", "L1 / Share" },
				{ T.padMenu, "A / B", "✕ / ○" },
				{ T.padPage, "LB / RB", "L1 / R1" },
				{ T.padPart, "LT / RT", "L2 / R2" },
			}
		end
		if how == "touch" then
			return { { T.touchHow }, { T.lookHint.touch } }
		end
		return {
			{ "", T.withMouse, T.keysOnly },
			{ T.move, "W A S D", "← ↑ ↓ →" },
			{ T.look, T.mouseMove, "C / V" },
			{ T.punchKey, T.leftClick, "Z" },
			{ T.slideKey, T.rightClick, "X" },
			{ T.dash, `Shift（{T.dashHow}）` },
			{ T.jump, `Space（{T.jumpHow}）` },
			{ T.sandSpecial, "Q / E" },
			{ T.seizeKey, `G / {T.wheelClick}`, "G" },
			{ T.tauntKey, "F / R" },
			{ T.paused, "P" },
			{ T.back, "BackSpace" },
		}
	end
	function draw.settings()
		local T = Strings.T
		renderer.showHero(lastChar(), { title = true, calm = true })
		guide = guide or (if how == "pad" then "pad" else "keys")
		local w = math.floor(at.W * 0.46)
		local side = Kit.box(screen, 0, 0, { w = w, h = at.H, color = Kit.PAPER, name = "Side" })
		Kit.rule(side, 24, "#4678be", 0.13)
		Kit.box(side, 37, 0, { w = 1, h = at.H, color = Kit.BUTTON, alpha = 0.4 })
		for y = 24, at.H, 48 do
			Kit.box(side, 19, y, { w = 13, h = 13, color = INK, round = 999, ax = 0.5, ay = 0.5 })
		end
		local x, inner = 50, w - 74
		local top = math.max(14, api.topBar() / at.scale + 4)
		local s = Kit.stack(side, x, top, inner, 5)
		s.text(T.settings, { size = 34 })
		s.text(T.volume, { size = 14, alpha = 0.75 })
		local function row(list, now, area, press)
			local f = Kit.box(side, x, s.room(44), { w = inner, h = 44 })
			pickRow(f, 0, inner, list, now, area, press)
		end
		row(
			List.map(T.volumes, function(name, i)
				return { i - 1, name }
			end),
			volume,
			"volume",
			function(v)
				volume = v
				api.volume(v)
				Sound.SFX.punch()
				render()
			end
		)
		s.text(T.language, { size = 14, alpha = 0.75 })
		row({ { "ja", "日本語" }, { "en", "English" } }, Strings.LANG, "lang", function(v)
			if v ~= Strings.LANG then
				api.locale(v)
				render()
			end
		end)
		s.text(T.howTo, { size = 14, alpha = 0.75 })
		local tabs = { { "keys", T.controls }, { "pad", T.gamepad }, { "rules", T.rules } }
		row(tabs, guide, "guide", function(v)
			guide = v
			render()
		end)
		local bottom = at.H - 76
		local rows = guideRows()
		local content, tall = compose(inner - 12, function(f, st)
			for _, r in rows do
				if #r == 1 then
					st.text(r[1], { size = 13.5, wrap = true, plain = true })
				else
					local y = st.room(16)
					local a, c = (inner - 12) * 0.36, (inner - 12) * 0.32
					Kit.text(f, r[1], 0, y, { w = a - 6, h = 20, size = 13, fit = true })
					Kit.text(
						f,
						r[2],
						a,
						y,
						{ w = if r[3] then c - 6 else c * 2, h = 20, size = 13, fit = true, plain = r[1] ~= "" }
					)
					if r[3] then
						Kit.text(f, r[3], a + c, y, { w = c, h = 20, size = 13, fit = true, plain = r[1] ~= "" })
					end
				end
			end
		end)
		local holder = Kit.box(side, x, s.y, { w = inner, h = bottom - s.y, color = Kit.PAPER, name = "Guide" })
		local leaf = Kit.scroll(holder, 0, 0, inner, bottom - s.y, tall)
		content.Parent = leaf
		slot("guide", holder, guide, table.find({ "keys", "pad", "rules" }, guide) or 1, "turn")
		page:button(side, x, at.H - 68, {
			id = "deal",
			w = inner,
			h = 54,
			text = T.done,
			size = 20,
			color = Kit.BUTTON,
			ink = "#ffffff",
			hover = "#e5424d",
			align = "left",
			pad = 22,
			press = function()
				back.settings()
			end,
		})
	end

	-- ---- ショップ：棚 → 品物を選ぶ → 右下のボタンで買う・装備する

	local function whose(o): (string, string)
		local a = string.split(o.id, "/")
		return a[1], a[2]
	end
	function draw.shop()
		local T = Strings.T
		local tone = TONE.shop
		local list = Shop.SHELVES[shelf]
		local mine = if shelf == "skin"
			then List.filter(list, function(o)
				return whose(o) == lastChar()
			end)
			else list
		local item = (goodId and Shop.itemOf(shelf, goodId))
			or List.find(mine, function(o)
				return Shop.equipped(save, shelf, o.id)
			end)
			or mine[1]
			or list[1]
		goodId = item.id
		-- スキンの棚では、そのキャラが試着して出てくる
		local wearer, trying = lastChar(), nil
		if shelf == "skin" then
			wearer, trying = whose(item)
		end
		local own = menuLooks()
		dress(if trying then List.merge(own, { [wearer] = List.merge(own[wearer], { skin = trying }) }) else own)
		local function nameOf(o): string
			if shelf == "skin" then
				local id, skin = whose(o)
				return lang(skinOf(id, { skin = skin }).name)
			end
			return lang(o.name)
		end
		-- 棚のボタンに、いま装備している物も書いておく
		local function worn(s): string
			if s == "skill" then
				local names = {}
				for i = 1, Shop.SKILL_SLOTS do
					local id = save.equip.skills[i]
					table.insert(names, id and lang(Shop.itemOf(s, id).name) or T.free)
				end
				return table.concat(names, "・")
			elseif s == "skin" then
				return lang(skinOf(lastChar(), own[lastChar()]).name)
			end
			return lang(Shop.itemOf(s, save.equip[s]).name)
		end
		header("shop")
		local tabs = {}
		for _, s in SHELF_ORDER do
			table.insert(tabs, {
				id = `shelf/{s}`,
				name = T.shelves[s],
				worn = worn(s),
				on = s == shelf,
				press = function()
					shelf, goodId = s, nil
					render(`shelf/{s}`)
				end,
			})
		end
		local words = { on = T.inUse, have = T.have, season = T.fromSeason }
		local groups
		if shelf == "skill" then
			groups = List.map({ "perks", "gains" }, function(k)
				return { T.skillKinds[k], List.filter(list, function(o)
					return o[k] ~= nil
				end) }
			end)
		elseif shelf == "skin" then
			groups = List.map(IDS, function(id)
				return { T.names[id], List.filter(list, function(o)
					return whose(o) == id
				end) }
			end)
		else
			groups = { { nil, list } }
		end
		local _, holder = listCard({
			tone = tone,
			tabs = tabs,
			under = 30,
			deco = function(paper, _, w, h)
				Kit.stripes(paper, h - 9, 9, "#d3303b", "#ffffff", 17)
			end,
		}, function(f, s)
			s.text(T.shelfNote[shelf](Shop.SKILL_SLOTS), { size = 14, wrap = true, plain = true, alpha = 0.85 })
			local two = at.H > 560
			local bw = if two then (s.w - 6) / 2 else s.w
			for _, g in groups do
				if g[1] then
					s.text(g[1], { size = 14, alpha = 0.75 })
				end
				local n = 0
				for i, o in g[2] do
					local col = if two then (i - 1) % 2 else 0
					if col == 0 then
						n = s.room(58)
						s.y -= 2
					end
					local on = o == item
					local status = Shop.offer(save, shelf, o.id).status
					local b = page:button(f, col * (bw + 6), n, {
						id = `good/{o.id}`,
						w = bw,
						h = 58,
						area = "list",
						color = if on then MARK else tone.cell,
						press = function()
							goodId = o.id
							render(`good/{o.id}`)
						end,
					})
					if on then
						Kit.marked(b.sheet)
					else
						Kit.box(b.sheet, bw / 2, 8, { w = 7, h = 7, color = tone.deep, round = 999, ax = 0.5, ay = 0.5, z = 2 })
						Kit.box(b.sheet, 0, 54, { w = bw, h = 4, color = "#f0b3a4", z = 2 })
					end
					if shelf == "skin" then
						local id, skin = whose(o)
						Kit.box(b.sheet, 12, 13, { w = 30, h = 30, color = skinOf(id, { skin = skin }).swatch, z = 3 })
					else
						Kit.text(b.sheet, o.icon, 6, 0, { w = 42, h = 56, size = 27, align = "center", z = 3 })
					end
					Kit.text(b.sheet, nameOf(o), 52, 8, { w = bw - 58, h = 22, size = 15.5, fit = true, z = 3 })
					Kit.text(b.sheet, (if status == "on" then "✓ " else "") .. (words[status] or T.balance(o.price)), 52, 30, {
						w = bw - 58,
						h = 18,
						size = 12.5,
						fit = true,
						color = if not on and (status == "on" or status == "have") then GREEN else INK,
						z = 3,
					})
				end
				s.gap(4)
			end
		end)
		local shelfNo = table.find(SHELF_ORDER, shelf) or 1
		slot("list", holder, shelf, shelfNo, "turn")

		local offer = Shop.offer(save, shelf, item.id)
		local status, left, swap = offer.status, offer.left, offer.swap
		local function put()
			remember(Shop.equip(save, shelf, item.id) or {})
			api.ask("equip", shelf, item.id)
			dealNews = nil
			renderer.cheer()
			render("deal")
		end
		local deal
		if status == "buy" then
			deal = {
				T.buy(item.price),
				function()
					local bought = Shop.buy(save, shelf, item.id)
					if not bought then
						return
					end
					remember(bought)
					Sound.SFX.coin()
					if not swap then -- 買った物はそのまま使えるようにする。スキルは、枠が空いているときだけ
						remember(Shop.equip(save, shelf, item.id) or {})
					end
					api.ask("buy", shelf, item.id)
					dealNews = if swap then T.gotIt else T.gotOn
					renderer.cheer()
					render("deal")
				end,
			}
		elseif status == "short" then
			deal = { T.short(-left) }
		elseif status == "season" then
			deal = {
				T.seeSeason,
				function()
					seen = List.findIndex(TRACK, function(r)
						return r.emote == item.id
					end)
					menus.open("season", true)
				end,
			}
		elseif status == "have" then
			deal = { T.equip, put }
		else
			deal = if shelf == "skill" then { T.unequip, put } else { T.inUse }
		end
		local note
		if shelf == "skin" then
			note = T.dressNote
		elseif item.note then
			note = lang(item.note)
		else
			note = if Strings.LANG == "ja" then `「{item.line.ja}」` else `“{item.line.en}”`
		end
		if status == "have" and swap then
			note ..= "\n" .. T.swaps(lang(Shop.itemOf("skill", swap).name))
		end
		detailCard({
			tone = tone,
			color = "#fffdf4",
			key = `{shelf}/{item.id}`,
			order = shelfNo * 1000 + (table.find(list, item) or 0),
			deco = function(paper, h, w)
				Kit.box(paper, 0, 0, { w = w, h = 9, color = Kit.BUTTON })
				Kit.tape(h, w / 2, 0, 76, 21, -3, "#a6d6e2")
			end,
			art = function(f, w, y)
				local size = math.clamp(at.H * 0.15, 56, 118)
				if trying then
					local pic = math.clamp(at.H * 0.24, 80, 190)
					Portrait.place(f, wearer, looks[wearer], (w - pic) / 2, y - 8, pic).Rotation = -5
					return pic - 14
				end
				Kit.text(f, item.icon, 0, y, { w = w, h = size * 1.1, size = size * 0.85, align = "center", turn = -5 })
				return size * 1.1
			end,
			what = if trying then T.skinOf(T.names[wearer], nameOf(item)) else nameOf(item),
			state = words[status] or T.balance(item.price),
			good = status == "on" or status == "have",
			note = note,
			news = dealNews or (if status == "buy" then T.after(save.points, left) else ""),
			deal = deal,
		})
		dealNews = nil
		stand(
			wearer,
			{ place = PLACE_OF.shop, turning = trying ~= nil, emote = if trying or shelf == "skill" then nil else item.id }
		)
	end

	-- ---- シーズン：届いた報酬は自動で受け取り済み。押すと、真ん中の窓で見られる

	local function rewardName(r): string
		if r.points then
			return Strings.T.balance(r.points)
		elseif r.emote then
			return lang(Shop.emoteOf(r.emote).name)
		end
		local id, skin = whose({ id = r.skin })
		return Strings.T.skinOf(Strings.T.names[id], lang(skinOf(id, { skin = skin }).name))
	end
	local function dateOf(t: number): string
		local d = os.date("!*t", t) :: any
		if Strings.LANG == "ja" then
			return `{d.month}月{d.day}日`
		end
		return `{({ "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" })[d.month]} {d.day}`
	end
	function draw.season()
		local T = Strings.T
		local tone = TONE.season
		local now = api.time()
		local state = Season.current(save, now)
		local xp = state.xp
		local level = Season.levelOf(xp)
		local next = Season.ahead(xp)
		local pick = seen or math.min(level + 1, #TRACK)
		header("season")
		local stripH = 128
		listCard({
			tone = tone,
			bottom = stripH,
			deco = function(paper, holder, w)
				Kit.rule(paper, 28, "#3c6e46", 0.13)
				Kit.pin(holder, w / 2, 2, "#e2414b", "#a3202c")
			end,
		}, function(f, s)
			s.text(T.seasonNo(state.no), { size = 26 })
			Kit.box(f, 0, s.y - 6, { w = s.w, h = 1, color = INK, alpha = 0.55 })
			Kit.box(f, 0, s.y - 3, { w = s.w, h = 1, color = INK, alpha = 0.55 })
			for _, r in
				{
					{ T.now, T.levelOf(level, #TRACK), T.stamps(xp, Season.FULL) },
					{
						T.nextReward,
						if next then T.stampsLeft(next.left) else T.seasonDone,
						if next then T.plays(next.plays[1], next.plays[2]) else "",
					},
					{ T.timeLeft, T.days(Season.daysLeft(now)), T["until"](dateOf(Season.endOf(now) - 1)) },
				}
			do
				local cell = Kit.box(f, 0, s.room(54), { w = s.w, h = 54, color = tone.cell })
				s.y -= 2
				Kit.text(cell, r[1], 12, 5, { w = s.w - 24, h = 18, size = 13, alpha = 0.8 })
				Kit.text(cell, r[2], 12, 24, { w = s.w - 24, h = 26, size = 20 })
				Kit.text(
					cell,
					r[3],
					22 + Kit.measure(r[2], 20),
					27,
					{ w = s.w - 34 - Kit.measure(r[2], 20), h = 22, size = 13, alpha = 0.8, fit = true }
				)
			end
			s.text(T.seasonNote, { size = 14, wrap = true, plain = true, alpha = 0.85 })
			s.text(
				if kept then T.keptNote else T.serverNote,
				{ size = 13, wrap = true, plain = true, color = if kept then Kit.GREEN else RED }
			)
		end)
		local f = strip(stripH, tone.paper)
		local w = (at.W - 40) / #TRACK
		for i, r in TRACK do
			local got = i <= level
			local on = i == pick
			local b = page:button(f, 20 + (i - 1) * w, 8, {
				id = `step/{i}`,
				w = w - 1,
				h = 112,
				area = "strip",
				flat = true,
				color = if on then MARK elseif got then "#dff0d2" else "#fffdf2",
				press = function()
					seen = i
					render(`step/{i}`)
				end,
			})
			if on then
				Kit.marked(b.sheet, true)
			end
			Kit.text(b.sheet, T.level(i), 0, 8, { w = w, h = 18, size = 13, align = "center", fit = true, z = 3 })
			local pic = math.min(50, w - 8)
			local faded = i > level + 1
			if r.skin then
				local id, skin = whose({ id = r.skin })
				Portrait.place(b.sheet, id, { skin = skin, accessory = "none" }, (w - pic) / 2, 27, pic)
			else
				Kit.text(
					b.sheet,
					if r.emote then Shop.emoteOf(r.emote).icon else "🪙",
					0,
					27,
					{ w = w, h = pic, size = 26, align = "center", z = 3, alpha = if faded then 0.5 else 1 }
				)
			end
			Kit.text(b.sheet, if got then "✓" elseif i == level + 1 and next then T.nextUp(next.left) else "", 0, 78, {
				w = w,
				h = 18,
				size = 12.5,
				align = "center",
				fit = true,
				color = if got and not on then GREEN else INK,
				z = 3,
			})
			-- 段階ごとの棒が、つながって1本の道になる
			Kit.box(b.sheet, 0, 100, { w = w - 1, h = 12, color = tone.deep, z = 3 })
			Kit.box(
				b.sheet,
				0,
				100,
				{ w = (w - 1) * math.clamp(xp / SEASON.step - (i - 1), 0, 1), h = 12, color = "#d8343f", z = 4 }
			)
		end

		local r = TRACK[pick]
		local got = pick <= level
		local id, skin = lastChar(), nil
		if r.skin then
			id, skin = whose({ id = r.skin })
		end
		local key = Season.rewardKey(r)
		local again = not got and key ~= nil and save.owned[key] -- 前のシーズンで手に入れた物は、届くとポイントに替わる
		local deal
		if not got then
			deal = { T.stampsMore(pick * SEASON.step - xp) }
		elseif skin then
			deal = {
				T.wear,
				function()
					trial = nil
					local look = List.merge(ownLook(id), { skin = skin })
					remember({ lastChar = id, looks = List.merge(save.looks, { [id] = look }) })
					api.ask("char", id)
					api.ask("look", id, look.skin, look.accessory)
					menus.open("custom", true)
					renderer.cheer()
				end,
			}
		elseif r.emote then
			deal = {
				T.seeShop,
				function()
					shelf, goodId = Shop.emoteOf(r.emote).kind, r.emote
					menus.open("shop", true)
				end,
			}
		else
			deal = { T.received }
		end
		detailCard({
			tone = tone,
			bottom = stripH,
			kind = "lift",
			key = pick,
			order = pick,
			deco = function(paper, h, dw)
				Kit.pin(h, dw / 2, 2, "#4a84d6", "#27539a")
				_ = paper
			end,
			art = function(g, iw, y)
				if skin then
					local pic = math.clamp(at.H * 0.18, 70, 150)
					Portrait.place(g, id, { skin = skin, accessory = "none" }, (iw - pic) / 2, y - 8, pic).Rotation = -5
					return pic - 12
				end
				local size = math.clamp(at.H * 0.13, 56, 100)
				Kit.text(
					g,
					if r.emote then Shop.emoteOf(r.emote).icon else "🪙",
					0,
					y,
					{ w = iw, h = size, size = size * 0.8, align = "center", turn = -5 }
				)
				return size
			end,
			what = rewardName(r),
			state = if got then T.received else T.notYet,
			good = got,
			note = if r.emote then T.shelves[Shop.emoteOf(r.emote).kind] else T.level(pick),
			news = if again then `{T.have} → {T.balance(SEASON.again)}` else "",
			deal = deal,
		})
		dress(if skin then List.merge(menuLooks(), { [id] = { skin = skin, accessory = "none" } }) else menuLooks())
		stand(id, { place = PLACE_OF.season, turning = skin ~= nil, emote = r.emote }, stripH - 10)
	end

	-- ---- カスタマイズ：対象は選択中のキャラ。選んだ見た目はその場で反映する。
	-- まだ手に入れていない色は、試着だけできる（trial）

	local function levelFor(skin: string): number
		return List.findIndex(TRACK, function(r)
			return r.skin == skin
		end) or 0
	end
	function draw.custom()
		local T = Strings.T
		local tone = TONE.custom
		local id = lastChar()
		local look = List.merge(ownLook(id), if trial then { skin = trial } else {})
		dress(List.merge(menuLooks(), { [id] = look }))
		header("custom")
		local stripH = castStrip(tone, function(c)
			trial = nil
			remember({ lastChar = c })
			api.ask("char", c)
			render(`who/{c}`)
		end)
		local function wear(change)
			local next = List.merge(ownLook(id), change)
			remember({ looks = List.merge(save.looks, { [id] = next }) })
			api.ask("look", id, next.skin, next.accessory)
			renderer.cheer()
		end
		local function tab(name, title, worn)
			return {
				id = `rack/{name}`,
				name = title,
				worn = worn,
				on = name == rack,
				press = function()
					rack = name
					render(`rack/{name}`)
				end,
			}
		end
		local _, holder = listCard({
			tone = tone,
			bottom = stripH,
			tabs = {
				tab("skins", T.skin, lang(skinOf(id, look).name)),
				tab("accessories", T.accessory, lang(accessoryOf(look).name)),
			},
			deco = grid(nil),
		}, function(f, s)
			local n = 3
			local bw = (s.w - 6 * (n - 1)) / n
			local y = 0
			for i, o in if rack == "skins" then SKINS[id] else ACCESSORIES do
				local col = (i - 1) % n
				if col == 0 then
					y = s.room(74)
					s.y -= 2
				end
				local on = o.id == (if rack == "skins" then look.skin else look.accessory)
				local open = rack ~= "skins" or unlocked(id, o, save.owned)
				local b = page:button(f, col * (bw + 6), y, {
					id = `{rack}/{o.id}`,
					w = bw,
					h = 74,
					area = "list",
					flat = true,
					color = if on then MARK else tone.cell,
					press = function()
						if rack == "skins" then
							trial = if open then nil else o.id
							if open then
								wear({ skin = o.id })
							end
						else
							wear({ accessory = o.id })
						end
						render(`{rack}/{o.id}`)
					end,
				})
				if rack == "skins" then
					Kit.box(b.sheet, 0, 0, { w = bw, h = if open then 46 else 32, color = o.swatch, z = 2 })
				else
					Kit.text(b.sheet, o.icon, 0, 6, { w = bw, h = 38, size = 25, align = "center", z = 3 })
				end
				if on then
					Kit.marked(b.sheet)
				end
				Kit.text(
					b.sheet,
					lang(o.name),
					3,
					if open then 49 else 34,
					{ w = bw - 6, h = 20, size = 14, align = "center", fit = true, z = 3 }
				)
				if not open then
					Kit.text(
						b.sheet,
						if o.season then T.locked(levelFor(`{id}/{o.id}`)) else T.inShop,
						3,
						54,
						{ w = bw - 6, h = 16, size = 12, align = "center", fit = true, plain = true, z = 3 }
					)
				end
			end
		end)
		local no = table.find(IDS, id) or 1
		slot("list", holder, `{rack}/{id}`, no * 2 + (if rack == "skins" then 0 else 1), "turn")
		local extra = if look.accessory == "none" then "" else ` ＋ {lang(accessoryOf(look).name)}`
		local level = if trial then levelFor(`{id}/{trial}`) else 0
		local good = if trial and level == 0 then `{id}/{trial}` else nil
		local deal
		if good then
			deal = {
				T.seeShop,
				function()
					shelf, goodId = "skin", good
					menus.open("shop", true)
				end,
			}
		elseif trial then
			deal = {
				T.seeSeason,
				function()
					seen = level
					menus.open("season", true)
				end,
			}
		else
			deal = {
				T.done,
				function()
					back.custom()
				end,
			}
		end
		detailCard({
			tone = tone,
			bottom = stripH,
			deco = grid("#96cde2"),
			key = `{id}/{look.skin}/{look.accessory}`,
			order = no * 1000 + (List.findIndex(SKINS[id], function(o)
				return o.id == look.skin
			end) or 0) * 20 + (List.findIndex(ACCESSORIES, function(o)
				return o.id == look.accessory
			end) or 0),
			what = T.names[id],
			state = if trial then T.trying else "",
			note = `{lang(skinOf(id, look).name)}{extra}\n{if trial then "" else T.dressNote}`,
			news = if good then T.balance(Shop.itemOf("skin", good).price) elseif trial then T.locked(level) else "",
			deal = deal,
		})
		stand(id, { place = PLACE_OF.custom, turning = true }, stripH - 12)
	end

	-- ---- キャラ選び：更衣室で、選んだキャラが真ん中に立つ。もう一度押すか、右のボタンで始める

	function draw.char()
		local T = Strings.T
		local tone = TONE.char
		local id = lastChar()
		local own = PERSONA[id].color
		dress(menuLooks())
		heading(T.back, T.chooseChar, function()
			back.char()
		end)
		local function go()
			api.play()
		end
		local stripH = castStrip(tone, function(c)
			if c == id then
				go()
				return
			end
			remember({ lastChar = c })
			api.ask("char", c)
			render(`who/{c}`)
			renderer.cheer()
		end)
		-- 名前を一番大きく
		local x, w = columns()
		local hail = Kit.box(screen, x, 84, { w = w + 60, h = 10, name = "Hail", z = 2 })
		local role = T.roles[id]
		local rw = Kit.measure(role, 16) + 32
		local a = Kit.paper(hail, 0, 0, { w = rw, h = 30, color = own, turn = -2 })
		Kit.text(a, role, 0, 0, { w = rw, h = 29, size = 16, align = "center" })
		local size = math.min(math.clamp(at.W * 0.064, 34, 84), 84 * (w + 40) / math.max(1, Kit.measure(T.names[id], 84) + 32))
		local nw = Kit.measure(T.names[id], size) + 34
		local n = Kit.paper(hail, 0, 40, { w = nw, h = size * 1.2, color = tone.paper, turn = -2 })
		Kit.text(n, T.names[id], 0, 0, { w = nw, h = size * 1.16, size = size, align = "center" })
		local lines = Kit.lines(T.traits[id], 17, w - 32)
		local p = Kit.paper(hail, 0, 54 + size * 1.2, { w = w, h = lines * 23 + 12, color = tone.paper, turn = -2 })
		Kit.text(p, T.traits[id], 16, 5, { w = w - 32, size = 17, wrap = true })
		slot("hail", hail, id, table.find(IDS, id) or 1, "slip")

		local sig = CHARACTERS[id].signature
		local best = save.best[`live/{id}`]
		detailCard({
			tone = tone,
			bottom = stripH,
			deco = grid("#96cde2"),
			key = id,
			order = table.find(IDS, id),
			head = T.goodAt,
			what = Strings.foulName(sig),
			note = Strings.foulNote(sig),
			news = if best then `{string.rep("★", best.stars)} {T.best(best.points)}` else "",
			deal = { T.goWith(T.names[id]), go },
		})
		stand(id, { place = "locker" }, stripH - 12)
	end

	-- ---- ラウンドの合間：前のラウンドの結果、次の鬼、共通犯則の選択

	local function good(r): boolean
		return r.outcome == "escaped" or r.outcome == "sweep"
	end
	local function summary(r)
		local T = Strings.T
		local out = {
			`{T.rank} {T.rankOf(r.rank, r.runners)}`,
			`{T.survived} {T.sec(math.floor(r.survived))}`,
			`{T.fouls} {r.fouls}`,
			`{T.unseenFouls} {r.unseenFouls}`,
			`{T.penalties} {r.penalties}`,
		}
		if (r.caught or 0) > 0 then
			table.insert(out, `{T.caughtN} {r.caught}`)
		end
		if r.tricks > 0 then
			table.insert(out, `{T.pays.trick} +{r.tricks}`)
		end
		return table.concat(out, "　")
	end
	local function speech(str: string)
		local w = Kit.measure(str, 21) + 40
		local f =
			Kit.paper(screen, math.min(at.W * 0.57, at.W - w - 16), 78, { w = w, h = 44, color = "#ffffff", turn = 2, z = 3 })
		Kit.text(f, str, 0, 0, { w = w, h = 43, size = 21, align = "center" })
	end
	local countLabel = nil
	function draw.ready()
		local T = Strings.T
		local r = news and news.result
		local me = info and info.me or lastChar()
		local x = math.max(20, api.topLeft() / at.scale + 10)
		page:button(screen, x, 14, {
			id = "back",
			w = 150,
			h = 48,
			text = T.quit,
			size = 17,
			area = "header",
			turn = -1,
			press = function()
				back.ready()
			end,
		})
		-- 小さな黒板
		local function board(bx, str, size)
			local w = Kit.measure(str, size) + 36
			local f = Kit.paper(screen, bx, 14, { w = w, h = 50, color = "#2c5646", turn = -1.5 })
			Kit.box(f, 0, 45, { w = w, h = 5, color = "#b98a55" })
			Kit.text(f, str, 0, 0, { w = w, h = 45, size = size, color = "#f4fbef", align = "center" })
			return bx + w + 14
		end
		x = board(x + 178, T.round(math.min(SPEC.rounds, (info and info.no or 0) % SPEC.rounds + 1), SPEC.rounds), 26)
		local marks = {}
		for i = 1, SPEC.rounds do
			local m = info and info.marks[i]
			table.insert(marks, if m == nil then "・" elseif m then "○" else "×")
		end
		board(x, table.concat(marks, " "), 24)

		listCard({
			deco = tapeTop("#f0a096"),
		}, function(f, s)
			if r then
				s.text(T[r.outcome], { size = 44, color = if good(r) then GREEN else RED, fit = true })
				s.text(summary(r), { size = 14, wrap = true, plain = true })
			else
				s.text(T.noResult, { size = 15, wrap = true, plain = true })
			end
			local id = news and news.nextOniId
			if id then
				local y = s.room(72)
				Portrait.place(f, id, info and info.roster[id].look, -4, y - 4, 76)
				Kit.text(
					f,
					if id == me then T.youOni else T.nextOni(T.names[id]),
					78,
					y,
					{ w = s.w - 78, h = 70, size = 25, fit = true }
				)
			end
			for _, foe in news and news.foes or {} do
				s.text(T.grudge(T.names[foe]), { size = 14.5, wrap = true, color = RED })
			end
			-- 逃げる側は共通犯則を3つとも使えるので、一覧を見せるだけ
			s.text(T.chooseFoul.run, { size = 14, alpha = 0.75 })
			local keys = if how == "pad"
				then { "X", "B", "Y", "RB" }
				elseif how == "touch" then {}
				else { T.mouse.L, T.mouse.R, "Q", "E" }
			local kinds = List.concat(Config.RUNNER_KIT, { CHARACTERS[me].signature })
			for i, kind in kinds do
				local note = Strings.foulNote(kind)
				local wide = s.w - 24
				local n = Kit.lines(note, 12, wide)
				local h = 48 + n * 16
				local c = Kit.box(f, 0, s.room(h), { w = s.w, h = h, color = "#fffef8" })
				s.y -= 2
				Kit.rule(c, 18, "#4678be", 0.18)
				Kit.box(c, 5, 0, { w = 1, h = h, color = Kit.BUTTON, alpha = 0.5 })
				local kx = 14
				if keys[i] then
					local kw = Kit.measure(keys[i], 12) + 12
					local cap = Kit.box(c, kx, 7, { w = kw, h = 20, color = INK })
					Kit.text(cap, keys[i], 0, 0, { w = kw, h = 20, size = 12, color = "#ffffff", align = "center" })
					kx += kw + 8
				end
				Kit.text(c, Strings.foulName(kind), kx, 5, { w = s.w - kx - 6, h = 24, size = 17, fit = true })
				Kit.text(c, note, 14, 28, { w = wide, size = 12, wrap = true, plain = true })
				Kit.text(
					c,
					T.cost(FOULS[kind].stamina, FOULS[kind].infamy),
					14,
					h - 18,
					{ w = wide, h = 15, size = 12, color = RED }
				)
			end
		end)
		detailCard({
			key = "ready",
			deco = tapeTop(nil),
			extra = function(f, s, w)
				countLabel = s.text(T.nextIn(0), { size = 21, color = RED, fit = true })
				s.text(T.pickOni, { size = 14, wrap = true, alpha = 0.8 })
				for _, kind in Config.ONI_FOULS do
					local on = kind == save.common
					local y = s.room(36)
					s.y -= 3
					local b = page:button(f, 0, y, {
						id = `common/{kind}`,
						w = w,
						h = 36,
						area = "detail",
						flat = true,
						color = if on then MARK else Kit.CELL,
						press = function()
							remember({ common = kind })
							api.ask("common", kind)
							render(`common/{kind}`)
						end,
					})
					if on then
						Kit.marked(b.sheet)
					end
					Kit.text(b.sheet, Strings.foulName(kind), 14, 0, { w = w - 20, h = 35, size = 16, fit = true, z = 3 })
				end
				s.text(Strings.foulNote(save.common), { size = 13, wrap = true, plain = true })
				local y = s.room(48)
				page:button(f, 0, y, {
					id = "change",
					w = w,
					h = 48,
					text = T.change,
					size = 17,
					area = "detail",
					press = function()
						menus.open("char")
					end,
				})
			end,
		})
		local act = if r then (if good(r) then "win" else "lose") else nil
		if act then
			speech(T[if act == "win" then "winLines" else "caughtLines"][me])
		end
		stand(me, { act = act, stage = info and Stages.STAGES[info.stage] })
	end

	-- ---- 3ラウンドの成績：左に通知表、右に賞状

	function draw.final()
		local T = Strings.T
		local e = final.eval
		local me = final.seat
		local act = if e.won > 0 or e.stars >= 2 then "win" else "lose"
		local starLabels = {}
		listCard({
			middle = true,
			color = "#f7f4e6",
			deco = function(paper, holder, w)
				Kit.box(paper, 0, 0, { w = w, h = 10, color = "#2f5f8f" })
				Kit.tape(holder, w / 2, 0, 76, 21, -3)
			end,
		}, function(f, s)
			s.gap(6)
			s.text(`{T.names[me]}  {T.stages[final.stage][1]}`, { size = 26, fit = true })
			local size = math.min(84, s.w / 3.4)
			local y = s.room(size * 1.1)
			for i = 1, 3 do
				local on = i <= e.stars
				local l = Kit.text(f, "★", s.w / 2 + (i - 2) * size * 1.08, y + size * 0.55, {
					w = size * 1.2,
					h = size * 1.2,
					ax = 0.5,
					ay = 0.5,
					size = size,
					color = if on then "#f2a100" else "#dccfb6",
					align = "center",
				})
				if on then
					table.insert(starLabels, l)
				end
			end
			for i, r in
				{
					{ T.wins.run, `{e.won} / {final.rounds}` },
					{ T.caughtN, tostring(e.caught or 0) },
					{ T.fouls, tostring(e.fouls) },
					{ T.unseenFouls, tostring(e.unseenFouls) },
					{ T.penalties, tostring(e.penalties) },
					{ T.score, `{e.score}{if final.best then "  " .. T.newBest else ""}` },
				}
			do
				local c = Kit.box(f, 0, s.room(32), { w = s.w, h = 32, color = INK, alpha = if i % 2 == 1 then 0.07 else 0 })
				s.y -= 8
				Kit.box(c, 0, 31, { w = s.w, h = 1, color = INK, alpha = 0.3 })
				Kit.text(c, r[1], 10, 0, { w = s.w * 0.55, h = 31, size = 17, plain = true, fit = true })
				Kit.text(c, r[2], s.w * 0.45, 0, { w = s.w * 0.55 - 10, h = 31, size = 17, align = "right", fit = true })
			end
		end)
		local paid = final.paid
		detailCard({
			key = "final",
			middle = true,
			color = "#fffdf0",
			deco = function(paper, _, w, h)
				Kit.stripes(paper, 0, 10, "#cf9a2c", "#f3d684", 7)
				Kit.stripes(paper, h - 10, 10, "#cf9a2c", "#f3d684", 7)
			end,
			extra = function(f, s, w)
				s.text(T.earned(paid.total), { size = 40, color = RED, fit = true })
				s.text(T.total(final.points), { size = 14 })
				local parts = {}
				for _, k in { "clear", "score", "taunt", "trick", "bonus" } do
					if (paid[k] or 0) > 0 then
						table.insert(parts, `{T.pays[k]} {paid[k]}`)
					end
				end
				s.text(table.concat(parts, " + "), { size = 12, wrap = true, plain = true, alpha = 0.85 })
				local rows = { if final.xp > 0 then T.seasonUp(final.xp) else T.seasonDone }
				for _, g in final.gained do
					table.insert(
						rows,
						T.reward(
							if Season.rewardKey(g.reward) and g.points > 0 then T.balance(g.points) else rewardName(g.reward)
						)
					)
				end
				s.text(table.concat(rows, "　"), { size = 13, wrap = true, color = GREEN })
				if news and news.nextOniId then
					s.text(
						if news.nextOniId == (info and info.me) then T.youOni else T.nextOni(T.names[news.nextOniId]),
						{ size = 15, wrap = true }
					)
				end
				countLabel = s.text(T.nextIn(0), { size = 14, fit = true })
				local y = s.room(72)
				page:button(f, 0, y, {
					id = "again",
					w = w,
					h = 72,
					text = T.again,
					size = 27,
					color = Kit.BUTTON,
					ink = "#ffffff",
					hover = "#e5424d",
					press = function()
						final = nil
						menus.show("ready")
					end,
				})
				y = s.room(46)
				page:button(f, 0, y, {
					id = "home",
					w = w,
					h = 46,
					text = T.toHome,
					size = 17,
					press = function()
						api.quit()
					end,
				})
			end,
		})
		speech(T[if act == "win" then "winLines" else "caughtLines"][me])
		stand(me, { act = act, stage = Stages.STAGES[final.stage], place = "podium" }, 74, 46)
		if final.fresh then
			final.fresh = false
			for i, l in starLabels do
				local zoom = Instance.new("UIScale")
				zoom.Parent = l
				l.Visible = false
				Kit.animate(0.42, function(t)
					l.Visible = t > 0
					zoom.Scale = 3 - 2 * Kit.spring(t)
					l.Rotation = 40 * (1 - Kit.spring(t))
				end, nil, (i - 1) * 0.22 + 0.05)
			end
		end
	end

	-- ---- 一時停止。試合は止まらず、その間は AI が代わる

	function draw.pause()
		local T = Strings.T
		Kit.box(screen, -at.W, -at.H, { w = at.W * 3, h = at.H * 3, color = INK, alpha = 0.45, z = 0 })
		local cx, cy = at.W / 2, at.H / 2
		local w = Kit.measure(T.paused, 60) + 80
		local f = Kit.paper(screen, cx, cy - 130, { w = w, h = 92, color = "#2c5646", turn = -2, ax = 0.5, ay = 0.5 })
		Kit.box(f, 0, 86, { w = w, h = 6, color = "#b98a55" })
		Kit.text(f, T.paused, 0, 0, { w = w, h = 86, size = 60, color = "#f4fbef", align = "center" })
		for i, o in
			{
				{ "resume", T.resume, api.resume, Kit.BUTTON, "#ffffff", "#e5424d" },
				{ "quit", T.quit, api.quit, Kit.PAPER, INK, "#fff0b8" },
			}
		do
			local b = page:button(screen, cx - 170, cy - 66 + (i - 1) * 84, {
				id = o[1],
				w = 340,
				h = 72,
				text = o[2],
				size = 26,
				color = o[4],
				ink = o[5],
				hover = o[6],
				turn = -2,
				press = o[3],
			})
			Kit.tape(b.holder, 170, 0, 58, 17, -3)
		end
		Kit.text(
			screen,
			T.awayNote,
			cx,
			cy + 118,
			{ w = 700, h = 26, ax = 0.5, ay = 0.5, size = 16, color = "#ffffff", align = "center", edge = INK, turn = -2 }
		)
	end

	-- ---- 画面の移り変わり

	function menus.show(state: string, focus: string?)
		menus.state = state
		countLabel = nil
		Sound.scene(state)
		local first = ({
			title = "start",
			settings = `volume/{volume}`,
			char = "deal",
			pause = "resume",
			final = "again",
			ready = `common/{save and save.common}`,
		})[state]
		render(focus or first)
	end
	-- keep: 選んでいた物を残したまま開く
	function menus.open(name: string, keep: boolean?)
		if not keep then
			if name == "shop" then
				goodId = nil
			elseif name == "season" then
				seen = nil
			end
			trial = nil
		end
		dealNews = nil
		local focus = nil
		if name == "shop" and goodId then
			focus = `good/{goodId}`
		elseif name == "season" and seen then
			focus = `step/{seen}`
		end
		menus.from = if name == "char" then menus.state else menus.from
		menus.show(name, focus or (if name ~= "char" then name else nil))
	end
	local function toTitle(focus: string)
		return function()
			menus.show("title", focus)
		end
	end
	back.shop, back.season, back.custom = toTitle("to/shop"), toTitle("to/season"), toTitle("to/custom")
	back.settings = toTitle("config")
	function back.char()
		if menus.from == "ready" and info and info.playing then
			menus.show("ready")
		else
			menus.show("title", "start")
		end
	end
	function back.ready()
		api.quit()
	end
	back.final = back.ready
	function back.pause()
		api.resume()
	end

	-- ---- 外からの知らせ

	function menus.setSave(next)
		local first = save == nil
		save = next
		if first then
			volume = next.volume
			menus.show(menus.state)
		elseif menus.state ~= "play" and menus.state ~= "pause" then
			render()
		end
	end
	function menus.setKept(on: boolean)
		kept = on
	end
	function menus.setRound(next)
		info = next
	end
	function menus.setNews(next)
		news = next
		if next.final then
			final = next.final
			final.fresh = true
		end
	end
	function menus.hasFinal(): boolean
		return final ~= nil
	end
	function menus.dropFinal()
		final = nil
	end
	function menus.menuLooks()
		return save and menuLooks() or {}
	end
	function menus.save()
		return save
	end
	-- device: 最後に使った物
	function menus.setHow(device: string)
		how = device
		page:show(how == "keys" or how == "pad")
		showHints()
		if menus.state == "ready" then
			render()
		end
	end
	function menus.resize(w: number, h: number, left: number?, right: number?)
		at.resize(w, h, left, right)
		render()
	end
	-- left: 次のラウンドまでの秒
	function menus.step(dt: number, left: number)
		clock += dt
		for _, o in floating do
			local y = math.sin((clock + o.delay) / o.time * math.pi * 2) * 2.5
			o.b.holder.Position = UDim2.fromOffset(o.x, o.y + y)
		end
		if logo then
			logo.sly(renderer.sly())
		end
		if countLabel then
			local str = Strings.T.nextIn(math.max(0, math.ceil(left)))
			if countLabel.Text ~= str then
				countLabel.Text = str
			end
		end
	end

	-- ---- キーとコントローラー

	local function beside(list, now, by: number)
		local i = table.find(list, now)
		if not i then
			return if by > 0 then list[1] else list[#list]
		end
		return list[(i - 1 + by) % #list + 1]
	end
	function menus.move(dx: number, dy: number)
		page:show(true)
		page:move(dx, dy)
	end
	function menus.ok()
		page:press()
	end
	function menus.back()
		if back[menus.state] then
			back[menus.state]()
		end
	end
	function menus.flip(what: string, by: number)
		way = by
		local state = menus.state
		if what == "page" and PLACE_OF[state] then
			menus.open(beside({ "shop", "season", "custom" }, state, by))
		elseif what == "part" then
			if state == "shop" then
				shelf, goodId = beside(SHELF_ORDER, shelf, by), nil
				render(`shelf/{shelf}`)
			elseif state == "season" then
				local level = Season.levelOf(Season.current(save, api.time()).xp)
				seen = ((seen or math.min(level + 1, #TRACK)) - 1 + by) % #TRACK + 1
				render(`step/{seen}`)
			elseif state == "custom" then
				rack = if rack == "skins" then "accessories" else "skins"
				render(`rack/{rack}`)
			elseif state == "settings" then
				guide = beside({ "keys", "pad", "rules" }, guide, by)
				render(`guide/{guide}`)
			end
		end
		way = 0
	end
	function menus.scroll(amount: number)
		for _, o in if screen then screen:GetDescendants() else {} do
			if o:IsA("ScrollingFrame") and o.ScrollingEnabled then
				local far = math.max(0, o.CanvasSize.Y.Offset - o.Size.Y.Offset)
				o.CanvasPosition = Vector2.new(0, math.clamp(o.CanvasPosition.Y + amount, 0, far))
			end
		end
	end
	menus.page = page
	return menus
end

return Menus
