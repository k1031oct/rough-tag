-- 数値はすべてここに集約する（暫定）。距離は stud、時間は秒。
-- 「本家」とあるものは、ブラウザ版の src/logic/config.js と同じ値。
return {
	SLOTS = 6, -- 1試合の人数

	Round = {
		countdown = 3, -- 始まる前の、鬼が動けない時間（本家と同じ3秒。90秒には含めない）
		time = 90, -- 本家
		result = 8, -- 結果を見せて、次のラウンドへ移るまで
	},

	Tag = {
		range = 4, -- この距離まで近づいたら「触れた」。体の直径は3.2
		height = 4.5, -- 触れられる高低差。低い遊具の上にいても届く
		freeze = 1.5, -- 交代した直後の鬼が動けない時間（本家）
		noTagBack = 3, -- 直前の鬼へタッチし返せない時間（本家）
		idle = 10, -- 鬼の人がこの時間動かなければ、AI が代わりに動かす
	},

	Move = {
		walk = 16,
		run = 24,
		oniMul = 1.04, -- 鬼は少しだけ速い
		jumpHeight = 5,
		staminaMax = 100, -- 本家
		runCost = 20, -- 毎秒（本家）
		regenMove = 9, -- 毎秒（本家）
		regenIdle = 16, -- 毎秒（本家）
		exhaustedUntil = 15, -- 使い切ったあと、ここまで戻らないと走れない（本家）
	},

	-- 人の位置が、出せる速さより遠くへ動いていないかの確認（サーバー）
	Guard = {
		window = 1, -- この間隔で確かめる
		tolerance = 1.25, -- 速さの倍率のゆとり
		slack = 8, -- 通信の遅れのゆとり（stud）
		maxHeight = 16, -- これより高い所にはいられない
		grace = 1, -- サーバーが動かした直後、確かめるのを待つ時間
	},

	Brain = {
		think = 0.2, -- 考え直す間隔
		danger = 34, -- 逃げる側は、鬼がこの距離に入ると逃げ始める
		sprint = 20, -- 鬼がこの距離に入ると走る
		chaseSprint = 30, -- 鬼は、相手がこの距離にいると走る
		pounce = 9, -- 遊具の上の相手へ、まっすぐ跳びつく距離
	},

	Owl = {
		speed = 9,
		viewRange = 40,
		viewHalfAngle = 0.7, -- 本家
		turnRate = 2.2, -- 本家
		scanSwing = 0.9, -- 本家
		scanFreq = 1.2, -- 本家
	},

	BODY_RADIUS = 1.6,
}
