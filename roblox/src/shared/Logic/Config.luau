-- ゲームの数値はすべてここに集約する（暫定採用）。距離の単位はワールドpx、時間は秒。
-- 指示書で値が指定されているもの
local SPEC = {
	roundTime = 90,
	rounds = 3,
	staminaMax = 100,
	dashCost = 20, -- 毎秒
	infamyMax = 100,
	infamyDecay = 2, -- 毎秒
	infamyDecayDelay = 3, -- 目撃直後に減衰しない時間
	markAt = 50,
	penaltyAt = 100,
	penaltyTime = 5,
	penaltyReset = 30,
}

-- 犯則の定義。「仮」の印がある項目は指示書に値がなく補ったもの（REPORT.md に一覧あり）。
-- 仮の項目：range / time / speed / cooldown（パンチの3秒を除く）と、固有犯則の stamina
local FOULS = {
	-- 共通：逃げる側
	punch = {
		side = "runner",
		stamina = 30,
		infamy = 35,
		stun = 2,
		missStiff = 0.4,
		cooldown = 3,
		range = 66,
		halfAngle = 1.05,
		knock = 260,
		knockTime = 0.3,
	},
	-- 仮
	slide = {
		side = "runner",
		stamina = 25,
		infamy = 30,
		stun = 1.5,
		wallFall = 0.8,
		cooldown = 2.5,
		range = 38,
		time = 0.45,
		speed = 340,
	},
	sand = { side = "runner", stamina = 15, infamy = 20, blind = 3, cooldown = 4, range = 130, halfAngle = 0.6 },
	kick = {
		side = "runner",
		stamina = 10,
		infamy = 15,
		cooldown = 3,
		range = 34,
		speed = 270,
		rollTime = 1.1,
		restTime = 4,
		stagger = 0.5,
	},
	-- 仮
	-- 共通：鬼側
	rocket = { side = "oni", stamina = 40, infamy = 30, wallStun = 1.2, cooldown = 4, time = 0.55, speed = 420 },
	trap = { side = "oni", stamina = 20, infamy = 20, trip = 1, max = 2, cooldown = 1.5, range = 20, armTime = 0.7 },
	phase = { side = "oni", stamina = 35, infamy = 35, unseenInfamy = 10, cooldown = 4, time = 0.6, speed = 300 },
	lure = { side = "oni", stamina = 15, infamy = 25, cooldown = 6, range = 290, time = 2.2, giveUp = 80 },
	reach = { side = "oni", stamina = 25, infamy = 30, missStiff = 0.6, cooldown = 3, range = 82 },
	-- キャラ固有（鬼でも逃げる側でも使える）
	burrow = { side = "any", stamina = 35, infamy = 30, trip = 1.5, time = 2, cooldown = 7, range = 46, speed = 270 },
	double = { side = "any", stamina = 25, infamy = 30, cooldown = 5, window = 1 }, -- 1段目は slide と同じ
	slide2 = { side = "any", stamina = 25, infamy = 40, stun = 1.5, wallFall = 0.8, range = 38, time = 0.45, speed = 340 },
	decoy = { side = "any", stamina = 15, infamy = 20, time = 3, cooldown = 8, range = 270 },
	roll = { side = "any", stamina = 25, infamy = 35, stun = 1.5, dizzy = 0.5, cooldown = 4, range = 42, time = 0.6, speed = 270 },
	cloud = { side = "any", stamina = 25, infamy = 30, time = 3, wobble = 2, cooldown = 8, range = 52 },
	-- あがき：つかまれた側が、鬼を振りほどく（Grab）。悪名は付くが、星とポイントには数えない（unscored）
	wriggle = { side = "runner", stamina = 20, infamy = 15, unscored = true },
	-- あおり：0.7秒その場を動けない。鬼（鬼なら逃走者）の近くでやり切り、見られなければポイント。星には数えない
	taunt = {
		side = "any",
		stamina = 10,
		infamy = 15,
		time = 0.7,
		cooldown = 4,
		range = 150,
		max = 5,
		speed = 0,
		unscored = true,
	},
	-- 仮
	-- 掴む（Seize）。当てるまでが seize、掴んだまま押すと hurl（投げ）、鬼の手を相手で受けると shield（盾）。すべて仮
	-- hold / holdOni: 掴んでいられる時間（相手が逃走者／鬼） mash: 連打1回で縮む時間 windup: 掴んでから投げられるまで
	-- drag: 引きずる間の足の速さの倍率 gap: 掴んだ相手との距離 swing: 相手を振り回す速さ（毎秒ラジアン）
	seize = {
		side = "any",
		stamina = 20,
		infamy = 20,
		missStiff = 0.4,
		cooldown = 5,
		range = 42,
		halfAngle = 1.05,
		hold = 1.8,
		holdOni = 1,
		playerPace = 0.8,
		mash = 0.12,
		windup = 0.25,
		breakStiff = 0.5,
		slippery = 0.8,
		drag = 0.55,
		gap = 26,
		swing = 9,
		shieldAngle = 1.4,
		unscored = true,
	},
	hurl = { side = "any", stamina = 10, infamy = 25, stun = 1.2, time = 0.4, speed = 330 },
	shield = { side = "any", stamina = 10, infamy = 15, unscored = true },
	dive = {
		side = "any",
		stamina = 25,
		infamy = 35,
		stun = 1,
		cooldown = 4,
		range = 36,
		time = 0.5,
		speed = 400,
		aim = 210,
		missStiff = 0.3,
	},
	-- 仮
	-- 落ちた小物を投げる（Trinkets）。拾うのは反則ではない。すべて仮
	-- range / halfAngle: この範囲の相手には、自動で狙いを合わせる
	pitch = {
		side = "any",
		stamina = 10,
		infamy = 10,
		stagger = 0.35,
		cooldown = 0,
		range = 200,
		halfAngle = 0.6,
		speed = 420,
		time = 0.5,
		unscored = true,
	},
	-- 場外からの投げ込み（Sideline）。捕まって抜けた者だけが使う。すべて仮
	lob = { side = "out", stamina = 15, infamy = 15, cooldown = 6, unscored = true },
}
-- 逃げる側がいつも持っている共通犯則（ボタンの並び順）
local RUNNER_KIT = { "punch", "slide", "sand" }
local ONI_FOULS = { "rocket", "trap", "phase", "lure", "reach" }

