-- 配列と表の小さな道具。元のゲーム（JavaScript）の配列の関数と、同じ順番・同じ結果になるようにしてある
local List = {}

function List.map(t, f)
	local out = table.create(#t)
	for i, v in t do
		out[i] = f(v, i)
	end
	return out
end

function List.filter(t, f)
	local out = {}
	for i, v in t do
		if f(v, i) then
			table.insert(out, v)
		end
	end
	return out
end

function List.find(t, f)
	for i, v in t do
		if f(v, i) then
			return v
		end
	end
	return nil
end

function List.findIndex(t, f)
	for i, v in t do
		if f(v, i) then
			return i
		end
	end
	return nil
end

function List.some(t, f)
	for i, v in t do
		if f(v, i) then
			return true
		end
	end
	return false
end

function List.every(t, f)
	for i, v in t do
		if not f(v, i) then
			return false
		end
	end
	return true
end

function List.reduce(t, f, value)
	for i, v in t do
		value = f(value, v, i)
	end
	return value
end

function List.flatMap(t, f)
	local out = {}
	for i, v in t do
		for _, w in f(v, i) do
			table.insert(out, w)
		end
	end
	return out
end

-- 次の3つは、番号 i を 0 から数えて渡す
function List.forEach(t, f)
	for i, v in t do
		f(v, i - 1)
	end
end
function List.map0(t, f)
	local out = table.create(#t)
	for i, v in t do
		out[i] = f(v, i - 1)
	end
	return out
end
function List.flatMap0(t, f)
	return List.flatMap(t, function(v, i)
		return f(v, i - 1)
	end)
end

function List.from(shape, f)
	local out = table.create(shape.length)
	for i = 1, shape.length do
		out[i] = f(nil, i - 1)
	end
	return out
end

function List.isArray(t)
	return type(t) == "table" and (t[1] ~= nil or next(t) == nil)
end

function List.includes(t, value)
	return table.find(t, value) ~= nil
end

-- 同じ順位のものの並びを変えない並べ替え。compare は差（負なら前）を返す
function List.sort(t, compare)
	for i = 2, #t do
		local v = t[i]
		local j = i - 1
		while j >= 1 and compare(t[j], v) > 0 do
			t[j + 1] = t[j]
			j -= 1
		end
		t[j + 1] = v
	end
	return t
end

function List.concat(...)
	local out = {}
	for _, t in { ... } do
		table.move(t, 1, #t, #out + 1, out)
	end
	return out
end

function List.merge(...)
	local out = {}
	for _, t in { ... } do
		for k, v in t do
			out[k] = v
		end
	end
	return out
end

function List.set(t)
	local out = {}
	for _, v in t do
		out[v] = true
	end
	return out
end

function List.keys(t)
	local out = {}
	for k in t do
		table.insert(out, k)
	end
	return out
end

-- JavaScript の Math.round（ちょうど半分は、大きい方へ）
function List.round(v)
	return math.floor(v + 0.5)
end

function List.hypot(x, y)
	return math.sqrt(x * x + y * y)
end

-- 配列の一部を取り出す。from は飛ばす数（負なら後ろから数えた残りの数）
function List.slice(t, from)
	local start = if from < 0 then math.max(0, #t + from) else from
	return table.move(t, start + 1, #t, 1, {})
end

-- 後ろの表の中身を、最初の表に書き込む
function List.assign(target, ...)
	for i = 1, select("#", ...) do
		for k, v in select(i, ...) or {} do
			target[k] = v
		end
	end
	return target
end

return List
