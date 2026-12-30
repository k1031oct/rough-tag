-- 記録の保存（DataStore）。Roblox の機能は外から渡すので、Lune の試験でもそのまま動く。
--   ・記録には「いま使っているサーバー」の印を付ける。印が別のサーバーの物なら書かないので、
--     急いで入り直しても、古いサーバーの遅れた保存が新しい記録を消すことはない
--   ・読み込めなかった人の記録には、最後まで書かない。空の記録で上書きしてしまうのを防ぐ
local Profile = require("../Meta/Profile")

local TRIES = 4 -- 失敗したときに試す回数
local HELD = 5 -- 前のサーバーの保存を待つ回数（4秒おき）。それでも空かなければ、落ちたとみなして引き継ぐ

local Vault = {}
Vault.__index = Vault

local function copy(v)
	if type(v) ~= "table" then
		return v
	end
	local out = {}
	for k, x in v do
		out[k] = copy(x)
	end
	return out
end
local function same(a, b): boolean
	if type(a) ~= "table" or type(b) ~= "table" then
		return a == b
	end
	for k, v in a do
		if not same(v, b[k]) then
			return false
		end
	end
	for k in b do
		if a[k] == nil then
			return false
		end
	end
	return true
end

-- o: { store = UpdateAsync を持つ物 or nil（保存できない場所）, job = このサーバーの印, wait = 秒を待つ関数, tries }
function Vault.new(o)
	return setmetatable({
		store = o.store,
		job = o.job,
		wait = o.wait,
		tries = o.tries or TRIES,
		open_ = {}, -- 番号 → 最後に書いた記録
		busy = {}, -- 番号 → 読み書きの最中か
	}, Vault)
end

-- 同じ人の読み書きは、1つずつ順番に行う
function Vault:turn(id: number, fn)
	while self.busy[id] do
		self.wait(0.1)
	end
	self.busy[id] = true
	local fine, a, b = pcall(fn)
	self.busy[id] = nil
	if not fine then
		error(a, 0)
	end
	return a, b
end

function Vault:update(id: number, change): (boolean, any)
	local fine, result
	for i = 1, self.tries do
		fine, result = pcall(function()
			return self.store:UpdateAsync(`u{id}`, change)
		end)
		if fine then
			return true, result
		end
		if i < self.tries then
			self.wait(2 ^ (i - 1))
		end
	end
	warn(`記録の読み書きに失敗（{id}）：{result}`)
	return false, result
end

-- 記録を読み、このサーバーの印を付ける。戻り値: 記録（新しい人は nil）, 保存できるか
function Vault:open(id: number): (any, boolean)
	if not self.store then
		return nil, false
	end
	return self:turn(id, function()
		for i = 0, HELD do
			local held, unknown, found = false, false, nil
			local fine = self:update(id, function(old)
				-- 途中でやり直されることがあるので、毎回はじめから決める
				held, unknown, found = false, false, nil
				if old ~= nil then
					if type(old) ~= "table" or type(old.format) ~= "number" or old.format > Profile.FORMAT then
						unknown = true
						return nil
					end
					held = old.job ~= nil and old.job ~= self.job and i < HELD
					if held then
						return nil
					end
					found = old.save
				end
				return { format = Profile.FORMAT, save = found, job = self.job }, { id }
			end)
			if not fine or unknown then
				return nil, false
			end
			if not held then
				self.open_[id] = copy(found) or {}
				return found, true
			end
			self.wait(4)
		end
		return nil, false
	end)
end

-- 記録を書く。done なら印を外して、ほかのサーバーに渡す。変わっていなければ、途中の保存は飛ばす
function Vault:put(id: number, save, done: boolean?)
	if not self.open_[id] then
		return
	end
	local now = copy(save)
	self:turn(id, function()
		local last = self.open_[id]
		if not last or (not done and same(last, now)) then
			return
		end
		local mine = true
		local fine = self:update(id, function(old)
			mine = type(old) == "table" and old.job == self.job
			if not mine then
				return nil
			end
			return { format = Profile.FORMAT, save = now, job = if done then nil else self.job }, { id }
		end)
		if done or not mine then
			self.open_[id] = nil
		elseif fine then
			self.open_[id] = now
		end
	end)
end

-- 読み込んだだけで、遊ばずに抜けた人。記録は変えずに、印だけを外す
function Vault:release(id: number)
	if self.open_[id] then
		self:put(id, self.open_[id], true)
	end
end

return Vault
