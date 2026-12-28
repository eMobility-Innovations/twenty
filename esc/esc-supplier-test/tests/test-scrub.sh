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

sql -v ON_ERROR_STOP=1 -f tests/fixture.sql
if sql -1 -f scrub.sql >/dev/null 2>&1; then fail "it ran without this_is_the_test_copy=yes"; fi
[ "$(sql -c 'select count(*) from core."webhook"')" = 1 ] || fail "the refused run changed something"
out=$(sql -v this_is_the_test_copy=yes -1 -f scrub.sql)
[ "$(grep -c '|0$' <<<"$out")" = 12 ] || fail "something is left over: $out"
[ "$(sql -c 'select count(*) from workspace_a."workflowAutomatedTrigger"')" = 0 ] || fail "a workflow trigger is left"
[ "$(sql -c 'select count(*) from core."keyValuePair"')" = 1 ] || fail "only stored settings may go from keyValuePair"
[ "$(sql -c 'select name from workspace_a.company')" = "A supplier" ] || fail "the supplier is gone"
[ "$(sql -c 'select count(*) from workspace_a.message')" = 0 ] || fail "a colleague's mail is left"
[ "$(sql -c "select string_agg(name, ',') from workspace_a.\"timelineActivity\"")" = company.updated ] ||
  fail "the history keeps a mail's subject, or lost a supplier's change"
[ "$(sql -c 'select count(*) from workspace_a."workflowRun"')" = 0 ] || fail "an old workflow run is left"
[ "$(sql -c "select string_agg(name, ',') from workspace_a.\"workflowVersion\" where steps <> '[]'")" = plain ] ||
  fail "the wrong workflow lost its steps"

sql -c 'ALTER TABLE workspace_a.company ADD "portalPassword" text'
said=$(sql -v this_is_the_test_copy=yes -1 -f scrub.sql 2>&1) && fail "an unknown secret column did not stop it"
grep -q 'workspace_a.company.portalPassword' <<<"$said" || fail "it does not name the unknown column: $said"
sql -c 'ALTER TABLE workspace_a.company DROP "portalPassword"'

sql -c 'ALTER TABLE core."webhook" RENAME TO "webhookNew"; INSERT INTO core."apiKey" DEFAULT VALUES'
if sql -v this_is_the_test_copy=yes -1 -f scrub.sql >/dev/null 2>&1; then fail "a renamed table did not stop it"; fi
[ "$(sql -c 'select count(*) from core."apiKey"')" = 1 ] || fail "a stopped run left half of its work"
echo "scrub.sql: ok"