-- 指示書に値がないため補った仮の値（REPORT.md に一覧あり）
local TUNE = {
	radius = 13,
	runnerSpeed = 150,
	oniSpeed = 152,
	huntedSpeed = 160, -- おにモードの逃走者。人数が減る一方なので、少し速くして釣り合いを取る
	dashMul = 1.55,
	staminaRegenMove = 9,
	staminaRegenIdle = 16,
	exhaustedUntil = 15, -- スタミナ切れ後、ここまで回復しないとダッシュ再開不可
	tagRange = 30,
	countdown = 3, -- 開始時に鬼が動けない時間
	newOniFreeze = 1.5, -- 交代直後の鬼が動けない時間
	noTagBack = 3, -- 直前の鬼へタッチし返せない時間
	wakeGuard = 1, -- 起き上がった直後、犯則が効かない時間（連続ハメ防止）
	gestureTime = 0.25, -- 犯則のしぐさを見せる時間
	markTime = 8,
	propRadius = 14,
}

-- 場外からの投げ込み（仮の値。Sideline）
local SIDELINE = {
	gap = 14,
	seat = 58, -- 奥の柵の外の、柵からの距離と、座る間隔
	speed = 170, -- プレイヤーが柵に沿って動く速さ
	wait = 2, -- 場外に出てから、最初に投げられるまで
	max = 8, -- 1ラウンドに投げられる数
	air = 0.6,
	pace = 600, -- 落ちるまでの時間 = air + 距離 / pace
	lead = 0.8, -- 走っている相手の、どれだけ先を狙うか（1で、まっすぐ走り続ければ必ず当たる）
	aim = 0.5,
	blank = 260, -- 向きからこの角度までの相手を狙う。いなければ、この距離の所へ投げる
	spare = 5, -- 一度当たった相手に、次の投げ込みが効かない時間（だれが投げても）
	between = 2.5, -- AIどうしの投げ込みの間隔
	think = 4, -- AIが次に投げるまでの、余分な待ち時間の最大
	miss = 30, -- AIの狙いのずれ
	foe = 0.7, -- AIが鬼を狙う率。残りは逃走者を道連れにする
}
local LOBS = {
	paper = { radius = 26, stagger = 0.35 }, -- 紙玉：一番近い1体がよろける
	eraser = { radius = 42, wobble = 1 }, -- 黒板消し：粉を吸った全員がふらつく
}

