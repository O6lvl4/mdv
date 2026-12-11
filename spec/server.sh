#!/bin/sh
# What a running server gives away and what it accepts. It needs a process and
# symbolic links, so it is a script and not a `test` block.
set -eu
mdv=${1:-bin/mdv}
dir=$(mktemp -d)
mkdir -p "$dir/in/sub" "$dir/out" "$dir/home"
echo '# inside' > "$dir/in/a.md"
echo '# secret' > "$dir/out/secret.md"
echo 'key = 1' > "$dir/out/.env"
ln -s "$dir/out/secret.md" "$dir/in/link.md"
ln -s "$dir/out" "$dir/in/linkdir"

HOME="$dir/home" MDV_WEB="$(pwd)/dist" "$mdv" "$dir/in/a.md" --no-open > "$dir/log" &
pid=$!
trap 'kill $pid; rm -r "$dir"' EXIT
until [ -s "$dir/log" ]; do sleep 0.1; done
base=$(sed -n '1s|\(http://[^/]*\).*|\1|p' "$dir/log")

fail() { echo "FAILED: $1"; exit 1; }
expect() { # <status> <what> <curl arguments…>
  want=$1 what=$2
  shift 2
  got=$(curl -s --path-as-is -o "$dir/body" -w '%{http_code}' "$@")
  [ "$got" = "$want" ] || fail "$what answered $got, expected $want"
}

# A symbolic link out of the root gives away neither names nor times.
expect 200 'a file' "$base/-/file/a.md"
grep -q '^# inside' "$dir/body" || fail 'a file does not come as it is'
expect 200 'the root' "$base/-/list/"
grep -q '"files":\["a.md"\]' "$dir/body" || fail "the root lists $(cat "$dir/body")"
expect 200 'a directory' "$base/-/list/sub"
for p in link.md linkdir linkdir/secret.md; do
  expect 404 "the file $p" "$base/-/file/$p"
  expect 404 "the list $p" "$base/-/list/$p"
  [ -z "$(curl -s "$base/-/stamp/$p")" ] || fail "the time of $p is shown"
done
[ -n "$(curl -s "$base/-/stamp/a.md")" ] || fail 'no time for a.md'
expect 403 'a path out of the root' "$base/-/file/../../etc/passwd"
expect 403 'an encoded path out of the root' "$base/-/file/%2e%2e/out/secret.md"
expect 403 'a hidden file' "$base/-/file/.env"

# A path elsewhere is open to the page that has the key, and to no other.
key=$(sed -n '1s|.*&key=\([0-9a-f]*\)$|\1|p' "$dir/log")
[ ${#key} = 32 ] || fail "the key is '$key'"
out="root=$dir/out"
for k in '' "&key=" "&key=${key%?}" "&key=${key}0"; do
  expect 403 "a file elsewhere with '$k'" "$base/-/file/secret.md?$out$k"
  expect 403 "a list elsewhere with '$k'" "$base/-/list/?$out$k"
  expect 403 "a time elsewhere with '$k'" "$base/-/stamp/secret.md?$out$k"
  expect 403 "a search with '$k'" "$base/-/find?path=$dir/out/secret.md$k"
done
expect 200 'a search' "$base/-/find?path=$dir/out/secret.md&key=$key"
[ "$(cat "$dir/body")" = "{\"root\":\"$dir/out\",\"at\":\"secret.md\"}" ] || fail "found $(cat "$dir/body")"
expect 200 'a search under the root' "$base/-/find?path=$dir/in/sub/../a.md&key=$key"
[ "$(cat "$dir/body")" = '{"root":"","at":"a.md"}' ] || fail "found $(cat "$dir/body")"
expect 200 'a search from the home directory' "$base/-/find?path=~/&key=$key"
grep -q "\"root\":\"$dir/home\",\"at\":\"\"" "$dir/body" || fail "found $(cat "$dir/body")"
expect 200 'a search from where the command runs' "$base/-/find?path=README.md&key=$key"
expect 404 'a search for nothing' "$base/-/find?path=$dir/none.md&key=$key"
expect 200 'a file elsewhere' "$base/-/file/secret.md?$out&key=$key"
grep -q '^# secret' "$dir/body" || fail 'a file elsewhere does not come as it is'
expect 403 'a hidden file elsewhere' "$base/-/file/.env?$out&key=$key"
expect 403 'a path out of a root elsewhere' "$base/-/file/../in/a.md?$out&key=$key"
expect 403 'a relative root' "$base/-/file/a.md?root=in&key=$key"

# The page is the files of dist/ and nothing beside them.
for a in $(sed -n 's/^const FILES = \[\(.*\)\];/\1/p' dist/sw.js | tr -d '"' | tr ',' ' '); do
  expect 200 "$a" "$base/${a#./}"
done
expect 404 'a path out of the page' "$base/../../../etc/passwd"
expect 404 'a path out of the page, encoded' "$base/%2e%2e/%2e%2e/etc/passwd"
expect 404 'a file of mdv that is not there' "$base/nothing.js"

# The settings take a JSON object from mdv's own page and nothing else.
saved="$dir/home/.config/mdv/settings.json"
post() { expect "$1" "$2" -X POST --data-binary "$3" "$base/-/settings" -H "${4:-X-Mdv: settings}"; }
post 403 'a post without the header' '{}' 'X-Other: 1'
expect 403 'a get without the header' "$base/-/settings"
expect 200 'the settings before any' -H 'X-Mdv: settings' "$base/-/settings"
[ "$(cat "$dir/body")" = '{}' ] || fail 'settings from nowhere'
expect 403 'another host name' -H 'Host: evil.example' "$base/"
post 400 'broken JSON' '{'
post 400 'an array' '[]'
awk 'BEGIN { printf "{\"css\":\""; for (i = 0; i < 70000; i++) printf "a"; printf "\"}" }' > "$dir/big"
post 400 'too large a body' "@$dir/big"
[ ! -e "$saved" ] || fail 'a refused post was saved'
post 200 'the settings' '{"css":"\"><script>x</script>"}'
[ "$(cat "$saved")" = '{"css":"\"><script>x</script>"}' ] || fail 'the settings were not saved as sent'
! curl -s -X OPTIONS -D - -o /dev/null -H 'Origin: https://evil.example' "$base/-/settings" | grep -qi '^access-control-allow' || fail 'another site is allowed in'
curl -s -H 'X-Mdv: settings' "$base/-/settings" | cmp -s - "$saved" || fail 'the settings do not come back as saved'
expect 200 'a page with settings' "$base/?at=a.md"
! grep -q '<script>x' "$dir/body" || fail 'the settings broke out of their attribute'
echo 'server: ok'
