-- アップロードした音の番号（rbxassetid://…）。空のままなら、Roblox に最初から入っている音の高さを変えて代わりに鳴らす。
-- 元のゲームと同じ音は、プロジェクトのファイル roblox/sounds に書き出してある。
-- sfx は全部の効果音をつないだ1本で、どこからどこまでがどの音かは SPRITE（書き出すときに作る）を見る。
return {
	sfx = "",
	menu = "",
	play = "",
	result = "",
	SPRITE = {} :: { [string]: { number } },
}
