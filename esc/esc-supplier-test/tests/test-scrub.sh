#!/usr/bin/env bash
# scrub.sql against a small database with one row of everything that must go, and one supplier that must stay.
# Its database is its own: a throwaway PostgreSQL 16 on a socket in a temporary folder.
set -euo pipefail
cd "$(dirname "$0")/.."
bin=
for try in "${PG_BIN:-}" /usr/lib/postgresql/16/bin /opt/homebrew/opt/postgresql@16/bin; do
  [ -x "$try/initdb" ] && { bin=$try; break; }
done
[ -n "$bin" ] || { echo "SKIPPED: no PostgreSQL 16 here. THIS RUN DID NOT CHECK scrub.sql" >&2; exit 0; }

dir=$(mktemp -d /tmp/scrub.XXXXXX)
trap '"$bin/pg_ctl" -D "$dir/data" -m immediate stop >/dev/null 2>&1; rm -rf "${dir:?}"' EXIT
"$bin/initdb" -D "$dir/data" -U postgres -A trust --no-sync >/dev/null
"$bin/pg_ctl" -D "$dir/data" -o "-c listen_addresses='' -k $dir" -l "$dir/log" -w start >/dev/null
sql() { "$bin/psql" -h "$dir" -U postgres -qAtX "$@"; }
fail() { echo "FAIL: $1" >&2; exit 1; }

three=one@example.com,two@example.com,three@example.com
yes=(-v this_is_the_test_copy=yes -v "only_these=$three")
members() { sql -c 'select string_agg(id::text, $$,$$ order by id) from core."userWorkspace"'; }

sql -v ON_ERROR_STOP=1 -f tests/fixture.sql
if sql -1 -f scrub.sql >/dev/null 2>&1; then fail "it ran without this_is_the_test_copy=yes"; fi
if sql -v this_is_the_test_copy=yes -1 -f scrub.sql >/dev/null 2>&1; then fail "it ran without the three people"; fi
for wrong in "" "${three%,*}" "$three,four@example.com" "$three,nobody@example.com" "${three%,*},nobody@example.com" "${three%,*},gone@example.com"; do
  said=$(sql -v this_is_the_test_copy=yes -v "only_these=$wrong" -1 -f scrub.sql 2>&1) && fail "it ran for: $wrong"
  grep -q 'exactly three people get in' <<<"$said" || fail "it stopped for another reason: $said"
  ! grep -q '@example' <<<"$said" || fail "the message shows an address"
done
[ "$(members)" = 11,12,13,14,15,16 ] || fail "a refused run changed the members"
[ "$(sql -c 'select count(*) from core."webhook"')" = 1 ] || fail "the refused run changed something"
out=$(sql "${yes[@]}" -1 -f scrub.sql)
[ "$(grep -c '|0$' <<<"$out")" = 26 ] || fail "something is left over: $out"
[ "$(members)" = 11,12,13 ] || fail "somebody else is still a member, or one of the three is not: $(members)"
[ "$(sql -c 'select count(*) from core."keyValuePair"')" = 1 ] || fail "only stored settings may go from keyValuePair"
[ "$(sql -c 'select name from workspace_a.company')" = "A supplier" ] || fail "the supplier is gone"
[ "$(sql -c 'select count(*) from workspace_a.message')" = 0 ] || fail "a colleague's mail is left"
[ "$(sql -c "select string_agg(what, ',') from workspace_a.\"timelineActivity\"")" = "a change" ] ||
  fail "the history keeps a mail's subject, or lost a supplier's change"
[ "$(sql -c 'select count(*) from workspace_a."workflowRun"')" = 0 ] || fail "an old workflow run is left"
[ "$(sql -c "select string_agg(name, ',') from core.\"workflowVersion\" where steps <> '[]'")" = plain ] ||
  fail "the wrong workflow lost its steps"
[ "$(sql -c 'select who from core."roleTarget"')" = "a person" ] || fail "a person lost a role, or a key kept one"
[ "$(sql -c "select count(*) from workspace_a.\"_supplierFormRecipient\" where \"tokenHash\" = 'production'")" = 0 ] || fail "a supplier's real form link works here"
[ "$(sql -c 'select count("tokenHash") from workspace_a."_supplierFormRecipient"')" = 1 ] || fail "a form link appeared or vanished"
[ "$(sql -c 'select count(*) from core.application where "autoUpgrade"')" = 0 ] || fail "an app still upgrades itself"

sql -c 'ALTER TABLE workspace_a.company ADD "portalPassword" text'
said=$(sql "${yes[@]}" -1 -f scrub.sql 2>&1) && fail "an unknown secret column did not stop it"
grep -q 'ws.company.portalPassword' <<<"$said" || fail "it does not name the unknown column: $said"
sql -c 'ALTER TABLE workspace_a.company DROP "portalPassword"'
sql -c 'CREATE TABLE core."vaultCredential"(id int)'
said=$(sql "${yes[@]}" -1 -f scrub.sql 2>&1) && fail "an unknown secret table did not stop it"
grep -q 'core.vaultCredential' <<<"$said" || fail "it does not name the unknown table: $said"
sql -c 'DROP TABLE core."vaultCredential"'
sql -c 'CREATE TABLE core."robot"("cronSettings" jsonb)'
said=$(sql "${yes[@]}" -1 -f scrub.sql 2>&1) && fail "an unknown timetable did not stop it"
grep -q 'core.robot.cronSettings' <<<"$said" || fail "it does not name the unknown timetable: $said"
sql -c 'DROP TABLE core."robot"'

sql -c 'ALTER TABLE core."webhook" RENAME TO "webhookNew"; INSERT INTO core."apiKey" DEFAULT VALUES'
if sql "${yes[@]}" -1 -f scrub.sql >/dev/null 2>&1; then fail "a renamed table did not stop it"; fi
[ "$(sql -c 'select count(*) from core."apiKey"')" = 1 ] || fail "a stopped run left half of its work"
echo "scrub.sql: ok"
