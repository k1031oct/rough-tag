-- src の中のモジュールを、Studio を使わずに Lune で動かすための土台。
-- Roblox の部品は Lune の互換品、サービスや時計は代用品を使う。
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local roblox = require("@lune/roblox")

local Engine = {}
local Instance = roblox.Instance

function Engine.signal()
	local list = {}
	local s = {}
	function s:Connect(fn)
		table.insert(list, fn)
		return {
			Disconnect = function()
				local i = table.find(list, fn)
				if i then
					table.remove(list, i)
				end
			end,
		}
	end
	function s.fire(...)
		for _, fn in table.clone(list) do
			fn(...)
		end
	end
	return s
end

roblox.implementMethod("WorldRoot", "BulkMoveTo", function(_, parts, frames)
	assert(#parts == #frames, "BulkMoveTo の数が合わない")
	for i, p in parts do
		p.CFrame = frames[i]
	end
end)
roblox.implementMethod("Instance", "WaitForChild", function(self, name)
	return assert(self:FindFirstChild(name), name .. " がない")
end)

roblox.implementMethod("ContentProvider", "PreloadAsync", function() end)
-- 画面の部品の知らせ。Lune には無いので、つないでも何も起きない代用にする（押すのは Kit の page から）
local quiet = Engine.signal()
for _, name in { "MouseEnter", "MouseLeave" } do
	roblox.implementProperty("GuiObject", name, function()
		return quiet
	end)
end
roblox.implementProperty("GuiButton", "Activated", function()
	return quiet
end)

-- services: 名前 → 代用品。戻り値の load は "shared/View/Scene" のような道筋を受け取る
function Engine.new(services, extra)
	local place = Instance.new("DataModel")
	local loaded = {}
	local globals = {
		workspace = place:GetService("Workspace"),
		game = {
			JobId = "test",
			BindToClose = function() end,
			GetService = function(_, name)
				return (services and services[name]) or place:GetService(name)
			end,
		},
	}
	for _, name in
		{
			"Instance",
			"Vector3",
			"Vector2",
			"CFrame",
			"Color3",
			"UDim",
			"UDim2",
			"Enum",
			"ColorSequence",
			"ColorSequenceKeypoint",
			"NumberSequence",
			"NumberSequenceKeypoint",
			"NumberRange",
			"Font",
			"Rect",
			"TweenInfo",
			"Ray",
			"BrickColor",
		}
	do
		globals[name] = roblox[name]
	end
	-- 待つ物はない。始めた仕事は、その場で最後まで進める
	globals.task = {
		spawn = function(fn)
			fn()
		end,
		wait = function() end,
		delay = function() end,
	}
	for k, v in extra or {} do
		globals[k] = v
	end
	local load
	function load(path)
		if loaded[path] then
			return loaded[path].value
		end
		local dir = string.split(path, "/")
		table.remove(dir)
		local env = table.clone(globals)
		env.require = function(target)
			local at = table.clone(dir)
			for _, step in string.split(target, "/") do
				if step == ".." then
					table.remove(at)
				elseif step ~= "." then
					table.insert(at, step)
				end
			end
			return load(table.concat(at, "/"))
		end
		local source = fs.readFile("src/" .. path .. ".luau")
		loaded[path] = { value = luau.load(source, { debugName = path, environment = env, injectGlobals = true })() }
		return loaded[path].value
	end
	return { place = place, load = load, globals = globals, workspace = place:GetService("Workspace") }
end

return Engine
