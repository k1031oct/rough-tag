local List = require("../Logic/List")
-- ショップの品ぞろえ、購入、装備。画面や保存の仕組みには依存しない。値段と効果はすべて仮（REPORT.md に一覧あり）
--
-- 状態 state は保存データの一部：{ points, owned: { 'skill/breath': true, … }, equip: { skills: [], taunt, express }, looks: { キャラ: { skin, accessory } } }
-- 関数は state を書き換えず、変わる部分だけを返す（できないときは null）。
-- perks: 試合中の倍率（logic/config.js の NO_PERKS） / gains: ポイントの倍率（economy.js の payout）
local SKILLS = {
	{
		id = "breath",
		icon = "💨",
		price = 300,
		perks = { regen = 1.5 },
		name = { ja = "深呼吸", en = "Deep Breath" },
		note = { ja = "スタミナの回復が1.5倍になる。", en = "Stamina recovers 1.5 times as fast." },
	},
	{
		id = "legs",
		icon = "👟",
		price = 400,
		perks = { dash = 0.7 },
		name = { ja = "軽い足", en = "Light Feet" },
		note = { ja = "ダッシュのスタミナ消費が3割減る。", en = "Dashing costs 30% less stamina." },
	},
	{
		id = "sleeves",
		icon = "🧼",
		price = 500,
		perks = { zone = 1.4 },
		name = { ja = "つるつる", en = "Slippery" },
		note = {
			ja = "つかまれたとき、緑の帯が1.4倍に広がる。",
			en = "The green zone is 1.4 times as wide when you are grabbed.",
		},
	},
	{
		id = "alibi",
		icon = "😇",
		price = 400,
		perks = { decay = 2 },
		name = { ja = "知らん顔", en = "Poker Face" },
		note = { ja = "悪名の減る速さが2倍になる。", en = "Infamy fades twice as fast." },
	},
	{
		id = "light",
		icon = "🪶",
		price = 250,
		perks = { hop = 0.5 },
		name = { ja = "身軽", en = "Featherweight" },
		note = { ja = "ジャンプのスタミナ消費が半分になる。", en = "Jumping costs half the stamina." },
	},
	{
		id = "squirm",
		icon = "🐟",
		price = 300,
		perks = { mash = 1.5 },
		name = { ja = "じたばた", en = "Squirmy" },
		note = {
			ja = "掴まれたとき、連打の効きが1.5倍になる。",
			en = "Mashing works 1.5 times as well when you are held.",
		},
	},
	{
		id = "tumble",
		icon = "🤸",
		price = 400,
		perks = { rise = 1.3 },
		name = { ja = "受け身", en = "Soft Landing" },
		note = { ja = "転んでから起き上がる速さが1.3倍になる。", en = "Get up 1.3 times as fast after a fall." },
	},
	{
		id = "boots",
		icon = "🥾",
		price = 250,
		perks = { mire = 0.5 },
		name = { ja = "長ぐつ", en = "Rain Boots" },
		note = {
			ja = "池・プール・砂場・茂みで遅くなる分が、半分になる。",
			en = "Ponds, pools, sand and bushes slow you down half as much.",
		},
	},
	{
		id = "actor",
		icon = "🎭",
		price = 300,
		gains = { taunt = 1.5 },
		name = { ja = "あおり上手", en = "Showoff" },
		note = { ja = "あおりのポイントが1.5倍になる。", en = "Taunts pay 1.5 times the points." },
	},
	{
		id = "medal",
		icon = "🏅",
		price = 400,
		gains = { clear = 1.5 },
		name = { ja = "ごほうび上手", en = "Teacher’s Pet" },
		note = {
			ja = "星と、逃げ切り・全員捕獲のポイントが1.5倍になる。",
			en = "Stars and cleared rounds pay 1.5 times the points.",
		},
	},
	{
		id = "stunt",
		icon = "🎪",
		price = 350,
		gains = { trick = 1.5 },
		name = { ja = "いたずら上手", en = "Stunt Star" },
		note = { ja = "ギミックのポイントが1.5倍になる。", en = "Stunts pay 1.5 times the points." },
	},
	{
		id = "abacus",
		icon = "🧮",
		price = 350,
		gains = { score = 1.5 },
		name = { ja = "そろばん", en = "Abacus" },
		note = {
			ja = "スコアからもらえるポイントが1.5倍になる。",
			en = "Your score pays 1.5 times the points.",
		},
	},
	{
		id = "joker",
		icon = "🤡",
		price = 450,
		gains = { taunt = 1.25, trick = 1.25 },
		name = { ja = "お調子者", en = "Class Clown" },
		note = {
			ja = "あおりとギミックのポイントが、どちらも1.25倍になる。",
			en = "Taunts and stunts both pay 1.25 times the points.",
		},
	},
	{
		id = "purse",
		icon = "💰",
		price = 600,
		gains = { all = 1.25 },
		name = { ja = "がまぐち", en = "Fat Purse" },
		note = { ja = "1プレイのポイントの合計が25%増える。", en = "Earn 25% more points in total." },
	},
}
local SKILL_SLOTS = 2

