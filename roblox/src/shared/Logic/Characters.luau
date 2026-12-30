-- signature: 固有犯則
-- struggle: あがきの狙いのばらつき（小さいほどうまい） / nimble: 遊具に登って逃げるか
-- aggression: 犯則に踏み切る率 / caution: 視界内では我慢する率（AIの性格付け）
local CHARACTERS = {
	dogu = { signature = "burrow", aggression = 0.3, caution = 0.95, struggle = 0.42, nimble = false },
	pyoko = { signature = "double", aggression = 0.35, caution = 0.6, struggle = 0.32, nimble = true },
	tanukeru = { signature = "decoy", aggression = 0.3, caution = 0.85, struggle = 0.36, nimble = true },
	hariki = { signature = "roll", aggression = 0.9, caution = 0, struggle = 0.45, nimble = false },
	puko = { signature = "cloud", aggression = 0.3, caution = 0.3, struggle = 0.6, nimble = false },
	kuroe = { signature = "dive", aggression = 0.35, caution = 0.75, struggle = 0.34, nimble = true },
}
local CHARACTER_IDS = { "dogu", "pyoko", "tanukeru", "hariki", "puko", "kuroe" }

return {
	CHARACTERS = CHARACTERS,
	CHARACTER_IDS = CHARACTER_IDS,
}
