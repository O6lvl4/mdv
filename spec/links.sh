#!/bin/sh
# What a symbolic link out of the root gives away: nothing, not even names or times.
# Needs a running server, so it is a script and not a `test` block.
set -eu
mdv=${1:-bin/mdv}
dir=$(mktemp -d)
mkdir -p "$dir/in/sub" "$dir/out"
echo '# inside' > "$dir/in/a.md"
echo '# secret' > "$dir/out/secret.md"
ln -s "$dir/out/secret.md" "$dir/in/link.md"
ln -s "$dir/out" "$dir/in/linkdir"

MDV_ASSETS=assets "$mdv" "$dir/in/a.md" --no-open > "$dir/log" &
pid=$!
trap 'kill $pid; rm -r "$dir"' EXIT
until [ -s "$dir/log" ]; do sleep 0.1; done
base=$(sed -n '1s|\(http://[^/]*\).*|\1|p' "$dir/log")

expect() { # <status> <path>
  got=$(curl -s -o "$dir/body" -w '%{http_code}' "$base/$2")
  [ "$got" = "$1" ] || { echo "FAILED: /$2 answered $got, expected $1"; exit 1; }
  ! grep -q secret.md\</a\>\</li "$dir/body" || { echo "FAILED: /$2 lists a file outside the root"; exit 1; }
}
expect 200 a.md
expect 200 ''
expect 200 sub
expect 404 link.md
expect 404 linkdir
expect 404 linkdir/secret.md
! curl -s "$base/" | grep -q linkdir || { echo "FAILED: the root lists a link"; exit 1; }
for p in linkdir linkdir/secret.md link.md; do
  [ -z "$(curl -s -H "X-Mdv-Path: /$p" "$base/.mdv/version")" ] || { echo "FAILED: the time of /$p is shown"; exit 1; }
done
[ -n "$(curl -s -H 'X-Mdv-Path: /a.md' "$base/.mdv/version")" ] || { echo 'FAILED: no time for /a.md'; exit 1; }
echo 'links: ok'
