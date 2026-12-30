-- シーズン報酬（無料のみ）。1プレイを終えるたびに進み、段階に届いた報酬はその場で自動的に受け取る。
-- 期間はサーバーの時計で決まる。数値はすべて仮（REPORT.md に一覧あり）
--
-- 状態 state は保存データの一部：{ points, owned, season: { no, xp } }
local DAY = 24 * 60 * 60 -- 秒
local SEASON = {
	start = 1798502400, -- シーズン1の初日（UTC）
	days = 56, -- 8週間
	step = 150, -- 1段階に必要なシール
	perMatch = 30, -- 1プレイ（3ラウンド）を終えるごと
	perStar = 10, -- 星1つごと
	again = 100, -- すでに持っている報酬の代わりに入るポイント
}

-- skin: 'キャラ/スキン'（view/cosmetics.js） / emote: shop.js の EMOTES
local TRACK = {
	{ points = 100 },
	{ skin = "pyoko/matsuri" },
	{ emote = "spin" },
	{ skin = "hariki/matsuri" },
	{ skin = "puko/matsuri" },
	{ points = 200 },
	{ skin = "dogu/matsuri" },
	{ emote = "cheer" },
	{ skin = "tanukeru/matsuri" },
	{ skin = "kuroe/matsuri" },
	{ skin = "pyoko/hoshi" },
	{ skin = "tanukeru/hoshi" },
	{ skin = "puko/hoshi" },
	{ skin = "hariki/hoshi" },
	{ skin = "dogu/hoshi" },
	{ skin = "kuroe/hoshi" },
}
local FULL = #TRACK * SEASON.step

local function seasonAt(now)
	return math.max(1, math.floor((now - SEASON.start) / DAY / SEASON.days) + 1)
end

local function daysLeft(now)
	return math.max(1, math.ceil((SEASON.start + seasonAt(now) * SEASON.days * DAY - now) / DAY))
end

local function levelOf(xp)
	return math.min(#TRACK, math.floor(xp / SEASON.step))
end

local function endOf(now)
	return SEASON.start + seasonAt(now) * SEASON.days * DAY
end

local function xpFor(stars)
	return SEASON.perMatch + stars * SEASON.perStar
end

local function rewardKey(r)
	return if r.skin then `skin/{r.skin}` else if r.emote then `emote/{r.emote}` else nil
end

-- いまのシーズンの進み具合。シーズンが変わっていたら0から（手に入れた報酬はなくならない）
local function current(state, now)
	return if (state.season and state.season.no) == seasonAt(now) then state.season else { no = seasonAt(now), xp = 0 }
end

-- 次の報酬まで。left: 残りのシール / plays: そこまでのプレイ回数 [少なくて, 多くて]。全部そろっていれば null
local function ahead(xp)
	if xp >= FULL then
		return nil
	end
	local left = SEASON.step - xp % SEASON.step
	return { left = left, plays = { math.ceil(left / xpFor(3)), math.ceil(left / xpFor(1)) } }
end

-- 1プレイ分を進める。gained: 今回届いた報酬 [{ level, reward, points }]（points は実際に入ったポイント）
local function advance(state, stars, now)
	local v55 = current(state, now)
	local no = v55.no
	local xp = v55.xp
	local next = math.min(FULL, xp + xpFor(stars))
	local owned = table.clone(state.owned)
	local points = state.points
	local gained = {}
	for i = levelOf(xp), levelOf(next) - 1 do
		local reward = TRACK[i + 1]
		local key = rewardKey(reward)
		local paid = if key == nil then reward.points else if owned[key] then SEASON.again else 0
		if key then
			owned[key] = true
		end
		points += paid
		table.insert(gained, { level = i + 1, reward = reward, points = paid })
	end
	return { change = { points = points, owned = owned, season = { no = no, xp = next } }, gained = gained, xp = next - xp }
end

return {
	SEASON = SEASON,
	TRACK = TRACK,
	FULL = FULL,
	seasonAt = seasonAt,
	daysLeft = daysLeft,
	levelOf = levelOf,
	endOf = endOf,
	xpFor = xpFor,
	rewardKey = rewardKey,
	current = current,
	ahead = ahead,
	advance = advance,
}
