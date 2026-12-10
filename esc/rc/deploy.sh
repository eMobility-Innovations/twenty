#!/usr/bin/env bash
# Update the Remote Crew CRM to a new company-login package. Run on CT175 as root.
# Usage: deploy.sh PACKAGE.tgz   (made by package.sh). Goes back by itself if unhealthy.
set -euo pipefail
umask 077
build=$(mktemp -d /root/twenty-rc-login-build.XXXXXX)
trap 'rm -rf "$build"' EXIT
tar xzf "$1" -C "$build" --no-same-owner 2>/dev/null
tag="v2.57.1-$(cut -c1-9 "$build/REVISION")"
docker build -q --build-arg IMAGE_REVISION="$(cat "$build/REVISION")" -t "twenty-rc-login:$tag" "$build"
cd /root/twenty-rc
previous=$(sed -n 's/^RC_IMAGE_TAG=//p' .env)
use() { sed -i "s/^RC_IMAGE_TAG=.*/RC_IMAGE_TAG=$1/" .env; docker compose up -d --no-deps server worker; }
health() { docker inspect -f '{{.State.Health.Status}}' twenty-rc-server-1; }
use "$tag" || { use "$previous"; echo "RESULT_ROLLED_BACK to $previous"; exit 1; }
for _ in $(seq 1 40); do [ "$(health)" = healthy ] && break; sleep 6; done
if [ "$(health)" != healthy ] || ! curl -fsS http://localhost:3001/client-config | grep -q '"keycloak":true'; then
  docker logs --tail 40 twenty-rc-server-1 || true
  use "$previous"; echo "RESULT_ROLLED_BACK to $previous"; exit 1
fi
echo "RESULT_DEPLOYED $tag (was $previous)"
