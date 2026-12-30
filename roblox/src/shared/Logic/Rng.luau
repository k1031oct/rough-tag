-- 種を決めた乱数。元のゲーム（src/logic/rng.js）とまったく同じ並びを返す

-- 32ビットの掛け算（JavaScript の Math.imul）
local function imul(a, b)
	local ah, al = bit32.rshift(a, 16), bit32.band(a, 0xffff)
	local bh, bl = bit32.rshift(b, 16), bit32.band(b, 0xffff)
	return bit32.band(al * bl + bit32.lshift(bit32.band(ah * bl + al * bh, 0xffff), 16), 0xffffffff)
end

local function createRng(seed)
	local a = seed % 2 ^ 32
	return function()
		a = bit32.band(a + 0x6d2b79f5, 0xffffffff)
		local t = imul(bit32.bxor(a, bit32.rshift(a, 15)), bit32.bor(1, a))
		t = bit32.bxor(bit32.band(t + imul(bit32.bxor(t, bit32.rshift(t, 7)), bit32.bor(61, t)), 0xffffffff), t)
		return bit32.bxor(t, bit32.rshift(t, 14)) / 4294967296
	end
end

return { createRng = createRng }