-- kind: taunt（あおり。反則で、ポイントになる） / express（それ以外。ルールには影響しない）
-- 値段0は最初から持っている。season: シーズン報酬だけで手に入る。姿勢は view/emotes.js
local EMOTES = {
	{
		id = "tongue",
		kind = "taunt",
		icon = "😜",
		price = 0,
		name = { ja = "あっかんべー", en = "Nyah-nyah" },
		line = { ja = "べーっ！", en = "Nyah!" },
	},
	{
		id = "butt",
		kind = "taunt",
		icon = "🍑",
		price = 150,
		name = { ja = "おしりふりふり", en = "Tail Wiggle" },
		line = { ja = "ほれほれ〜", en = "Neener!" },
	},
	{
		id = "clap",
		kind = "taunt",
		icon = "👏",
		price = 200,
		name = { ja = "手の鳴る方へ", en = "Slow Clap" },
		line = { ja = "鬼さんこちら！", en = "Over here!" },
	},
	{
		id = "nap",
		kind = "taunt",
		icon = "💤",
		price = 300,
		name = { ja = "余裕のうたた寝", en = "Fake Nap" },
		line = { ja = "ふわぁ……", en = "Yaaawn..." },
	},
	{
		id = "spin",
		kind = "taunt",
		icon = "🌀",
		price = nil,
		season = true,
		name = { ja = "くるくるポーズ", en = "Victory Spin" },
		line = { ja = "見て見て〜！", en = "Look at me!" },
	},
	{
		id = "wave",
		kind = "express",
		icon = "👋",
		price = 0,
		name = { ja = "手をふる", en = "Wave" },
		line = { ja = "おーい！", en = "Hey!" },
	},
	{
		id = "bow",
		kind = "express",
		icon = "🙇",
		price = 100,
		name = { ja = "おじぎ", en = "Bow" },
		line = { ja = "どうも", en = "Thank you" },
	},
	{
		id = "dance",
		kind = "express",
		icon = "🎵",
		price = 150,
		name = { ja = "おどる", en = "Dance" },
		line = { ja = "♪", en = "♪" },
	},
	{
		id = "cry",
		kind = "express",
		icon = "😭",
		price = 200,
		name = { ja = "うそ泣き", en = "Fake Tears" },
		line = { ja = "えーん", en = "Waaah" },
	},
	{
		id = "cheer",
		kind = "express",
		icon = "🎆",
		price = nil,
		season = true,
		name = { ja = "おまつりばんざい", en = "Festival Cheer" },
		line = { ja = "わっしょい！", en = "Hooray!" },
	},
}
-- 売っているスキン（キャラ/スキン）。色と名前は view/cosmetics.js。見た目だけで、強さは変わらない
-- 各キャラに、控えめな250と、柄の目立つ400を1つずつ
local SKIN_GOODS = List.map({
	{ "pyoko/ushi", 250 },
	{ "pyoko/melon", 400 },
	{ "dogu/moss", 250 },
	{ "dogu/plum", 400 },
	{ "tanukeru/ramune", 250 },
	{ "tanukeru/momo", 400 },
	{ "hariki/lava", 250 },
	{ "hariki/cotton", 400 },
	{ "puko/mikan", 250 },
	{ "puko/wakaba", 400 },
	{ "kuroe/peacock", 250 },
	{ "kuroe/flamingo", 400 },
}, function(arg)
	local id = arg[1]
	local price = arg[2]
	return { id = id, price = price }
end)

-- 棚：画面の並びと同じ
local SHELVES = {
	skill = SKILLS,
	taunt = List.filter(EMOTES, function(e)
		return e.kind == "taunt"
	end),
	express = List.filter(EMOTES, function(e)
		return e.kind == "express"
	end),
	skin = SKIN_GOODS,
}
local function isEmote(shelf)
	return shelf == "taunt" or shelf == "express"
