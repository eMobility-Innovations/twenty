#!/usr/bin/env bash
# Package the changed server files and the sign-in page for esc/rc/Dockerfile.
# Run after `nx build twenty-server` and `nx build twenty-front`. Usage: package.sh OUT.tgz
set -euo pipefail
out=$1
root=$(git rev-parse --show-toplevel)
cd "$root"
[ -z "$(git status --porcelain)" ] || { echo "commit your changes first" >&2; exit 1; }
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
src=packages/twenty-server/src
git diff --name-only f7fed3afdc7de0d2c171952bf246062bbdc2f194 HEAD -- "$src" |
  grep -E '\.ts$' | grep -vE '\.spec\.ts$' | while read -r file; do
    path=${file#"$src"/}; path=${path%.ts}.js
    mkdir -p "$work/server/$(dirname "$path")"
    cp "packages/twenty-server/dist/$path" "$work/server/$path"
  done
mkdir "$work/front"
(cd packages/twenty-front/build && tar cf - --exclude '*.map' .) | tar xf - -C "$work/front"
cp esc/rc/Dockerfile esc/rc/docker-compose.override.yml "$work/"
git rev-parse HEAD > "$work/REVISION"
COPYFILE_DISABLE=1 tar czf "$out" -C "$work" .
