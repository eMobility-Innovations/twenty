#!/usr/bin/env bash
# gate.conf and gate-door.sh with a real nginx on this machine's loopback: the edge's address gets in, another does not.
set -euo pipefail
cd "$(dirname "$0")/.."
dir=$(mktemp -d /tmp/gate.XXXXXX)
trap '[ ! -s "$dir/pid" ] || kill "$(cat "$dir/pid")" 2>/dev/null; [ -z "${crm:-}" ] || kill "$crm" 2>/dev/null; rm -rf "${dir:?}"' EXIT
fail() { echo "FAIL: $1" >&2; exit 1; }
door() { EDGE_SOURCE_IP=$1 DOOR_FILE="$dir/door.conf" sh ./gate-door.sh 2>/dev/null; }

for wrong in "" all 0.0.0.0 0.0.0.0/0 "10.0.0.1; allow all" $'10.0.0.1\nall' 10.0.0; do
  echo "allow all;" > "$dir/door.conf"
  if door "$wrong"; then fail "the door took: $wrong"; fi
  [ ! -e "$dir/door.conf" ] || fail "an old door is left after: $wrong"
done
door 10.0.0.1
[ "$(cat "$dir/door.conf")" = $'allow 10.0.0.1;\ndeny all;' ] || fail "the door is not one address"

command -v nginx >/dev/null && nginx -V 2>&1 | grep -q -- '--with-stream' ||
  { echo "SKIPPED: no nginx with stream here. THIS RUN DID NOT CHECK gate.conf, only gate-door.sh" >&2; exit 0; }
read -r web in out <<<"$(python3 -c 'import socket
s = [socket.socket() for _ in range(3)]
[x.bind(("127.0.0.1", 0)) for x in s]
print(*[x.getsockname()[1] for x in s])')"
mkdir "$dir/web"; echo "the CRM" > "$dir/web/index.html"
python3 -m http.server "$web" --bind 127.0.0.1 --directory "$dir/web" >/dev/null 2>&1 & crm=$!
sed -e "s|listen 3000;|listen 127.0.0.1:$in;|" -e "s|listen 443;|listen 127.0.0.1:$out;|" -e "s|server:3000|127.0.0.1:$web|" \
  -e "s|sign-in.edge:443|127.0.0.1:9|" -e "s|/etc/nginx/door.conf|$dir/door.conf|" gate.conf > "$dir/nginx.conf"
run() { nginx -p "$dir" -c "$dir/nginx.conf" -g "pid $dir/pid; error_log $dir/log;" "$@"; }
page() { curl -s -m 5 --retry 5 --retry-connrefused --retry-delay 1 "http://127.0.0.1:$in/" || true; }

rm "$dir/door.conf"
if run -t 2>/dev/null; then fail "the gate starts without a door"; fi
door 127.0.0.1; run
[ "$(page)" = "the CRM" ] || fail "the edge does not get in: $(cat "$dir/log")"
door 192.0.2.1; run -s reload; sleep 1
[ -z "$(page)" ] || fail "a machine that is not the edge gets in"
echo "gate: ok"
