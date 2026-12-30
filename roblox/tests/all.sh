#!/bin/sh
# 全部の試験を同時に走らせる。1つでも失敗したら 1 を返す
cd "$(dirname "$0")/.." || exit 1
out=$(mktemp -d)
i=0
while read -r line; do
  i=$((i + 1))
  # shellcheck disable=SC2086
  (lune run $line >"$out/$i" 2>&1; echo $? >"$out/$i.code") &
done <<LIST
tests/session net
tests/session menu
tests/session crowd
tests/music
tests/vault
tests/smoke menu
tests/smoke match
tests/smoke pad
LIST
wait
bad=0
for f in "$out"/*.code; do
  if [ "$(cat "$f")" != 0 ]; then bad=1; echo "--- 失敗"; fi
  cat "${f%.code}"
done
rm -r "$out"
exit $bad
