local STRINGS = {
	en = {
		shop = "Shop",
		season = "Season",
		shelves = { skill = "Skills", taunt = "Taunts", express = "Emotes", skin = "Skins" },
		shelfNote = {
			skill = function(n)
				return `Equip up to {n} skills.`
			end,
			taunt = function()
				return "Taunt near a rival, unseen, to earn points."
			end,
			express = function()
				return "Just for fun. Not a foul, no points."
			end,
			skin = function()
				return "New colors. Looks only."
			end,
		},
		buy = function(n)
			return `Buy for {n} pts`
		end,
		short = function(n)
			return `{n} pts short`
		end,
		equip = "Equip",
		unequip = "Take off",
		inUse = "Equipped",
		have = "Owned",
		fromSeason = "Season reward",
		hints = {
			pick = "Choose",
			ok = "OK",
			back = "Back",
			quit = "Quit",
			resume = "Resume",
			page = "Page",
			shelf = "Shelf",
			level = "Level",
			group = "Category",
			guide = "How to play",
			scroll = "Scroll",
			full = "Full screen",
			move = "Move",
			camera = "Camera",
			aim = "Aim",
			dash = "Dash",
			jump = "Jump",
			emote = "Emote",
			pause = "Pause",
			next = "Skip",
		},
		hintKeys = {
			lstick = "L stick",
			rstick = "R stick",
			click = "Click",
			tap = "Tap",
			wheel = "Wheel",
			swipe = "Swipe",
			mouse = "Mouse",
			tapDash = "Tap Dash",
		},
		signs = { stall = "SHOP", board = "NOTICES", locker = "LOCKER ROOM" },
		goWith = function(n)
			return `Play as {n}`
		end,
		controls = "Controls",
		gamepad = "Gamepad",
		padMove = "Left stick / D-pad",
		padLook = "Right stick",
		padMenu = "Menus: OK / Back",
		padPage = "Menus: Shop / Season / Customize",
		padPart = "Menus: switch category",
		rules = "Rules",
		home = "Home",
		free = "empty",
		skillKinds = { perks = "Play better", gains = "Earn more" },
		after = function(a, b)
			return `{a} → {b} pts`
		end,
		swaps = function(n)
			return `Slots full: replaces {n}`
		end,
		gotIt = "Got it!",
		gotOn = "Got it and equipped!",
		seeSeason = "See in Season",
		seeShop = "See in Shop",
		inShop = "In Shop",
		wear = "Wear it",
		trying = "Trying it on",
		now = "Now",
		nextReward = "Next reward",
		["until"] = function(d)
			return `Until {d}`
		end,
		timeLeft = "Time left",
		days = function(d)
			return `{d} days`
		end,
		stampsLeft = function(n)
			return `{n} stamps`
		end,
		stampsMore = function(n)
			return `{n} stamps to go`
		end,
		levelOf = function(n, m)
			return `Lv {n} / {m}`
		end,
		plays = function(a, b)
			return if a == b then `about {a} match{if a > 1 then "es" else ""}` else `{a}–{b} matches`
		end,
		received = "Received",
		notYet = "Not yet",
		nextUp = function(n)
			return `{n} to go`
		end,
		balance = function(n)
			return `{n} pts`
		end,
		tauntKey = "Taunt / Emote",
		taunted = function(n)
			return `Nice taunt! +{n}`
		end,
		tauntMax = "No more taunt points this round",
		seizeKey = "Grab / pick up, then throw",
		wheelClick = "Wheel click",
		seized = "Grabbed!",
		shield = "Human shield!",
		mash = "MASH!",
		mashHow = {
			keys = "Keep hitting click or Space to slip out sooner!",
			pad = "Keep hitting A or X to slip out sooner!",
			touch = "Tap any button to slip out sooner!",
		},
		trick = function(s, n)
			return `{s} +{n}`
		end,
		trickMax = "No more stunt points this round",
		tricks = {
			hide = "Hid it out!",
			perch = "Out of reach!",
			chute = "Slid away!",
			spring = "Sprang away!",
			fling = "Flung away!",
			drift = "Carried away!",
			toss = "Right into it!",
			sandbox = "Sandbox shot!",
			wax = "Long slide!",
			catch = "Stunt catch!",
		},
		rule7 = "Grab anyone nearby, then press again to throw. A grab is a foul, and it is not a tag. Point a friend at IT to use them as a shield.",
		rule8 = "Use the playground to earn points: hide, climb, ride away from IT, or knock someone into a pond. Up to 40 a round. Seen fouls pay nothing.",
		rule9 = "Knocked down? Your hat or trinket may fall off. Anyone can pick it up with Grab and throw it. It only makes people stagger.",
		rule10 = "Tagged? Then you are the next IT. The one who tagged you runs again.",
		spill = "Dropped it!",
		fallen = "Tagged! Now throw things in!",
		lobs = { paper = "Paper ball", eraser = "Chalk eraser" },
		lobsLeft = function(n)
			return `{n} left`
		end,
		sideHow = {
			keys = "Move along the fence, aim with the camera.  Enter: skip to the next round",
			pad = "Move along the fence, aim with the camera.  View: skip to the next round",
		},
		skip = "Skip",
		rule6 = "Taunt near a rival for points. If Teacher Hoo sees it: infamy, no points.",
		seasonNo = function(n)
			return `Season {n}`
		end,
		seasonNote = "Finish matches to earn stamps. Rewards are free and arrive by themselves.",
		stamps = function(a, b)
			return `{a} / {b} stamps`
		end,
		seasonDone = "Track complete!",
		skinOf = function(n, s)
			return `{n}: {s}`
		end,
		level = function(n)
			return `Lv {n}`
		end,
		locked = function(n)
			return `Season Lv {n}`
		end,
		pays = { clear = "Clear", score = "Score", taunt = "Taunts", trick = "Stunts", bonus = "Skill" },
		seasonUp = function(n)
			return `Season +{n} stamps`
		end,
		reward = function(s)
			return `Reward: {s}`
		end,
		score = "Score",
		title = "ROUGH Tag",
		subtitle = "rough 鬼ごっこ",
		catch = "Chase, flee, punch, kick.",
		start = "Play",
		leave = "Quit game",
		bye = "Thanks for playing!",
		byeNote = "Your progress is saved. You can close this window now.",
		toTitle = "Back to title",
		rule1 = "Fouls work, even on friends. But if Teacher Hoo SEES one, you gain infamy.",
		rule2 = "Infamy 50: he follows you. Infamy 100: frozen for 5 seconds.",
		rule3 = "A tag by IT is fair play. It is never a foul.",
		settings = "Settings",
		screen = "Display",
		fullscreen = "Full screen",
		language = "Language",
		volume = "Sound",
		volumes = { "Off", "Low", "Mid", "High" },
		howTo = "How to play",
		rule4 = "Tagged by IT? Hit any button in the green zone to break free. It is a foul too.",
		rule5 = "Bushes hide you for 4 s. Running through puddles makes you slip.",
		withMouse = "With mouse",
		keysOnly = "Keyboard only",
		look = "Camera",
		mouseMove = "Move mouse",
		leftClick = "Left click",
		rightClick = "Right click",
		punchKey = "Punch / IT's foul",
		slideKey = "Slide",
		dashHow = "Hold",
		jumpHow = "Press",
		sandSpecial = "Sand / Signature",
		mouse = { L = "L-click", R = "R-click" },
		touchHow = "Dash button: hold to run, tap to jump.",
		lookHint = {
			pad = "Hold LT to dash.  A: jump.  Right stick: camera",
			keys = "Hold Shift to dash.  Space: jump.  Mouse (or C / V): camera",
			touch = "Dash button: hold to run, tap to jump.  Swipe an empty spot: camera",
		},
		struggle = "BREAK FREE!",
		struggleHow = {
			keys = "Click or Space in the green zone!",
			pad = "A or X in the green zone!",
			touch = "Tap any button in the green zone!",
		},
		struggling = "Let go!",
		wriggled = "Broke free!",
		rescued = "Saved!",
		slip = "Whoops!",
		drop = "Thud!",
		hidden = "Hidden",
		rustling = "The leaves are shaking!",
		move = "Move",
		dash = "Dash",
		jump = "Jump",
		dress = "Customize",
		skin = "Color",
		accessory = "Accessory",
		dressNote = "Looks only. It never changes how you play.",
		done = "Done",
		chooseStage = "Choose a stage",
		goodAt = "Best at",
		nextChar = "Next character",
		dunk = "Splash!",
		sandPower = "Sandbox: Sand reaches farther!",
		stages = {
			schoolyard = { "Schoolyard", "Climb the jungle gym, ride the slide. Hide in bushes, slip in puddles." },
			park = { "Park", "Hide up in a tree. Punch someone into the pond. Sand is stronger in the sandbox." },
			gym = { "Gym", "Hide behind the curtain. Slides fly on the waxed floor. Spring over the vault." },
			rooftop = { "Rooftop", "Ride the sudden wind. Hide behind the sheets. Slide down the solar panels." },
			pool = { "Pool", "The water carries you along. Take the water slide, or spring across the lanes." },
		},
		chooseMode = "Choose a mode",
		chooseChar = "Choose your character",
		chooseFoul = { run = "Your fouls", oni = "Pick one common foul for this round" },
		run = "Run Away!",
		runNote = "Stay untagged for 90 seconds. 3 rounds.",
		oni = "You're IT!",
		oniNote = "Tag all five runners in 90 seconds. 3 rounds.",
		plot = "Up to No Good",
		plotNote = "Coming later. Escape once and catch all five once to unlock.",
		clearMark = "CLEAR",
		best = function(n)
			return `Best {n}`
		end,
		signature = "Signature",
		stamina = "STAMINA",
		infamy = "INFAMY",
		cost = function(s, i)
			return `Stamina {s} / Infamy +{i}`
		end,
		round = function(n, m)
			return `Round {n} / {m}`
		end,
		startRound = "Go!",
		nextOni = function(n)
			return `Next IT: {n}`
		end,
		youOni = "You are IT.",
		grudge = function(n)
			return `{n} holds a grudge against you!`
		end,
		back = "Back",
		paused = "Paused",
		resume = "Resume",
		quit = "Quit",
		again = "Play again",
		toModes = "Change mode",
		next = "Next round",
		toFinal = "See the result",
		it = "IT",
		hoo = "Hoo",
		noWebgl = "This game needs WebGL 2. Please try another browser.",
		rotate = "Turn your device sideways",
		rotateNote = "This game is played in landscape. A round in progress is paused.",
		widen = "Make the window wider",
		watched = "WATCHED",
		marked = "MARKED!",
		go = { run = "RUN!", oni = "GET THEM!" },
		itIs = function(n)
			return `{n} is IT`
		end,
		left = function(n)
			return `{n} left`
		end,
		caughtOf = function(n, m)
			return `Caught {n} / {m}`
		end,
		seen = function(n)
			return `SEEN! +{n}`
		end,
		rumor = function(n)
			return `Strange noise... +{n}`
		end,
		unseen = "Nobody saw that.",
		penalty = "PENALTY!",
		saw = "I saw that.",
		help = "Help! Over here!",
		escaped = "You got away!",
		caught = "Tagged!",
		sweep = "Caught them all!",
		timeup = "Time's up!",
		survived = "Survived",
		sec = function(s)
			return `{s} s`
		end,
		rank = "Place",
		rankOf = function(r, n)
			return `{r} of {n}`
		end,
		caughtN = "Caught",
		fouls = "Fouls landed",
		unseenFouls = "Unseen",
		penalties = "Penalties",
		wins = { run = "Rounds escaped", oni = "Full sweeps" },
		earned = function(n)
			return `+{n} pts`
		end,
		newBest = "New best!",
		total = function(n)
			return `Total {n} pts`
		end,
		names = { dogu = "Dogu", pyoko = "Pyoko", tanukeru = "Tanukeru", hariki = "Hariki", puko = "Puko", kuroe = "Kuroe" },
		roles = {
			dogu = "Ambush",
			pyoko = "Speed",
			tanukeru = "Trickster",
			hariki = "Counter",
			puko = "Area denial",
			kuroe = "Leaper",
		},
		lines = {
			dogu = "...I didn't do anything.",
			pyoko = "Ha! Did you see that slide?",
			tanukeru = "A misunderstanding, sir.",
			hariki = "Come on! Who needs fair?",
			puko = "Hehe, sorry. ...Not really.",
			kuroe = "Yeah, yeah. I saw it all.",
		},
		traits = {
			dogu = "Looks innocent. Plays the dirtiest.",
			pyoko = "Fast, cheerful, and a very sore loser.",
			tanukeru = "Would bribe the teacher with a smile.",
			hariki = "Never hides a foul. Always starts a fight.",
			puko = "So relaxed. No idea how strong it is.",
			kuroe = "Cool, cynical, sure of seeing it all.",
		},
		caughtLines = {
			dogu = "...I was lying here all along.",
			pyoko = "No fair! One more time!",
			tanukeru = "Mercy, kind sir! Mercy!",
			hariki = "GRAAAH! That doesn't count!",
			puko = "Caught... zzz...",
			kuroe = "Hmph. I let you.",
		},
		winLines = {
			dogu = "...Oh? Did I win?",
			pyoko = "Ha! Too slow!",
			tanukeru = "All fair and square, sir.",
			hariki = "Yeah! Who's next?!",
			puko = "Huh? It's over already?",
			kuroe = "Just as I foresaw.",
		},
		fouls_ = {
			taunt = { "Taunt", "Stand still for 0.7 s near a rival. Unseen, it earns points." },
			seize = { "Grab", "Grab anyone close. Drag them, or use a friend as a shield." },
			hurl = { "Throw", "Throw whoever you hold. They stay down for 1.2 s." },
			pickup = { "Pick up", "Pick up a dropped trinket. Not a foul." },
			pitch = { "Throw", "Throw the trinket. Whoever it hits staggers." },
			lob = { "Throw in", "Throw from behind the fence." },
			punch = { "Punch", "Knock back and stun for 2 s. Hits friends too. They will remember." },
			slide = { "Slide", "Trip anyone for 1.5 s. Cannot turn. Walls hurt." },
			sand = { "Sand", "Blind IT ahead of you for 3 s." },
			kick = { "Junk kick", "Next to an obstacle, kick junk at IT. It blocks the way." },
			rocket = { "Rocket", "Charge straight and catch. Walls stun you." },
			trap = { "Banana", "Trips anyone for 1 s, even you. Up to 2." },
			phase = { "Wall walk", "Dash through obstacles. Unseen still +10." },
			lure = { "Fake help", "Cry for help. Nearby runners come closer." },
			reach = { "Long arm", "Tag from farther away. Miss and you freeze." },
			burrow = { "Burrow", "Go under for 2 s, then trip whoever is above. You cannot come out early." },
			double = { "Double slide", "Slide twice in a row. The second is infamy +40." },
			slide2 = { "Slide again", "" },
			decoy = { "Leaf double", "A fake you fools rivals and Teacher Hoo for 3 s." },
			roll = { "Spiky roll", "Roll and stun for 1.5 s. You get dizzy too." },
			cloud = { "Stink cloud", "Leave a cloud. Anyone inside wobbles for 2 s." },
			dive = { "Dive peck", "Glide over low obstacles and stun for 1 s. Easy to spot." },
		},
		-- ここから下は Roblox 版で足した文言
		autoplay = "AI is playing for you. Move to take over.",
		full = "All 6 seats are taken. You can watch until one opens.",
		nextIn = function(n)
			return `Next round in {n} s`
		end,
		tableNow = "This table: 3 rounds, then a new stage",
		noResult = "You joined late, so this round has no result.",
		change = "Change character",
		toHome = "Back to title",
		pickOni = "When you are IT, your common foul is",
		serverNote = "Saving is off right now. Points and items last only while you stay in this server.",
		keptNote = "Points and items are saved automatically.",
		loading = "Loading…",
		awayNote = "AI is playing for you.",
		padPause = "Menu",
	},
	ja = {
		shop = "ショップ",
		season = "シーズン",
		shelves = { skill = "スキル", taunt = "あおり", express = "エモート", skin = "スキン" },
		shelfNote = {
			skill = function(n)
				return `スキルは{n}つまで装備できる。`
			end,
			taunt = function()
				return "相手の近くで、先生に見られずにやり切るとポイント。"
			end,
			express = function()
				return "表現するだけ。反則にはならず、ポイントも入らない。"
			end,
			skin = function()
				return "色と柄が変わる。強さは変わらない。"
			end,
		},
		buy = function(n)
			return `{n}ポイントで買う`
		end,
		short = function(n)
			return `あと{n}ポイント`
		end,
		equip = "装備する",
		unequip = "外す",
		inUse = "装備中",
		have = "入手済み",
		fromSeason = "シーズン報酬",
		hints = {
			pick = "えらぶ",
			ok = "決定",
			back = "もどる",
			quit = "やめる",
			resume = "つづける",
			page = "画面",
			shelf = "棚",
			level = "段階",
			group = "分類",
			guide = "あそびかた",
			scroll = "一覧を送る",
			full = "全画面",
			move = "移動",
			camera = "カメラ",
			aim = "ねらう",
			dash = "ダッシュ",
			jump = "ジャンプ",
			emote = "エモート",
			pause = "一時停止",
			next = "次へ",
		},
		hintKeys = {
			lstick = "左スティック",
			rstick = "右スティック",
			click = "クリック",
			tap = "タップ",
			wheel = "ホイール",
			swipe = "なぞる",
			mouse = "マウス",
			tapDash = "ダッシュをちょん押し",
		},
		signs = { stall = "売店", board = "掲示板", locker = "更衣室" },
		goWith = function(n)
			return `{n}で遊ぶ`
		end,
		controls = "操作",
		gamepad = "コントローラー",
		padMove = "左スティック／十字キー",
		padLook = "右スティック",
		padMenu = "メニューの決定・もどる",
		padPage = "ショップ・シーズン・カスタマイズの切り替え",
		padPart = "画面の中の分類の切り替え",
		rules = "ルール",
		home = "ホーム",
		free = "空き",
		skillKinds = { perks = "有利に進める", gains = "ポイントをふやす" },
		after = function(a, b)
			return `残高 {a} → {b}ポイント`
		end,
		swaps = function(n)
			return `枠がいっぱい。「{n}」と入れ替わる`
		end,
		gotIt = "手に入れた！",
		gotOn = "手に入れて、装備した！",
		seeSeason = "シーズンで見る",
		seeShop = "ショップで見る",
		inShop = "ショップ",
		wear = "着る",
		trying = "お試し中",
		now = "いま",
		nextReward = "次の報酬まで",
		["until"] = function(d)
			return `{d}まで`
		end,
		timeLeft = "残り期間",
		days = function(d)
			return `{d}日`
		end,
		stampsLeft = function(n)
			return `シール{n}`
		end,
		stampsMore = function(n)
			return `あとシール{n}`
		end,
		levelOf = function(n, m)
			return `Lv {n} / {m}`
		end,
		plays = function(a, b)
			return if a == b then `あと{a}プレイ` else `あと{a}〜{b}プレイ`
		end,
		received = "受取済み",
		notYet = "未受取",
		nextUp = function(n)
			return `あと{n}`
		end,
		balance = function(n)
			return `{n}ポイント`
		end,
		tauntKey = "あおり・エモート",
		taunted = function(n)
			return `あおり成功！ +{n}`
		end,
		tauntMax = "このラウンドはもう増えない",
		seizeKey = "掴む・拾う → もう一度で投げる",
		wheelClick = "ホイールを押す",
		seized = "掴まれた！",
		shield = "盾にした！",
		mash = "連打で抜けろ！",
		mashHow = {
			keys = "クリックか Space の連打で、早く抜けられる",
			pad = "A か X の連打で、早く抜けられる",
			touch = "どのボタンでも、連打で早く抜けられる",
		},
		trick = function(s, n)
			return `{s} +{n}`
		end,
		trickMax = "ギミックの点はもう増えない",
		tricks = {
			hide = "隠れてまいた！",
			perch = "高みの見物！",
			chute = "滑ってまいた！",
			spring = "跳んでまいた！",
			fling = "飛ばされてまいた！",
			drift = "流れに乗ってまいた！",
			toss = "突っ込ませた！",
			sandbox = "砂場で命中！",
			wax = "ロングスライド！",
			catch = "ギミック捕獲！",
		},
		rule7 = "近くの相手を掴み、もう一度押すと投げる。掴むのは反則で、捕獲にはならない。味方を鬼に向ければ盾になる。",
		rule8 = "隠れる、登る、滑り台で逃げる、池に落とす。遊具をうまく使うとポイント（1ラウンド40まで）。反則を見られた分は0。",
		rule9 = "倒れた拍子に、帽子などの小物が落ちることがある。「掴む」のボタンで、だれでも拾って投げられる。当たると一瞬よろける。",
		rule10 = "捕まったら、次はあなたが鬼。捕まえた相手は逃げる側に戻る。",
		spill = "ぽろっ",
		fallen = "捕まった！ 場外から投げ込め！",
		lobs = { paper = "紙玉", eraser = "黒板消し" },
		lobsLeft = function(n)
			return `のこり{n}`
		end,
		sideHow = {
			keys = "左右で柵に沿って動き、カメラの向きで狙う。Enter で次へ進む",
			pad = "左右で柵に沿って動き、カメラの向きで狙う。View で次へ進む",
		},
		skip = "次へ",
		rule6 = "相手の近くであおるとポイント。先生に見られると悪名だけ。",
		seasonNo = function(n)
			return `シーズン{n}`
		end,
		seasonNote = "プレイを終えるとシールがたまる。報酬は無料で、自動で届く。",
		stamps = function(a, b)
			return `シール {a} / {b}`
		end,
		seasonDone = "全部そろった！",
		skinOf = function(n, s)
			return `{n}「{s}」`
		end,
		level = function(n)
			return `Lv {n}`
		end,
		locked = function(n)
			return `シーズン Lv {n}`
		end,
		pays = { clear = "クリア", score = "スコア", taunt = "あおり", trick = "ギミック", bonus = "スキル" },
		seasonUp = function(n)
			return `シーズン シール+{n}`
		end,
		reward = function(s)
			return `報酬：{s}`
		end,
		score = "スコア",
		title = "rough 鬼ごっこ",
		subtitle = "ROUGH Tag",
		catch = "追う、逃げる、殴る、蹴る。",
		start = "あそぶ",
		leave = "ゲームをおわる",
		bye = "あそんでくれて、ありがとう！",
		byeNote = "記録は保存されています。この画面を閉じてください。",
		toTitle = "タイトルにもどる",
		rule1 = "犯則を先生に見られると悪名がたまる。味方にも当たる。",
		rule2 = "悪名50で先生につけ回される。100で5秒間動けない。",
		rule3 = "鬼のタッチは正規のルール。犯則にはならない。",
		settings = "せってい",
		screen = "画面",
		fullscreen = "全画面",
		language = "言語",
		volume = "音量",
		volumes = { "なし", "小", "中", "大" },
		howTo = "あそびかた",
		rule4 = "鬼にタッチされても、緑の帯で押せば振りほどける。これも犯則。",
		rule5 = "茂みでは4秒間かくれられる。水たまりを走ると転ぶ。",
		withMouse = "マウスを使う",
		keysOnly = "キーボードだけ",
		look = "カメラ",
		mouseMove = "マウスを動かす",
		leftClick = "左クリック",
		rightClick = "右クリック",
		punchKey = "パンチ（鬼は共通犯則）",
		slideKey = "スライディング",
		dashHow = "押し続ける",
		jumpHow = "押すだけ",
		sandSpecial = "砂かけ・固有犯則",
		mouse = { L = "左クリック", R = "右クリック" },
		touchHow = "ダッシュ：長押しで走り、ちょん押しで跳ぶ。",
		lookHint = {
			pad = "LT を押し続けてダッシュ、A でジャンプ。カメラは右スティック",
			keys = "Shift を押し続けてダッシュ、Space でジャンプ。カメラはマウス（または C / V）",
			touch = "ダッシュは長押しで走り、ちょん押しで跳ぶ。空いた所をなぞるとカメラが回る",
		},
		struggle = "もがけ！",
		struggleHow = {
			keys = "緑の帯で、クリックか Space！",
			pad = "緑の帯で、A か X！",
			touch = "緑の帯で、どれかのボタン！",
		},
		struggling = "はなせ〜！",
		wriggled = "振りほどいた！",
		rescued = "助かった！",
		slip = "つるっ",
		drop = "ドスン！",
		hidden = "かくれている",
		rustling = "葉が揺れてバレそう！",
		move = "移動",
		dash = "ダッシュ",
		jump = "ジャンプ",
		dress = "カスタマイズ",
		skin = "からだの色",
		accessory = "アクセサリー",
		dressNote = "見た目だけが変わります。強さは変わりません。",
		done = "決定",
		chooseStage = "ステージを選ぶ",
		goodAt = "得意な反則",
		nextChar = "次のキャラ",
		dunk = "ドボン！",
		sandPower = "砂場：砂かけが遠くまで届く！",
		stages = {
			schoolyard = {
				"校庭",
				"ジャングルジムに登って滑り台で逃げる。茂みに隠れ、水たまりで滑らせる。",
			},
			park = {
				"公園",
				"木の上に隠れ、池へ突き落とす。砂場では砂かけが強い。噴水は先生の目かくしに。",
			},
			gym = {
				"体育館",
				"幕の裏に隠れる。滑る床でスライディングが伸び、踏切板で跳び箱の上へ。",
			},
			rooftop = {
				"屋上",
				"突風に乗って逃げる。シーツの裏に隠れ、太陽光パネルを滑り降りる。",
			},
			pool = {
				"プール",
				"流れるプールに乗ると速い。スライダーで逃げ、飛び込み板で水路を跳び越す。",
			},
		},
		chooseMode = "モードを選ぶ",
		chooseChar = "キャラを選ぶ",
		chooseFoul = { run = "使える犯則", oni = "このラウンドで使う共通犯則を1つ選ぶ" },
		run = "にげろ！",
		runNote = "90秒間つかまるな。3ラウンド。",
		oni = "おに！",
		oniNote = "90秒で5体全員をつかまえろ。3ラウンド。",
		plot = "わるだくみ",
		plotNote = "準備中。「にげろ！」の逃げ切りと「おに！」の全員捕獲を1回ずつで解放。",
		clearMark = "クリア",
		best = function(n)
			return `最高 {n}`
		end,
		signature = "固有犯則",
		stamina = "スタミナ",
		infamy = "悪名",
		cost = function(s, i)
			return `スタミナ{s}・悪名+{i}`
		end,
		round = function(n, m)
			return `ラウンド {n} / {m}`
		end,
		startRound = "スタート",
		nextOni = function(n)
			return `次の鬼は{n}`
		end,
		youOni = "きみが鬼。",
		grudge = function(n)
			return `{n}がきみをうらんでいる！`
		end,
		back = "もどる",
		paused = "一時停止",
		resume = "つづける",
		quit = "やめる",
		again = "もう一度",
		toModes = "モード選択へ",
		next = "次のラウンドへ",
		toFinal = "結果を見る",
		it = "鬼",
		hoo = "先生",
		noWebgl = "WebGL 2 に対応したブラウザで開いてください。",
		rotate = "画面を横向きにしてください",
		rotateNote = "このゲームは横向きで遊びます。途中のラウンドは止まっています。",
		widen = "ウィンドウを横長にしてください",
		watched = "見られてる",
		marked = "マーク中！",
		go = { run = "にげろ！", oni = "つかまえろ！" },
		itIs = function(n)
			return `鬼は{n}`
		end,
		left = function(n)
			return `のこり{n}体`
		end,
		caughtOf = function(n, m)
			return `捕獲 {n} / {m}`
		end,
		seen = function(n)
			return `目撃！ +{n}`
		end,
		rumor = function(n)
			return `あやしい物音 +{n}`
		end,
		unseen = "バレてない",
		penalty = "退場ペナルティ！",
		saw = "見ておったぞ。",
		help = "たすけて〜！",
		escaped = "逃げ切り！",
		caught = "つかまった！",
		sweep = "全員捕獲！",
		timeup = "時間切れ",
		survived = "生存時間",
		sec = function(s)
			return `{s}秒`
		end,
		rank = "生き残り順位",
		rankOf = function(r, n)
			return `{n}体中 {r}位`
		end,
		caughtN = "捕獲",
		fouls = "犯則成功",
		unseenFouls = "目撃ゼロ",
		penalties = "ペナルティ",
		wins = { run = "逃げ切り", oni = "全員捕獲" },
		earned = function(n)
			return `+{n}ポイント`
		end,
		newBest = "自己ベスト更新！",
		total = function(n)
			return `合計 {n}ポイント`
		end,
		names = {
			dogu = "ドグ",
			pyoko = "ピョコ",
			tanukeru = "タヌケル",
			hariki = "ハリキ",
			puko = "プーコ",
			kuroe = "クロエ",
		},
		roles = {
			dogu = "潜伏・奇襲型",
			pyoko = "速度型",
			tanukeru = "攪乱型",
			hariki = "カウンター型",
			puko = "エリア妨害型",
			kuroe = "立体機動型",
		},
		lines = {
			dogu = "……ぼくは何もしてないよ。",
			pyoko = "あはっ、見えた？",
			tanukeru = "誤解でございまして。",
			hariki = "正々堂々なんて知るか！",
			puko = "えへへ、ごめんねー。",
			kuroe = "はいはい、見てたよ。",
		},
		traits = {
			dogu = "無実の顔で、一番えげつない。",
			pyoko = "元気いっぱい、とびきりの負けず嫌い。",
			tanukeru = "先生も買収したい、食えない口達者。",
			hariki = "反則を隠す気ゼロ。売られたけんかは買う。",
			puko = "のんびり屋。自分の強さに気づいてない。",
			kuroe = "クールな皮肉屋。全部お見通しのつもり。",
		},
		caughtLines = {
			dogu = "……さっきから寝てたよ。",
			pyoko = "ずるい！もう一回！",
			tanukeru = "どうか、どうかお慈悲を！",
			hariki = "うがーっ！今のはナシだ！",
			puko = "つかまっちゃった……ぐぅ。",
			kuroe = "ふん、わざとだよ。",
		},
		winLines = {
			dogu = "……あれ、勝っちゃった？",
			pyoko = "あはっ、おそーい！",
			tanukeru = "正々堂々の勝利でございます。",
			hariki = "どうだ！次はどいつだ！",
			puko = "あれー、もう終わり？",
			kuroe = "ほらね、見えてた。",
		},
		fouls_ = {
			taunt = { "あおり", "相手の近くで0.7秒立ち止まる。見られなければポイント。" },
			seize = { "掴む", "近くの相手を掴む。引きずる、味方を盾にする。" },
			hurl = { "投げる", "掴んだ相手を投げる。1.2秒起き上がれない。" },
			pickup = { "拾う", "落ちた小物を拾う。反則ではない。" },
			pitch = { "投げる", "拾った小物を投げる。当たると一瞬よろける。" },
			lob = { "投げ込む", "柵の外から投げ込む。" },
			punch = {
				"パンチ",
				"突き飛ばして2秒スタン。味方にも当たり、次のラウンドでうらまれる。",
			},
			slide = {
				"スライディング",
				"1.5秒転ばせる。味方にも当たる。曲がれず、壁で自分も転ぶ。",
			},
			sand = { "砂かけ", "前にいる鬼の目を3秒くらませる。" },
			kick = { "物陰キック", "障害物のそばで玉を蹴り出す。止まると道をふさぐ。" },
			rocket = { "ロケットダッシュ", "一直線に突進して捕獲。壁に当たるとスタン。" },
			trap = { "バナナわな", "踏むと1秒転ぶ。自分も踏む。2個まで。" },
			phase = { "壁すり抜け", "障害物を抜けて進む。見られなくても悪名+10。" },
			lure = { "おびき寄せ", "助けを呼ぶふりで、近くの逃走者を寄せる。" },
			reach = { "つかみ延長", "腕を伸ばして遠くをタッチ。外すと0.6秒硬直。" },
			burrow = {
				"地中ずるっこ",
				"2秒もぐって無敵。出た所の相手を転ばせる。途中では出られない。",
			},
			double = { "二段スライディング", "2回続けて滑れる。2回目は悪名+40。" },
			slide2 = { "もう一回！", "" },
			decoy = { "葉っぱ細工", "にせものを置き、相手と先生の目を3秒そらす。" },
			roll = { "ハリ玉ロール", "転がって1.5秒スタン。自分も0.5秒目が回る。" },
			cloud = { "くさい雲", "雲を3秒残す。入ると2秒ふらつく。自分は平気。" },
			dive = { "急降下つつき", "低い障害物を飛び越え1秒スタン。目立つ。" },
		},
		-- ここから下は Roblox 版で足した文言
		autoplay = "AI が代わりに動かしています（操作すると戻る）",
		full = "6席とも満員です。空くまで観戦できます",
		nextIn = function(n)
			return `次のラウンドまで {n} 秒`
		end,
		tableNow = "3ラウンドで1プレイ。終わると場所が変わる",
		noResult = "途中から入ったので、このラウンドの成績はありません。",
		change = "キャラを変える",
		toHome = "タイトルにもどる",
		pickOni = "鬼になったときに使う共通犯則",
		serverNote = "いまは保存できません。ポイントと持ち物は、このサーバーにいる間だけ残ります。",
		keptNote = "ポイントと持ち物は、自動で保存されます。",
		loading = "読み込み中…",
		awayNote = "その間は AI が代わりに動かします。",
		padPause = "Menu",
	},
}

local Strings = { STRINGS = STRINGS, LANG = "ja", T = STRINGS.ja }
-- 言語は、設定で選んだもの → 端末の言語、の順に決める。画面を作る前に1回呼ぶ
function Strings.use(wanted: string)
	Strings.LANG = if string.sub(wanted, 1, 2) == "ja" then "ja" else "en"
	Strings.T = STRINGS[Strings.LANG]
end
function Strings.foulName(kind)
	return Strings.T.fouls_[kind][1]
end
function Strings.foulNote(kind)
	return Strings.T.fouls_[kind][2]
end

return Strings
