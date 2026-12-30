-- 試合の状態を読んで、3Dの部品とカメラを動かす。試合の状態は変えない（元の renderer.js）。
-- サーバーには景色も体も無く、部品はすべてこの端末の中だけにある。
local Lighting = game:GetService("Lighting")
local Workspace = game:GetService("Workspace")

local Animate = require("./Animate")
local Camera = require("./Camera")
local Characters = require("./Characters")
local ConeView = require("./ConeView")
local Config = require("../Logic/Config")
local Cosmetics = require("./Cosmetics")
local Effects = require("./Effects")
local EMOTE_POSES = require("./Emotes").EMOTE_POSES
local List = require("../Logic/List")
local LogicCharacters = require("../Logic/Characters")
local Persona = require("./Persona")
local Places = require("./Places")
local Props = require("./Props")
local Scene = require("./Scene")
local Shapes = require("./Shapes")
local Shop = require("../Meta/Shop")
local Sound = require("./Sound")
local StageMesh = require("./StageMesh")
local Stages = require("../Logic/Stages")
local Strings = require("../Meta/Strings")
local Terrain = require("../Logic/Terrain")
local Title = require("./TitleScene")

local CHARACTERS, CHARACTER_IDS = LogicCharacters.CHARACTERS, LogicCharacters.CHARACTER_IDS
local FOULS, TUNE = Config.FOULS, Config.TUNE
local PERSONA, FLAIR = Persona.PERSONA, Persona.FLAIR
local PLACES = Places.PLACES
local HERO, LOOP = Title.HERO, Title.LOOP
local SCHOOLYARD = Stages.SCHOOLYARD
local concealed, surfaceAt = Terrain.concealed, Terrain.surfaceAt
local animate, jolt = Animate.animate, Animate.jolt
local SFX = Sound.SFX
local U = Scene.U

local SLY_TIME = 1.1 -- 犯則の瞬間から悪い顔を続ける時間
local FEAR = 135 -- 鬼がこれより近いと怯える
local TO_CAMERA = { x = 0, y = 1 }
local JAB = 7 -- 手前のキャラがパンチを見せる周期（秒）
local random = math.random

local DAY = { fog = Shapes.hex("#cfe8ec"), tint = Color3.new(1, 1, 1) }
local DUSK = { fog = Shapes.hex("#4a0f33"), tint = Shapes.hex("#ff9aa8") }