end

local function keyOf(shelf, id)
	return `{if isEmote(shelf) then "emote" else shelf}/{id}`
end

local function emoteOf(id)
	return List.find(EMOTES, function(e)
		return e.id == id
	end)
end

local function itemOf(shelf, id)
	return List.find(SHELVES[shelf], function(o)
		return o.id == id
	end)
end

local function owns(state, shelf, id)
	local item = itemOf(shelf, id)
	return (not not item) and (item.price == 0 or state.owned[keyOf(shelf, id)] == true)
end

local function equipped(state, shelf, id)
	if shelf == "skin" then
		local who, skin = table.unpack(string.split(id, "/"))
		return owns(state, shelf, id) and ((state.looks and state.looks[who]) and (state.looks and state.looks[who]).skin) == skin
	end
	return if isEmote(shelf) then state.equip[shelf] == id else List.includes(state.equip.skills, id)
end

local function buy(state, shelf, id)
	local item = itemOf(shelf, id)
	if not item or not ((item.price or 0) > 0) or owns(state, shelf, id) or state.points < item.price then
		return nil
	end
	return { points = state.points - item.price, owned = List.merge(state.owned, { [keyOf(shelf, id)] = true }) }
end

-- 品物1つの、いまの扱い。status: on 装備中 / have 入手済み / season シーズン報酬 / buy 買える / short 足りない
-- left: 買ったあとの残高（足りないときは負） / swap: 装備すると外れるスキル
local function offer(state, shelf, id)
	local v74 = itemOf(shelf, id)
	local price = v74.price
	local season = v74.season
	local left = state.points - (price or 0)
	local status = if equipped(state, shelf, id)
		then "on"
		else if owns(state, shelf, id) then "have" else if season then "season" else if left < 0 then "short" else "buy"
	local full = shelf == "skill" and status ~= "on" and #state.equip.skills >= SKILL_SLOTS
	return { status = status, left = left, swap = if full then state.equip.skills[1] else nil }
end

-- スキルは付け外し。枠がいっぱいなら、先に付けた方と入れ替える。エモートは種類ごとに、スキンはキャラごとに必ず1つ
local function equip(state, shelf, id)
	if not owns(state, shelf, id) then
		return nil
	end
	if shelf == "skin" then
		local who, skin = table.unpack(string.split(id, "/"))
		return { looks = List.merge(state.looks, { [who] = List.merge(state.looks and state.looks[who], { skin = skin }) }) }
	end
	if isEmote(shelf) then
		return { equip = List.merge(state.equip, { [shelf] = id }) }
	end
	local skills = state.equip.skills
	return {
		equip = List.merge(state.equip, {
			skills = if List.includes(skills, id)
				then List.filter(skills, function(s)
					return s ~= id
				end)
				else List.slice(List.concat(skills, { id }), -SKILL_SLOTS),
		}),
	}
end

-- 保存データを使える形に直す。持っていない物や、なくなった物の装備は外す
local function cleanEquip(state)
	local e = state.equip or {}
	local list = {} :: { string }
	for _, id in e.skills or {} do
		if not List.includes(list, id) then
			table.insert(list, id)
		end
	end
	local function emote(shelf)
		return if owns(state, shelf, e[shelf]) then e[shelf] else SHELVES[shelf][1].id
	end

	return {
		skills = List.slice(
			List.filter(list, function(id)
				return owns(state, "skill", id)
			end),
			-SKILL_SLOTS
		),
		taunt = emote("taunt"),
		express = emote("express"),
	}
end

-- 装備中のスキルの倍率をまとめる
local function collect(state, field)
	return List.reduce(state.equip.skills, function(all, id)
		for k, v in itemOf("skill", id) and itemOf("skill", id)[field] or {} do
			all[k] = (all[k] or 1) * v
		end
		return all
	end, {})
end

local function perksOf(state)
	return collect(state, "perks")
end

local function gainsOf(state)
	return collect(state, "gains")
end

return {
	SKILLS = SKILLS,
	SKILL_SLOTS = SKILL_SLOTS,
	EMOTES = EMOTES,
	SKIN_GOODS = SKIN_GOODS,
	SHELVES = SHELVES,
	keyOf = keyOf,
	emoteOf = emoteOf,
	itemOf = itemOf,
	owns = owns,
	equipped = equipped,
	buy = buy,
	offer = offer,
	equip = equip,
	cleanEquip = cleanEquip,
	perksOf = perksOf,
	gainsOf = gainsOf,
}
