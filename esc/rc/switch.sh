#!/usr/bin/env bash
# First switch-over of the Remote Crew CRM to the company-login image, run on CT175 as root
# on 2026-12-10. Backs up first and rolls back by itself if the new version is not healthy.
set -euo pipefail
umask 077
cd /root/twenty-rc
B=/root/twenty-rc-backup-$(date -u +%Y%m%dT%H%M%SZ); mkdir "$B"
cp -a docker-compose.yml .env "$B/"
docker exec twenty-rc-db-1 pg_dump -U postgres -Fc default > "$B/default.dump"
docker exec -i twenty-rc-db-1 pg_restore -l < "$B/default.dump" > "$B/contents.txt"
[ "$(grep -c 'TABLE DATA' "$B/contents.txt")" -gt 50 ] || { echo "BACKUP LOOKS SHORT, stopping"; exit 1; }
echo "backup $B $(du -h "$B/default.dump" | cut -f1), $(grep -c 'TABLE DATA' "$B/contents.txt") tables"
secret=$(docker exec twenty-rc-db-1 psql -U postgres -d default -At -c "select \"clientSecret\" from core.\"workspaceSSOIdentityProvider\" where \"clientID\"='twenty-rc'")
[[ "$secret" =~ ^[A-Za-z0-9_-]{32}$ ]] || { echo "unexpected credential shape, stopping"; exit 1; }
printf '\nAUTH_KEYCLOAK_CLIENT_SECRET=%s\nRC_IMAGE_TAG=v2.57.1-4f6f15741\n' "$secret" >> .env
cp /root/twenty-rc-login-build/docker-compose.override.yml docker-compose.override.yml
rollback() { echo "ROLLING BACK"; rm -f docker-compose.override.yml; cp -a "$B/.env" .env; docker compose up -d --no-deps server worker; echo RESULT_ROLLED_BACK; exit 1; }
docker compose config -q || rollback
docker compose up -d --no-deps server worker || rollback
for _ in $(seq 1 40); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' twenty-rc-server-1)" = healthy ] && break; sleep 6
done
[ "$(docker inspect -f '{{.State.Health.Status}}' twenty-rc-server-1)" = healthy ] || { docker logs --tail 40 twenty-rc-server-1; rollback; }
curl -fsS http://localhost:3001/client-config | grep -q '"keycloak":true' || rollback
echo RESULT_SWITCHED