-- hud: HUD の部品（floats と bubbles と banner を渡して描いてもらう）
local function createRenderer(hud)
	local field = Instance.new("Folder")
	field.Name = "Game"
	field.Parent = Workspace

	local tint = Instance.new("ColorCorrectionEffect")
	tint.Parent = Lighting
	local blur = Instance.new("BlurEffect")
	blur.Size = 0
	blur.Parent = Lighting

	local b = SCHOOLYARD.bounds
	local eye = Camera.createCamera(b)
	local camera = eye.camera

	-- ステージの景色は、初めて使うときに作り、あとは出し入れするだけにする。広さはどれも同じ
	local grounds = {}
	local ground
	local function useStage(stage)
		local next = grounds[stage.id]
		if next and next == ground then
			return
		end
		if ground then
			ground.folder.Parent = nil
		end
		if not next then
			next = StageMesh.createStage(Stages.STAGES[stage.id], field)
			grounds[stage.id] = next
		end
		ground = next
		ground.folder.Parent = field
	end

	local cone = ConeView.createCone(field)
	local effects = Effects.createEffects(field)
	local props = Props.createProps(field)
	local places = Places.createPlaces(field)

	-- 足元の輪：プレイヤーは白、鬼は赤。物陰でも場所が分かるよう、隠れた部分も薄く出す
	local function marker(color: string)
		local model = Instance.new("Model")
		model.Name = "Ring"
		local g = Scene.group()
		Scene.attach(
			g,
			Shapes.ring(color, 20.5, 1.7, nil, { 90, 0, 0 }, { 1, 1, 1 }),
			model,
			{ alpha = 0.05, shadow = false, material = Enum.Material.Neon }
		)
		local ghost = Instance.new("Highlight")
		ghost.Adornee = model
		ghost.FillColor = Shapes.hex(color)
		ghost.FillTransparency = 0.78
		ghost.OutlineTransparency = 1
		ghost.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop
		ghost.Parent = model
		model.Parent = field
		return g
	end
	local meRing = marker("#ffffff")
	local oniRing = marker("#ff2536")

	-- 足元の丸い影。高く浮くほど小さくなる
	local shades = Instance.new("Folder")
	shades.Name = "Shades"
	shades.Parent = field

	local cast = {} -- { [名前] = キャラ }
	local looks = {} -- キャラごとの着せ替え { [id] = { skin, accessory } }
	local function lookKey(id)
		return looks[id] and `{looks[id].skin}/{looks[id].accessory}` or "none"
	end
	local function actor(id: string, model: string?)
		local ch = cast[id]
		if not ch then
			local of = model or id
			ch = Characters.createCharacter(of, looks[of], field)
			ch.model, ch.key = of, lookKey(of)
			ch.sly, ch.mad, ch.flairLeft = 0, 0, 0
			ch.shade = Scene.group()
			Scene.attach(
				ch.shade,
				{ Shapes.ball("#1e1428", { 27, 0.5, 25 }), Shapes.ball("#1e1428", { 19, 0.8, 17 }) },
				shades,
				{ alpha = 0.8, shadow = false }
			)
			cast[id] = ch
		end
		return ch
	end
	-- 着せ替えを反映する。見た目が変わるキャラだけ作り直す
	local function dress(next)
		looks = next
		for id, ch in table.clone(cast) do
			if ch.key ~= lookKey(ch.model) then
				ch.folder:Destroy()
				Scene.eachPart(ch.shade, function(p)
					p:Destroy()
				end)
				cast[id] = nil
				local fresh = actor(id, ch.model)
				fresh.sly, fresh.mad, fresh.flair, fresh.flairLeft = ch.sly, ch.mad, ch.flair, ch.flairLeft
			end
		end
	end

	local floats, bubbles, banner = {}, {}, nil
	local fakes = {} -- いま出ている葉っぱ人形
	local roster = {} -- だれがどのキャラか（エモートの種類を引く）
	-- 自分のあおり1回とギミック技1点あたりのポイント
	local mine = { pay = 0, stunt = 1 }
	local function emoteBy(id, kind)
		local r = roster[id]
		return r and r[kind] or (if kind == "taunt" then "tongue" else "wave")
	end
	local function say(id, emote, left)
		bubbles[id] = { text = Shop.emoteOf(emote).line[Strings.LANG], left = left }
	end
	local function float(str: string, a, color: string, lift: number?)
		table.insert(floats, { str = str, id = a.id, color = color, lift = lift or 0, age = 0, life = 1.3 })
	end
	local function pose(id, kind)
		local ch = actor(id)
		ch.flair, ch.flairLeft = FLAIR[kind][1], FLAIR[kind][2]
	end

	-- 固有犯則の見せ場：技の名前をキャラの色で出し、技ごとの粒を散らす
	local function showOff(a, kind)
		local special = kind == CHARACTERS[a.id].signature or kind == "slide2" or (kind == "slide" and a.again > 0)
		if not special then
			return
		end
		float(Strings.foulName(if kind == "slide" then "double" else kind), a, PERSONA[a.id].color, 26)
		if kind == "burrow" then
			effects.chips(a.x, a.y, "dirt", 18, a.z)
		elseif kind == "slide" then
			effects.chips(a.x, a.y, "streak", 8, a.z, a.face)
		elseif kind == "slide2" then
			effects.chips(a.x, a.y, "streak", 16, a.z, a.face)
			effects.burst(a.x, a.y, a.z)
		elseif kind == "decoy" then
			effects.splash(a.x, a.y, "leaf", 20)
			effects.dust(a.x, a.y, 16, 1.2, a.z)
		elseif kind == "roll" then
			effects.chips(a.x, a.y, "spark", 14, a.z)
		elseif kind == "cloud" then
			effects.chips(a.x, a.y, "stink", 16, a.z)
		elseif kind == "dive" then
			effects.chips(a.x, a.y, "feather", 12, a.z)
		end
		if FLAIR[kind] and kind ~= "burrow" then
			pose(a.id, kind)
		end
	end

	-- 決着がついたときの、そのキャラの勝ち負け。win / lose / nil（決着前、またはどちらでもない）
	local function verdict(world, a)
		if not world.result then
			return nil
		end
		if a.role == "oni" then
			return "lose"
		end
		return if world.result.outcomes[a.id] == "escaped" then "win" else nil
	end

	local ON = {}
	function ON.start(world, e, a, T, me)
		SFX.start()
		banner = { str = if me and me.role == "oni" then T.go.oni else T.go.run, left = 0.9 }
	end
	function ON.foul(world, e, a, T)
		actor(e.id).sly = SLY_TIME
		SFX[e.kind]()
		showOff(a, e.kind)
		if e.kind == "sand" then
			effects.sand(a.x, a.y, a.face)
		elseif e.kind == "lure" then
			props.wave(a.x, a.y, FOULS.lure.range)
			bubbles[a.id] = { text = T.help, left = 1.6 }
		elseif e.kind == "taunt" then
			say(a.id, emoteBy(a.id, "taunt"), 1.2)
		elseif e.kind ~= "punch" and e.kind ~= "reach" then
			effects.dust(a.x, a.y, 8, 1, a.z)
		end
	end
	function ON.hit(world, e, a, T, me, by)
		local t = by(e.targetId)
		if t and e.kind ~= "lure" then
			SFX.hit()
			jolt(actor(t.id), 0.2)
			effects.burst(t.x, t.y, t.z)
			effects.dust(t.x, t.y, 6, 1, t.z)
		end
		if random() < 0.35 and not a.isPlayer then
			bubbles[a.id] = { text = T.lines[a.id], left = 1.6 }
		end
	end
	function ON.spill(world, e, a, T)
		SFX.spill()
		if e.id == e.owner then
			float(T.spill, a, "#fff", 24)
		end
	end
	function ON.pickup()
		SFX.pickup()
	end
	function ON.seize(world, e, a, T)
		if not a.isPlayer then
			bubbles[a.id] = { text = T.struggling, left = 1.2 }
		end
		float(T.seized, a, "#ffc93d")
	end
	function ON.unhand(world, e, a, T)
		SFX.wriggle()
		bubbles[a.id] = nil
		float(T.wriggled, a, "#8ff0ac", 24)
	end
	function ON.shield(world, e, a, T)
		actor(a.id).sly = SLY_TIME
		SFX.shield()
		float(T.shield, a, "#ffe14d", 24)
	end
	function ON.trick(world, e, a, T)
		if not a.isPlayer then
			return
		end
		if e.paid > 0 then
			SFX.coin()
		end
		float(
			if e.paid > 0 then T.trick(T.tricks[e.kind], List.round(e.paid * mine.stunt)) else T.trickMax,
			a,
			if e.paid > 0 then "#ffe14d" else "#fff",
			48
		)
	end
	function ON.unseen(world, e, a, T)
		if a.isPlayer then
			float(T.unseen, a, "#b8f5c0")
		end
	end
	function ON.emote(world, e, a)
		say(a.id, emoteBy(a.id, "express"), 1.8)
	end
	function ON.taunt(world, e, a, T)
		if not a.isPlayer then
			return -- 自分の分だけ。ほかの人のポイントは出さない
		end
		if e.paid then
			SFX.coin()
			float(T.taunted(mine.pay), a, "#ffe14d", 24)
		else
			float(T.tauntMax, a, "#fff", 24)
		end
	end
	function ON.land(world, e, a) -- 地中から出た、または急降下から着地した
		jolt(actor(a.id), 0.35)
		effects.dust(a.x, a.y, 20, 1.5)
		if a.id == "dogu" then
			pose(a.id, "burrow")
			effects.chips(a.x, a.y, "dirt", 26)
		else
			effects.chips(a.x, a.y, "feather", 10)
		end
	end
	function ON.jump(world, e, a)
		SFX.jump(a.isPlayer)
	end
	function ON.landed(world, e, a)
		jolt(actor(a.id), 0.12)
		effects.dust(a.x, a.y, 5, 0.7, a.z)
	end
	function ON.rustle(world, e, a)
		SFX.rustle(a.isPlayer)
		effects.splash(a.x, a.y, "leaf")
	end
	function ON.chute(world, e, a)
		SFX.chute(a.isPlayer)
	end
	function ON.fling(world, e, a)
		SFX.fling()
		if e.wet then
			effects.splash(a.x, a.y, "water", 22)
		else
			effects.burst(a.x, a.y)
		end
	end
	function ON.gush()
		SFX.gush()
	end
	function ON.blow()
		SFX.blow()
	end
	function ON.drift(world, e, a)
		if not e.wet then
			effects.dust(a.x, a.y, 5, 0.8, a.z)
		end
	end
	function ON.spring(world, e, a)
		SFX.spring(a.isPlayer)
		effects.dust(a.x, a.y, 8, 1)
	end
	function ON.wade(world, e, a)
		SFX.wade(a.isPlayer)
		effects.splash(a.x, a.y, "water", 8)
	end
	function ON.dunk(world, e, a, T)
		SFX.crash()
		effects.splash(a.x, a.y, "water", 24)
		float(T.dunk, a, "#a8e4ff")
	end
	function ON.slip(world, e, a, T)
		SFX.slip()
		effects.splash(a.x, a.y, "water", 16)
		float(T.slip, a, "#a8e4ff")
	end
	function ON.drop(world, e, a, T)
		jolt(actor(a.id), 0.45)
		SFX.crash()
		effects.dust(a.x, a.y, 18, 1.6, a.z)
		float(T.drop, a, "#ffc93d")
	end
	function ON.grab(world, e, a, T)
		SFX.grab()
		if not a.isPlayer then
			bubbles[a.id] = { text = T.struggling, left = 1.2 }
		end
	end
	function ON.wriggle(world, e, a, T)
		actor(a.id).sly = SLY_TIME
		SFX.wriggle()
		bubbles[a.id] = nil
		float(T.wriggled, a, "#8ff0ac", 24)
	end
	function ON.rescue(world, e, a, T)
		bubbles[a.id] = nil
		float(T.rescued, a, "#8ff0ac", 24)
	end
	function ON.rumor(world, e, a, T)
		float(T.rumor(e.amount), a, "#ffc93d")
	end
	function ON.crash(world, e, a)
		jolt(actor(a.id), 0.45)
		SFX.crash()
		effects.dust(a.x, a.y, 14, 1.4)
	end
	function ON.witness(world, e, a, T)
		actor("hoo").mad = 1.6
		SFX.witness()
		float(T.seen(e.amount), a, "#ffd84d")
	end
	function ON.mark(world, e, a, T)
		bubbles.hoo = { text = T.saw, left = 1.8 }
	end
	function ON.penalty(world, e, a, T)
		bubbles.hoo = { text = T.saw, left = 1.8 }
		SFX.penalty()
		float(T.penalty, a, "#ff7b6b", 24)
	end
	function ON.tag(world, e, a, T)
		SFX.tag()
		jolt(actor(a.id), 0.3)
		bubbles[a.id] = { text = T.caughtLines[a.id], left = 2 }
		effects.burst(e.x, e.y, e.z)
		-- 捕まった人が次の鬼になる
		if a.isPlayer then
			SFX.lose()
			banner = { str = T.oni, left = 1.6 }
		else
			banner = { str = T.itIs(T.names[a.id]), left = 1.3 }
		end
	end
	function ON.over(world, e, a, T, me)
		local end_ = me and verdict(world, me)
		SFX[if end_ == "win" then "win" else "lose"]()
		if end_ == "win" then
			-- せりふは自分だけ（全員が話すと、吹き出しが重なって読めない）
			bubbles[me.id] = { text = T.winLines[me.id], left = 2 }
		end
	end

	-- 試合で起きたことを演出と音に変える
	local function react(world, events)
		local T = Strings.T
		local function by(id)
			return List.find(world.actors, function(a)
				return a.id == id
			end)
		end
		local me = List.find(world.actors, function(a)
			return a.isPlayer
		end)
		for _, e in events do
			local act = ON[e.type]
			if act then
				act(world, e, by(e.id), T, me, by)
			end
		end
	end

	-- 表情。スタンと転倒の目は animate 側で優先される
	local function moodOf(world, a, oni)
		local ch = actor(a.id)
		local end_ = verdict(world, a)
		local lock = a.lock and a.lock.kind
		if end_ == "win" then
			return "happy"
		elseif end_ == "lose" then
			return PERSONA[a.id].loseMood
		elseif ch.sly > 0 or lock == "grab" or a.seizing then
			return "foul"
		elseif lock == "held" or lock == "seized" or world.referee.markedId == a.id then
			return "scared"
		end
		return if a ~= oni
				and not oni.lock
				and List.hypot(a.x - oni.x, a.y - oni.y) < FEAR
				and not concealed(a)
			then "scared"
			else "normal"
	end
	-- 足元の輪は、跳んでいる間も着地する面に残す
	local function floorOf(world, a)
		return surfaceAt(world.stage, a.x, a.y, a.z).z
	end
	local TRAIL = { burrow = "dirt", roll = "spark", dive = "feather", slide2 = "streak" }
	local QUIET = List.set({ "dive", "chute", "taunt" })
	local function actOf(a, g, lock, throwing, flair)
		if a.motion then
			return a.motion.kind
		elseif g and lock ~= "fall" and lock ~= "stun" and lock ~= "held" then
			return if throwing then "hurl" else g.kind
		elseif lock then
			return lock
		end
		return if a.climbing then "climb" elseif a.air then "jump" else flair
	end
	local function poseAll(world, dt)
		local oni = List.find(world.actors, function(a)
			return a.role == "oni"
		end)
		for _, ch in cast do
			ch.sly = math.max(0, ch.sly - dt)
			ch.flairLeft = math.max(0, ch.flairLeft - dt)
		end
		for _, a in world.actors do
			local ch = actor(a.id)
			local lock = a.lock and a.lock.kind or (if a.seizing then "grab" else nil)
			if lock == "seized" then
				lock = "held" -- 掴みの姿は、タッチのときと同じ
			end
			local g = if lock == "penalty" then nil else a.gesture
			local end_ = verdict(world, a)
			local emote = nil
			if not end_ and not lock then
				emote = if a.motion and a.motion.kind == "taunt"
					then emoteBy(a.id, "taunt")
					elseif a.emote > 0 then emoteBy(a.id, "express")
					else nil
			end
			local flair = if ch.flairLeft > 0 and not a.air then ch.flair else nil
			ch.floor = floorOf(world, a)
			if ch.worn then
				ch.worn.visible = not a.bare
			end
			local throwing = g ~= nil and g.kind == "pitch"
			animate(ch, {
				x = a.x,
				y = a.y,
				z = if end_ then ch.floor else a.z,
				face = g and g.face or a.face,
				moving = a.moving and not end_,
				dashing = a.dashing,
				emote = emote,
				act = if emote then "emote" else end_ or actOf(a, g, lock, throwing, flair),
				punch = if g and (g.kind == "punch" or g.kind == "reach") then g.left / TUNE.gestureTime else 0,
				reach = if g and g.kind == "reach" then g.length or FOULS.reach.range else 62,
				oni = a.role == "oni",
				wobble = a.wobble > 0,
				mood = if emote then EMOTE_POSES[emote].mood else moodOf(world, a, oni),
			}, dt)
			if dt > 0 then
				local kind = a.motion and a.motion.kind
				if kind and not QUIET[kind] and not a.air and random() < 0.6 then
					if a.zone == "puddle" then
						effects.splash(a.x, a.y, "water", 1)
					else
						effects.dust(a.x, a.y, 1, 0.4, a.z)
					end
				end
				local trail = if kind == "slide" and a.id == "pyoko" then "streak" else kind and TRAIL[kind]
				if trail and random() < 0.7 then
					effects.chips(a.x, a.y, trail, 1, a.z, if trail == "streak" then a.face else nil)
				end
				if a.blind > 0 and random() < 0.25 then
					effects.sand(a.x, a.y, { x = 0, y = 0 }, 1)
				end
			end
		end
		props.update(world, dt, function(id)
			return Cosmetics.trinketOf(looks[id])
		end)
		-- 葉っぱ人形：タヌケルそっくりで、大きな葉っぱが目印。時間切れで、どろんと消える
		for i = #world.decoys + 1, #fakes do
			local d = fakes[i]
			effects.splash(d.x, d.y, "leaf", 16)
			effects.dust(d.x, d.y, 14, 1.1, d.z)
			actor(`decoy{i}`, d.owner).root.visible = false
		end
		fakes = world.decoys
		for i, d in fakes do
			local ch = actor(`decoy{i}`, d.owner)
			if ch.worn then
				ch.worn.visible = not List.find(world.actors, function(a)
					return a.id == d.owner
				end).bare
			end
			ch.floor = d.z
			animate(
				ch,
				{ x = d.x, y = d.y, z = d.z, face = TO_CAMERA, moving = false, dashing = false, oni = d.side == "oni" },
				dt
			)
			props.leafOver(i, d.x, d.z + 66 + math.sin(world.clock * 6) * 2, d.y)
		end
		local h = world.referee
		local hoo = actor("hoo")
		local moved = if hoo.at then List.hypot(h.x - hoo.at.x, h.y - hoo.at.y) else 0
		if dt > 0 then
			hoo.at = { x = h.x, y = h.y }
			hoo.mad = math.max(0, hoo.mad - dt)
		end
		hoo.floor = 0
		animate(hoo, {
			x = h.x,
			y = h.y,
			face = { x = math.cos(h.view), y = math.sin(h.view) },
			moving = moved > 0.05,
			dashing = false,
			mood = if hoo.mad > 0 then "angry" else "normal",
		}, dt)
		if hoo.setLens then
			hoo.setLens(h.markedId ~= nil)
		end

		local me = List.find(world.actors, function(a)
			return a.isPlayer
		end)
		local watch = me or oni
		Scene.set(meRing.position, watch.x, 1.2 + floorOf(world, watch), watch.y)
		Scene.set(oniRing.position, oni.x, 1.2 + floorOf(world, oni), oni.y)
		return watch
	end

	-- メニュー：選んでいるキャラ1体を、その画面の「場所」に大きく立たせる
	local scenePose = nil -- 決着の後：'win' か 'lose' の仕草を見せ続ける
	local sceneStage = SCHOOLYARD
	local hero = "pyoko"
	local onTitle = false -- タイトル（と設定）では全員集合の場面、ほかのメニューでは1体だけ
	local quiet = false -- 設定を読んでいる間は、悪だくみの場面を飛ばす
	local demo = nil -- ショップで試しに見せているエモート
	local window = nil -- キャラを収める窓（画面の中の位置）
	local place = nil -- いる場所（Places）。nil ならステージの中
	local turning = false -- カスタマイズ画面では、ゆっくり回して全身を見せる
	local clock = 0
	local cheer = 0
	-- 悪だくみの間だけ、背景を赤黒く沈めて、手前のキャラを浮かび上がらせる
	local gloom = 0
	local function setGloom(k: number)
		gloom = k
		Lighting.FogColor = DAY.fog:Lerp(DUSK.fog, k)
		tint.TintColor = DAY.tint:Lerp(DUSK.tint, k * 0.55)
		tint.Brightness = -0.06 * k
		tint.Contrast = 0.16 * k
	end
	local function fog(near: number, far: number)
		Lighting.FogStart, Lighting.FogEnd = near * U, far * U
	end
	local function only(name: string?)
		for id, ch in cast do
			ch.root.visible = if name then id == name else string.sub(id, 1, 5) ~= "decoy"
		end
	end
	local function showFront(on: boolean)
		if ground.around.front then
			ground.around.front.Parent = if on then ground.around.group else nil
		end
	end

	local function poseTitle(dt)
		for _, id in CHARACTER_IDS do
			actor(id)
		end
		actor("hoo")
		only(nil)
		local was = clock
		clock += dt
		if quiet and clock % LOOP > Title.AWAY then
			clock = 0
		end
		cheer = math.max(0, cheer - dt)
		local now = Title.beat(clock)
		local all = Title.titleCast(clock, { camera = HERO.x - 40 })
		local order = List.concat(
			{ hero },
			List.filter(CHARACTER_IDS, function(id)
				return id ~= hero
			end),
			{ "hoo" }
		)
		for i, id in order do
			local ch = actor(id)
			ch.floor = all[i].z or 0
			animate(
				ch,
				if i == 1 and cheer > 0 then List.merge(all[1], { act = "win", punch = 0, mood = "happy" }) else all[i],
				dt
			)
			if dt > 0 and all[i].dashing and random() < 0.3 then
				effects.dust(all[i].x, all[i].y, 1, 0.4)
			end
		end
		local at = Title.impact(was, clock)
		if at then
			effects.burst(at.x, at.y)
		end
		if dt > 0 and random() < 0.05 then
			effects.splash(HERO.x - 200 + random() * 400, HERO.y - 60 - random() * 160, "leaf", 1)
		end
		showFront(false)
		setGloom(now.bad)
		local distance =
			eye.title(HERO.x, HERO.y - 24, { push = now.bad, shake = now.hit, drift = math.sin(clock * 0.35) })
		-- 手前の4体は霞まず、その奥から沈む
		fog(900 * ((distance + 48) / 900) ^ now.bad, 9000 * ((distance + 540) / 9000) ^ now.bad)
	end

	local function poseHome(dt)
		props.hide()
		for _, ch in cast do
			if ch.worn then
				ch.worn.visible = true
			end
		end
		if onTitle then
			poseTitle(dt)
			return
		end
		local ch = actor(hero)
		only(hero)
		clock += dt
		cheer = math.max(0, cheer - dt)
		local x, y = sceneStage.show[1], sceneStage.show[2]
		showFront(false)
		fog(900, 9000)
		local z = place and PLACES[place].lift or 0
		eye.home(x, y, window, z)
		ch.floor = z
		if scenePose then
			if dt > 0 and z > 0 and scenePose == "win" and random() < 0.35 then
				effects.chips(x + (random() - 0.5) * 190, y - 10 + random() * 40, "confetti", 1) -- 紙ふぶき
			end
			animate(ch, {
				x = x,
				y = y,
				z = z,
				face = { x = 0.12, y = 1 },
				moving = false,
				dashing = false,
				act = scenePose,
				mood = if scenePose == "win" then "happy" else PERSONA[hero].loseMood,
			}, dt)
			return
		end
		local t = clock % JAB
		local jab = not turning and not demo and t > JAB - 1.2 -- 悪い顔 → パンチ → 笑顔
		local punch = if jab then math.max(0, 1 - math.max(0, t - JAB + 0.6) / 0.4) else 0
		local a = math.pi / 2
			+ (
				if demo
					then -0.1
					elseif turning then math.sin(clock * 0.8) * 1.15
					else 0.12 + math.sin(clock * 0.5) * 0.22
			)
		animate(ch, {
			x = x,
			y = y,
			face = { x = math.cos(a), y = math.sin(a) },
			moving = false,
			dashing = false,
			idle = true,
			emote = demo,
			act = if demo and cheer <= 0
				then "emote"
				elseif cheer > 0 then "win"
				elseif jab and t > JAB - 0.6 and punch > 0 then "punch"
				else nil,
			punch = if t > JAB - 0.6 then punch else 0,
			mood = if demo and cheer <= 0
				then EMOTE_POSES[demo].mood
				elseif cheer > 0 or (not turning and clock > JAB and t < 1.4) then "happy"
				elseif jab then "foul"
				else "normal",
		}, dt)
	end

	local function project(id: string, height: number)
		local p = actor(id).root.position
		return eye.project(Vector3.new(p.x, p.y + height, p.z))
	end
	-- プレイヤーから見た方向（画面の右を x、上を y とする）と距離
	local function bearing(id: string)
		local p = actor(id).root.position
		local dx, dz = p.x - meRing.position.x, p.z - meRing.position.z
		local c, s = math.cos(eye.heading()), math.sin(eye.heading())
		return { x = dz * c - dx * s, y = dx * c + dz * s, far = List.hypot(dx, dz) }
	end

	-- world: 試合の状態。nil ならメニューの場面。aspect: 画面の縦横比
	local function render(world, dt: number, aspect: number)
		eye.resize(aspect)
		local overlay = world ~= nil
		meRing.visible, oniRing.visible = overlay, overlay
		useStage(if overlay then world.stage else sceneStage)
		local titled = onTitle and not overlay
		local at = if overlay or titled then nil else place
		places.show(
			if titled then "stall" else at,
			if titled then Title.TITLE_STALL else { x = sceneStage.show[1], z = sceneStage.show[2] }
		)
		ground.folder.Parent = if at and PLACES[at].inside then nil else field
		for _, q in ground.obstacles do
			if Title.CLEARED[q.o.kind] then
				q.folder.Parent = if not titled and (not at or at == "podium") then ground.folder else nil
			end
		end
		if ground.around.rail then
			ground.around.rail.Parent = if overlay then ground.around.group else nil -- メニューでは、手前の柵で足元を隠さない
		end
		if not titled then
			setGloom(0)
		end
		local seen = nil
		if overlay then
			only(nil)
			seen = poseAll(world, dt)
			meRing.visible = seen.isPlayer
			cone.update(world)
			showFront(true)
			fog(900, 2900)
			eye.follow(seen, dt)
			ground.update(seen, camera.position, dt, world)
			blur.Size = if seen.isPlayer and seen.blind > 0 then 18 else 0
			tint.TintColor = if seen.isPlayer and seen.blind > 0 then Shapes.hex("#f0d8a8") else DAY.tint
		else
			cone.hide()
			blur.Size = 0
			poseHome(dt)
			ground.update(nil, camera.position, dt)
		end
		effects.update(dt)
		for _, ch in cast do
			local p = ch.root.position
			local s = 1 / (1 + math.max(0, p.y - (ch.floor or 0)) * 0.03)
			ch.shade.visible = ch.root.visible
			Scene.set(ch.shade.position, p.x, (ch.floor or 0) + 0.7, p.z)
			Scene.set(ch.shade.scale, s, 1, s)
			Scene.pose(ch.root)
			Scene.pose(ch.shade)
		end
		Scene.pose(meRing)
		Scene.pose(oniRing)
		props.flush()
		Scene.flush()
		local cam = Workspace.CurrentCamera
		cam.CameraType = Enum.CameraType.Scriptable
		cam.FieldOfView = camera.fov
		cam.CFrame = camera.cf

		for i = #floats, 1, -1 do
			floats[i].age += dt
			if floats[i].age >= floats[i].life then
				table.remove(floats, i)
			end
		end
		for id, q in table.clone(bubbles) do
			q.left -= dt
			if q.left <= 0 then
				bubbles[id] = nil
			end
		end
		if banner then
			banner.left -= dt
			if banner.left <= 0 then
				banner = nil
			end
		end
		hud.rays(if titled then gloom else 0, if titled then project(hero, 40) else nil, clock)
		if overlay then
			hud.draw(world, seen, project, bearing, { floats = floats, bubbles = bubbles, banner = banner })
		else
			hud.hide()
		end
	end

	return {
		render = render,
		react = react,
		dress = dress,
		actor = actor,
		field = field,
		-- 席の様子（だれがどのキャラか、エモート）と、自分のポイントの倍率
		cast = function(next, own)
			roster = next
			if own then
				mine = own
			end
		end,
		-- メニューで手前に映すキャラ
		-- emote: そのエモートを続ける / title: 全員集合の場面にする / calm: その間、悪い顔の場面を出さない
		-- window: キャラを収める画面の中の窓（Camera の home の box） / place: いる場所（Places）
		showHero = function(id: string, o)
			o = o or {}
			local title = o.title == true
			if title ~= onTitle or (not title and (hero ~= id or turning ~= (o.turning == true))) then
				clock = if title then Title.START else 0
			end
			hero, turning, scenePose, onTitle, quiet = id, o.turning == true, o.act, title, o.calm == true
			sceneStage = if o.place and o.place ~= "podium" then SCHOOLYARD else o.stage or SCHOOLYARD
			demo, window, place = o.emote, o.window, o.place
		end,
		-- 画面の大きさが変わったとき、窓の位置だけを直す
		reframe = function(next)
			window = next
		end,
		-- 悪だくみの最中か（ロゴの顔を合わせるため）
		sly = function(): boolean
			return onTitle and Title.beat(clock).bad > 0.5
		end,
		cheer = function()
			cheer = 1.2
		end,
		heading = eye.heading,
		turn = eye.turn,
		-- ラウンドの始まり：プレイヤーの背後から鬼（自分が鬼なら場の中央）の方を見る
		reset = function(world, fresh: boolean)
			local oni = List.find(world.actors, function(a)
				return a.role == "oni"
			end)
			local me = List.find(world.actors, function(a)
				return a.isPlayer
			end) or oni
			eye.reset(me, if me == oni then { x = b.x + b.w / 2, y = b.y + b.h - 60 } else oni)
			if not fresh then
				return
			end
			for _, ch in cast do
				ch.sly, ch.mad, ch.flairLeft = 0, 0, 0
			end
			for i in fakes do
				actor(`decoy{i}`).root.visible = false
			end
			fakes, floats, bubbles, banner = {}, {}, {}, nil
			effects.reset()
			props.reset()
		end,
	}
end

return { createRenderer = createRenderer }
