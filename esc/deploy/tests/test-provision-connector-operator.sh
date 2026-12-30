#!/usr/bin/env bash
# Covers provision-connector-operator.sh (ai-connector-gateway `crm` connector, 2026-11-29) against a fake
# `docker` (psql answers + the api-key command) and a fake `curl` (Twenty's /metadata GraphQL).
# What must hold: a dry run writes nothing; every apply that opens password auth for the sign-up closes
# it again and revokes the temporary admin key, even when the sign-up fails.
set -uo pipefail
. "$(dirname "$0")/harness.sh"

SCRIPT="${DEPLOY_DIR}/provision-connector-operator.sh"

if ! command -v jq >/dev/null 2>&1; then
  printf '\n== provision connector operator\n  SKIPPED — no jq on PATH. THIS RUN DID NOT CHECK THE PROVISIONING SCRIPT.\n' >&2
  exit 0
fi

install_fakes() { # user_exists(yes|no) signup_fails(yes|no)
  setup_scratch
  local log="${SCRATCH}/calls.log"; : > "${log}"
  printf '%s' "$1" > "${SCRATCH}/user_exists"; printf '%s' "$2" > "${SCRATCH}/signup_fails"
  cat > "${SCRATCH}/bin/docker" <<EOF
#!/usr/bin/env bash
S="${SCRATCH}"
args="\$*"
if [[ "\$args" == *generate-api-key* ]]; then echo "LOG TOKEN:fake-admin-key"; exit 0; fi
if [[ "\$args" == *cache:flat-cache-invalidate* ]]; then echo "cache \$args" >> "${log}"; exit 0; fi
sql=""; while [ \$# -gt 0 ]; do [ "\$1" = "-c" ] && sql="\$2"; shift; done
echo "SQL \$sql" >> "${log}"
case "\$sql" in
  *'select id from core.workspace'*) echo ws-1 ;;
  *'"inviteHash"'*) echo hash-1 ;;
  *'"isPasswordAuthBypassEnabled" from'*) echo f ;;
  *'"isPasswordAuthEnabled" from'*) echo f ;;
  *'::text'*) echo false/true ;;
  *'from core.role'*) echo role-1 ;;
  *'from core."user"'*) if [ "\$(cat \$S/user_exists)" = yes ] || [ -f \$S/signed_up ]; then echo user-1; fi ;;
  *'from core."apiKey"'*) echo key-1 ;;
  *pg_namespace*) echo workspace_x ;;
  *'"workspaceMember" where'*) echo member-1 ;;
  *'from core."userWorkspace"'*) echo uw-1 ;;
  *'count(*) from core."roleTarget"'*) echo 1 ;;
esac
exit 0
EOF
  cat > "${SCRATCH}/bin/curl" <<EOF
#!/usr/bin/env bash
S="${SCRATCH}"
body=""; while [ \$# -gt 0 ]; do [ "\$1" = "-d" ] && body="\$2"; shift; done
q=\$(jq -r .query <<<"\$body")
echo "GQL \$(tr -s ' \n' ' ' <<<"\$q" | cut -c1-80)" >> "${log}"
case "\$q" in
  *signUpInWorkspace*)
    if [ "\$(cat \$S/signup_fails)" = yes ]; then echo '{"errors":[{"message":"boom"}]}'; else touch \$S/signed_up; echo '{"data":{}}'; fi ;;
  *getLoginTokenFromCredentials*) echo '{"data":{"getLoginTokenFromCredentials":{"loginToken":{"token":"lt"}}}}' ;;
  *getAuthTokensFromLoginToken*) echo '{"data":{"getAuthTokensFromLoginToken":{"tokens":{"accessOrWorkspaceAgnosticToken":{"token":"at"}}}}}' ;;
  *currentUser*) echo '{"data":{"currentUser":{"email":"connector-operator@ai-connector-gateway.invalid"}}}' ;;
  *) echo '{"data":{}}' ;;
esac
EOF
  chmod +x "${SCRATCH}/bin/docker" "${SCRATCH}/bin/curl"
}

printf '\n== provision connector operator\n'

begin "refuses an unknown stack"
install_fakes no no
out=$(CONNECTOR_OPERATOR_PASSWORD=x bash "${SCRIPT}" prod 2>&1); rc=$?
assert_exit 2 "$rc" && assert_contains "$out" "usage" && pass
teardown_scratch

begin "refuses without a password in the environment"
install_fakes no no
out=$(env -u CONNECTOR_OPERATOR_PASSWORD bash "${SCRIPT}" rc 2>&1); rc=$?
assert_exit 1 "$rc" && assert_contains "$out" "CONNECTOR_OPERATOR_PASSWORD" && pass
teardown_scratch

begin "a dry run reads only"
install_fakes no no
out=$(CONNECTOR_OPERATOR_PASSWORD=x bash "${SCRIPT}" rc 2>&1); rc=$?
log=$(cat "${SCRATCH}/calls.log")
assert_exit 0 "$rc" && assert_contains "$out" "dry run" && assert_not_contains "$log" "SQL update" \
  && assert_not_contains "$log" "GQL" && pass
teardown_scratch

begin "a failed sign-up still closes password auth and revokes the admin key"
install_fakes no yes
out=$(CONNECTOR_OPERATOR_PASSWORD=x bash "${SCRIPT}" rc --apply 2>&1); rc=$?
log=$(cat "${SCRATCH}/calls.log")
assert_exit 1 "$rc" && assert_contains "$log" '"isPasswordAuthEnabled" = true' \
  && assert_contains "$log" '"isPasswordAuthEnabled" = false' && assert_contains "$log" '"revokedAt" = now()' \
  && assert_contains "$out" "restored -> false" && pass
teardown_scratch

begin "a full apply provisions, proves the login and closes password auth"
install_fakes no no
out=$(CONNECTOR_OPERATOR_PASSWORD=x bash "${SCRIPT}" rc --apply 2>&1); rc=$?
log=$(cat "${SCRATCH}/calls.log")
assert_exit 0 "$rc" && assert_contains "$out" "PROVEN" && assert_contains "$log" '"isPasswordAuthEnabled" = false' \
  && assert_contains "$log" '"canImpersonate" = true' && assert_contains "$log" '"revokedAt" = now()' \
  && assert_not_contains "$out" "x " && pass
teardown_scratch

begin "an existing user is never re-signed-up and password auth is never opened"
install_fakes yes no
out=$(CONNECTOR_OPERATOR_PASSWORD=x bash "${SCRIPT}" rc --apply 2>&1); rc=$?
log=$(cat "${SCRATCH}/calls.log")
assert_exit 0 "$rc" && assert_not_contains "$log" "signUpInWorkspace" \
  && assert_not_contains "$log" '"isPasswordAuthEnabled" = true' && pass
teardown_scratch

summary