-- 落ちた小物（仮の値。Trinkets）
local TRINKET = {
	chance = 0.5, -- 気絶・転倒したとき、身に着けた小物が落ちる率
	shake = 0.6, -- これより短い気絶・転倒では落ちない
	scatter = 30, -- 落ちる場所までの距離
	reach = 34, -- 拾える距離
	size = 8,
	lift = 16, -- 飛んでいる間の、投げた者の足元からの高さ
	seek = 140, -- AIの逃走者が、鬼が遠いときに拾いに行く距離
	grab = 0.5, -- AIが、手の届く小物を拾う率（考えるたび）
}

local EMOTE_TIME = 1.8 -- あおり以外のエモートの長さ。動くと途中でやめる
-- 装備したスキルで変わる倍率。何も付けていなければすべて1（プレイヤーだけに効く。中身は Meta/Shop）
-- regen: スタミナ回復 / dash: ダッシュの消費 / zone: あがきの当たりの幅 / decay: 悪名の減る速さ
-- hop: ジャンプの消費 / mash: 掴まれたときの連打の効き / rise: 転んでから起き上がる速さ / mire: 足場で遅くなる度合い（0.5なら、遅くなる分が半分）
local NO_PERKS = { regen = 1, dash = 1, zone = 1, decay = 1, hop = 1, mash = 1, rise = 1, mire = 1 }

-- 高さの動きとギミック（仮の値）。z は足元の高さ
local TERRAIN = {
	gravity = 900,
	jump = 250, -- 踏み切りの速さ。最高点は約35
	jumpCost = 8, -- スタミナ
	hop = 34, -- ジャンプで越えられる・乗れる高さの上限
	stepUp = 8, -- 跳ばずに上がれる段差
	lookAhead = 24, -- ダッシュ中、この距離まで近づいた低い障害物を自動で跳び越える
	climb = 105, -- 遊具をよじ登る速さ
	reach = 32, -- タッチやパンチが届く高低差
	lowReach = 14, -- スライディングや足元の罠が届く高低差
	drop = 24, -- 突き飛ばされてこれ以上落ちると、起き上がりが遅れる
	dropStun = 1,
	chuteSpeed = 340,
	chuteTime = 0.3, -- 滑り台。降りたあとも、この時間だけ勢いが残る
	skidSpeed = 260,
	skidTime = 0.35,
	slipFall = 0.7,
	slipGuard = 1.5, -- 水たまり
	flingSpeed = 310,
	flingTime = 0.38,
	flingHop = 170,
	flingFall = 0.8, -- 回る遊具
	bushSpeed = 0.8,
	leafy = 40, -- 木の上で葉に隠れるのに要る高さ
	jetPeriod = 8,
	jetTime = 2.6,
	jetHop = 330, -- 噴水。この間隔ごとに、終わりの jetTime 秒だけ上がる
	pondSpeed = 0.55,
	pondFall = 0.8, -- 池。突き飛ばされて落ちると、起き上がりが遅れる
	sandSpeed = 0.8,
	sandReach = 1.35,
	sandBlind = 1.5, -- 砂場での足の速さと、砂かけの射程・時間の倍率
	streamSpeed = 0.85,
	streamFlow = 70, -- 流れるプールでの足の速さと、流される速さ
	gustPeriod = 7,
	gustTime = 2.4,
	gustFlow = 190, -- 突風。この間隔ごとに、終わりの gustTime 秒だけ吹く
	springHop = 370,
	springSpeed = 270,
	springTime = 0.5, -- 踏切板
	hideTime = 4, -- 茂みに隠れて鬼をまける時間。過ぎると葉が揺れて居場所がばれる
}

