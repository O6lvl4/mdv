#!/bin/sh
# What a running server gives away and what it accepts. It needs a process and
# symbolic links, so it is a script and not a `test` block.
set -eu
mdv=${1:-bin/mdv}
dir=$(mktemp -d)
mkdir -p "$dir/in/sub" "$dir/out" "$dir/home"
echo '# inside' > "$dir/in/a.md"
echo '# secret' > "$dir/out/secret.md"
ln -s "$dir/out/secret.md" "$dir/in/link.md"
ln -s "$dir/out" "$dir/in/linkdir"

HOME="$dir/home" MDV_ASSETS="$(pwd)/assets" "$mdv" "$dir/in/a.md" --no-open > "$dir/log" &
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
expect 200 'a file' "$base/a.md"
expect 200 'the root' "$base/"
! grep -q linkdir "$dir/body" || fail 'the root lists a link'
expect 200 'a directory' "$base/sub"
expect 404 'a link to a file' "$base/link.md"
expect 404 'a link to a directory' "$base/linkdir"
expect 404 'a file behind a link' "$base/linkdir/secret.md"
for p in linkdir linkdir/secret.md link.md; do
  [ -z "$(curl -s -H "X-Mdv-Path: /$p" "$base/.mdv/version")" ] || fail "the time of /$p is shown"
done
[ -n "$(curl -s -H 'X-Mdv-Path: /a.md' "$base/.mdv/version")" ] || fail 'no time for /a.md'

# The assets are a fixed set.
expect 200 'a font' "$base/.mdv/fonts/KaTeX_Main-Regular.woff2"
expect 404 'a path in a font name' "$base/.mdv/fonts/../../fonts/a.woff2"
expect 404 'a path out of the assets' "$base/.mdv/../../../etc/passwd"
for a in settings.js app.js panel.js figures.js highlight.js mermaid.js katex.js katex.css style.css themes.css fonts.css panel.css \
  $(sed -n 's|.*url(/.mdv/\([^)]*\)).*|\1|p' assets/fonts.css); do
  expect 200 "$a" "$base/.mdv/$a"
done

# The settings take a JSON object from mdv's own page and nothing else.
saved="$dir/home/.config/mdv/settings.json"
post() { expect "$1" "$2" -X POST --data-binary "$3" "$base/.mdv/settings" -H "${4:-X-Mdv: settings}"; }
post 403 'a post without the header' '{}' 'X-Other: 1'
expect 403 'a get without the header' "$base/.mdv/settings"
expect 200 'the settings before any' -H 'X-Mdv: settings' "$base/.mdv/settings"
[ "$(cat "$dir/body")" = '{}' ] || fail 'settings from nowhere'
expect 403 'another host name' -H 'Host: evil.example' "$base/"
post 400 'broken JSON' '{'
post 400 'an array' '[]'
awk 'BEGIN { printf "{\"css\":\""; for (i = 0; i < 70000; i++) printf "a"; printf "\"}" }' > "$dir/big"
post 400 'too large a body' "@$dir/big"
[ ! -e "$saved" ] || fail 'a refused post was saved'
post 200 'the settings' '{"css":"\"><script>x</script>"}'
[ "$(cat "$saved")" = '{"css":"\"><script>x</script>"}' ] || fail 'the settings were not saved as sent'
! curl -s -X OPTIONS -D - -o /dev/null -H 'Origin: https://evil.example' "$base/.mdv/settings" | grep -qi '^access-control-allow' || fail 'another site is allowed in'
curl -s -H 'X-Mdv: settings' "$base/.mdv/settings" | cmp -s - "$saved" || fail 'the settings do not come back as saved'
expect 200 'a page with settings' "$base/a.md"
! grep -q '<script>x' "$dir/body" || fail 'the settings broke out of their attribute'
echo 'server: ok'
