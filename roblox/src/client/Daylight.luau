-- 太陽の向きを、元のゲーム（lighting.js の sun）に合わせる。
-- Roblox は向きを直接は決められないので、時刻と緯度を少しずつ変え、一番近い組を選ぶ。
local Lighting = game:GetService("Lighting")

local SUN = Vector3.new(-330, 760, 230).Unit

local function aim()
	local best, clock, latitude = -1, Lighting.ClockTime, Lighting.GeographicLatitude
	for c = 10, 16, 0.2 do
		for l = -60, 60, 3 do
			Lighting.ClockTime, Lighting.GeographicLatitude = c, l
			local near = Lighting:GetSunDirection():Dot(SUN)
			if near > best then
				best, clock, latitude = near, c, l
			end
		end
	end
	Lighting.ClockTime, Lighting.GeographicLatitude = clock, latitude
end

return { aim = aim }