-- ギミック技の点（そのままポイントになる。仮の値）。判定は Tricks
local TRICKS = {
	hide = 8, -- 茂み・木の葉・幕：追われて隠れ、やりすごす
	perch = 6, -- ジャングルジム・木・観覧席：タッチの届かない高さで、下の鬼をやりすごす
	chute = 8, -- 滑り台で鬼を引き離す
	spring = 8, -- 踏切板（跳び箱）で鬼を引き離す
	fling = 8, -- 回る遊具・噴水にわざと弾かれて、鬼を引き離す
	drift = 8, -- 流れるプール・突風に乗って、鬼を引き離す
	toss = 12, -- 殴る・投げるで、相手をギミックに突っ込ませる（見られたら0）
	sandbox = 6, -- 砂場から砂かけを当てる（見られたら0）
	wax = 8, -- 滑る床・水たまりで伸ばしたスライディングを当てる（見られたら0）
	catch = 10, -- 鬼：ギミックを使った捕獲
}
local TRICK_RULE = {
	max = 40, -- 1ラウンドでポイントになる合計
	cooldown = 12, -- 同じ技をくり返しても、この間は数えない
	near = 170,
	clear = 2,
	gap = 140, -- 鬼がこの距離にいるときに乗り、この秒数のあと、これだけ離れていれば「引き離した」
	hideNear = 220,
	hide = 2.5, -- 鬼がこの距離にいるときに隠れ、この秒数見つからずにいれば「やりすごした」
	perchNear = 110,
	perch = 1.5,
	recent = 3.5, -- 捕獲の前、この秒数以内にギミックが働いていれば「ギミックを使った捕獲」（あがきの1.3秒を含む）
	high = 24, -- 高い所での捕獲とみなす高さ
}

-- 捕まる直前の「あがき」（仮の値）。at / zone は制限時間に対する割合
local STRUGGLE = {
	time = 1.3,
	deaf = 0.3, -- つかまれた瞬間の連打を失敗にしないための猶予（秒）
	from = 0.5,
	to = 0.8, -- 当たりの中心が出る範囲
	zone = 0.3,
	tiredZone = 0.14, -- 当たりの幅：スタミナ満タン／空
	["repeat"] = 0.6, -- 同じラウンドで成功するたびに、当たりの幅が縮む
	oniStiff = 1.2,
	slippery = 1.6, -- 振りほどいた直後、つかまれない時間
}

local REFEREE = {
	speed = 90,
	markSpeed = 120,
	keepDistance = 90,
	viewRange = 450,
	viewHalfAngle = 0.7,
	turnRate = 2.2,
	scanSwing = 0.9,
	scanFreq = 1.2,
}

-- 星とスコア（仮の配分）。スコアからポイントへの換算は Meta/Economy
local SCORE = {
	-- 星：ラウンドの成果（逃げ切り or 捕獲の割合）と犯則の巧拙を足した値で決める
	roundWeight = 2,
	foul = 0.4,
	foulCap = 6, -- 犯則稼ぎで星が決まらないよう、数える上限
	unseen = 0.25,
	penalty = 1,
	star3 = 5.5,
	star2 = 3,
	-- スコア
	escapePoints = 100,
	perSecond = 1,
	catchPoints = 30,
	sweepPoints = 100,
	foulPoints = 10,
	unseenPoints = 10,
	penaltyPoints = 20,
	starPoints = 50,
}

return {
	SPEC = SPEC,
	FOULS = FOULS,
	RUNNER_KIT = RUNNER_KIT,
	ONI_FOULS = ONI_FOULS,
	TUNE = TUNE,
	SIDELINE = SIDELINE,
	LOBS = LOBS,
	TRINKET = TRINKET,
	EMOTE_TIME = EMOTE_TIME,
	NO_PERKS = NO_PERKS,
	TERRAIN = TERRAIN,
	TRICKS = TRICKS,
	TRICK_RULE = TRICK_RULE,
	STRUGGLE = STRUGGLE,
	REFEREE = REFEREE,
	SCORE = SCORE,
}
