-- 1人分の記録の形（元の save.js）。保存から読んだ値はそのまま信じず、必ず clean で使える形に直す。
local Characters = require("../Logic/Characters")
local Config = require("../Logic/Config")
local Cosmetics = require("../View/Cosmetics")
local List = require("../Logic/List")
local Shop = require("./Shop")

-- 記録の形の番号。前の版と読み方が変わるときに増やす
local FORMAT = 1

local function obj(v): any
	return if type(v) == "table" then v else {}
end
local function whole(v): number?
	return if type(v) == "number" and v == v and v >= 0 and v < 2 ^ 53 then math.floor(v) else nil
end

-- 新しい人の記録。lastChar は、入ったときに Session が決める
local function fresh()
	return {
		points = 0,
		owned = {},
		equip = Shop.cleanEquip({ owned = {} }),
		season = nil :: { no: number, xp: number }?,
		best = {},
		cleared = {},
		lastChar = nil :: string?,
		common = "rocket",
		looks = {},
		volume = 3,
		lang = nil :: string?, -- 選んでいなければ、端末の言葉に合わせる
	}
end

local function clean(raw)
	local d, out = obj(raw), fresh()
	out.points = whole(d.points) or 0
	for key, v in obj(d.owned) do
		if type(key) == "string" and v == true then
			out.owned[key] = true
		end
	end
	local season = obj(d.season)
	if whole(season.no) and whole(season.xp) then
		out.season = { no = whole(season.no) :: number, xp = whole(season.xp) :: number }
	end
	for key, v in obj(d.best) do
		if type(key) == "string" and whole(obj(v).points) and whole(obj(v).stars) then
			out.best[key] = { points = whole(v.points), stars = math.min(3, whole(v.stars) :: number) }
		end
	end
	for key, v in obj(d.cleared) do
		if type(key) == "string" and v == true then
			out.cleared[key] = true
		end
	end
	for _, id in Characters.CHARACTER_IDS do
		local look = obj(d.looks)[id]
		if type(look) == "table" then
			out.looks[id] = Cosmetics.cleanLook(id, look)
		end
	end
	out.lastChar = if List.includes(Characters.CHARACTER_IDS, d.lastChar) then d.lastChar else nil
	out.common = if List.includes(Config.ONI_FOULS, d.common) then d.common else out.common
	out.volume = if List.includes({ 0, 1, 2, 3 }, d.volume) then d.volume else out.volume
	out.lang = if d.lang == "ja" or d.lang == "en" then d.lang else nil
	local equip = obj(d.equip)
	local skills = {}
	for _, id in obj(equip.skills) do
		if type(id) == "string" then
			table.insert(skills, id)
		end
	end
	out.equip = Shop.cleanEquip({
		owned = out.owned,
		equip = {
			skills = skills,
			taunt = if type(equip.taunt) == "string" then equip.taunt else nil,
			express = if type(equip.express) == "string" then equip.express else nil,
		},
	})
	return out
end

return { FORMAT = FORMAT, fresh = fresh, clean = clean }
