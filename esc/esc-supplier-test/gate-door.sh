#!/bin/sh
# Writes who may reach the web page: one address, the edge's. Anything that is not one plain IPv4 address stops the gate.
set -eu
door=${DOOR_FILE:-/etc/nginx/door.conf}
rm -f "$door"
address=${EDGE_SOURCE_IP:-}
case $address in *[!0-9.]*) address= ;; esac  # a second line would pass a check line by line
if ! printf '%s\n' "$address" | grep -Eqx '([0-9]{1,3}[.]){3}[0-9]{1,3}' || [ "$address" = 0.0.0.0 ]; then
  echo "gate-door: EDGE_SOURCE_IP is not one address, the gate stays shut" >&2
  exit 1
fi
printf 'allow %s;\ndeny all;\n' "$address" > "$door"
