-- サーバーの入口。試合の進行（shared/Game/Session）を毎秒60回進め、端末とのやり取りをつなぐ。
-- 端末から受け取るのは、押している操作（Keys）と、メニューの頼みごと（Ask）だけ。判定はすべてこちらで行う。
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Codec = require(Shared.Net.Codec)
local Session = require(Shared.Game.Session)
local Vault = require(Shared.Game.Vault)

local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local Tell = Remotes:WaitForChild("Tell") -- 知らせ（必ず、順番どおりに届く）
local Ask = Remotes:WaitForChild("Ask")
local Snap = Remotes:WaitForChild("Snap") -- 試合の状態（速さを優先し、届かないこともある）
local Keys = Remotes:WaitForChild("Keys")

local STEP = 1 / 60
local BEHIND = 6 -- 1コマに進める上限。重くなったときに、遅れを取り戻そうとして止まるのを防ぐ
local EVERY = 2 -- 状態を送る間隔（歩数）
local AGAIN = 6 -- 決着の状態は、届かないと困るので送り直す
local LIMIT = { ask = 20, keys = 90 } -- 1秒に受け取る数

local random = Random.new()
local session = Session.new(function()
	return random:NextNumber()
end, os.time)

-- ---- 記録の保存

local AUTOSAVE = 60 -- 秒。サーバーが落ちても、失うのは最大でこの間の分
local studio = RunService:IsStudio()
-- Studio で試した記録が本番に混ざらないよう、名前を分ける。公開していない place では使えない
local usable, store = pcall(function()
	return DataStoreService:GetDataStore(if studio then "rough-tag-studio" else "rough-tag")
end)
local vault = Vault.new({
	store = if usable then store else nil,
	job = if game.JobId ~= "" then game.JobId else `studio-{os.time()}-{random:NextInteger(1, 1e9)}`,
	wait = task.wait,
	tries = if studio then 1 else nil,
})
local entering = {} -- 読み込んでいる途中の人
local closing = false

local function enter(player: Player)
	if entering[player] or session.people[player] or closing then
		return
	end
	entering[player] = true
	local saved, kept = vault:open(player.UserId)
	entering[player] = nil
	if player.Parent == Players and not closing then
		session:join(player, player.DisplayName, saved, kept)
	else
		vault:release(player.UserId) -- 待っている間に抜けた
	end
end
local function leave(player: Player)
	local person = session.people[player]
	if person then
		session:leave(player)
		vault:put(player.UserId, person.save, true)
	end
end
task.spawn(function()
	while true do
		task.wait(AUTOSAVE)
		for _, player in table.clone(session.order) do
			local person = session.people[player]
			if person then
				task.spawn(vault.put, vault, player.UserId, person.save)
			end
		end
	end
end)
-- サーバーが閉じるときは、全員の保存が終わるまで待つ（Roblox が待つのは30秒まで）
game:BindToClose(function()
	closing = true
	for _, player in table.clone(session.order) do
		task.spawn(leave, player)
	end
	local till = os.clock() + 25
	while os.clock() < till and (next(vault.busy) or next(entering)) do
		task.wait(0.1)
	end
end)

local spent = {} -- 人 → この1秒に受け取った数
local function allow(player: Player, kind: string): boolean
	local s = spent[player]
	local now = os.clock()
	if not s or now - s.at >= 1 then
		s = { at = now, ask = 0, keys = 0 }
		spent[player] = s
	end
	s[kind] += 1
	return s[kind] <= LIMIT[kind]
end

Ask.OnServerEvent:Connect(function(player: Player, what, ...)
	if player.Parent ~= Players or not allow(player, "ask") then
		return
	end
	if what == "hello" then -- 端末の用意ができた
		enter(player)
	else
		session:ask(player, what, ...)
	end
end)
Keys.OnServerEvent:Connect(function(player: Player, packed)
	if typeof(packed) ~= "buffer" or not allow(player, "keys") then
		return
	end
	local round, first, list = Codec.unpackInputs(packed)
	if round then
		session:input(player, round, first, list)
	end
end)
Players.PlayerRemoving:Connect(function(player: Player)
	spent[player] = nil
	leave(player)
end)

-- 試合を見ている人だけに送る
local function each(fn)
	for _, player in session.order do
		local person = session.people[player]
		if person.playing then
			fn(player, person)
		end
	end
end

local over = 0
local function step()
	local tick = session.tick
	local events = session:step()
	-- 「ラウンドが始まる」などは、その中の出来事より先に届ける
	for _, m in session.out do
		if m.to then
			Tell:FireClient(m.to, m.kind, m.data)
		else
			for _, player in session.order do
				Tell:FireClient(player, m.kind, m.data)
			end
		end
	end
	table.clear(session.out)
	if events then
		each(function(player)
			Tell:FireClient(player, "news", { id = session.roundId, tick = session.tick, list = events })
		end)
	end
	if session.phase ~= "round" then
		return
	end
	local ended = session.world.phase == "over"
	over = if ended then over + 1 else 0
	if (session.tick ~= tick and session.tick % EVERY == 0) or (ended and over % AGAIN == 1) then
		local packed = Codec.encode(session.world, session.roundId, session.tick)
		each(function(player, person)
			Snap:FireClient(player, packed, person.ack)
		end)
	end
end

local owed = 0
RunService.Heartbeat:Connect(function(dt: number)
	owed = math.min(owed + dt, STEP * BEHIND)
	while owed >= STEP do
		owed -= STEP
		step()
	end
end)
