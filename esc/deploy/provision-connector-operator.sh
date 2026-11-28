#!/usr/bin/env bash
#
# Provision the ai-connector-gateway's `connector-operator` user on one Twenty stack on CT175.
#
#   CONNECTOR_OPERATOR_PASSWORD=… ./provision-connector-operator.sh <esc|rc|esc-supplier>            # dry run
#   CONNECTOR_OPERATOR_PASSWORD=… ./provision-connector-operator.sh <esc|rc|esc-supplier> --apply    # writes
#
# WHY (operator decisions 2026-11-28, ai-connector-gateway `crm` connector, identity pattern C):
# the gateway reads each CRM AS THE CALLING PERSON through Twenty's own impersonation:
# password login as this user -> `impersonate(userId, workspaceId)` -> `getAuthTokensFromLoginToken`.
# An API key cannot impersonate (the resolver refuses non-user sessions), so the gateway needs a
# real Twenty user; every workspace ships with password login off, so the SSO bypass is the only
# door a non-human user has. The user holds NO object permissions of its own: everything it reads
# runs under the impersonated person's role.
#
# WHAT IT ENSURES, IDEMPOTENTLY (nothing is ever deleted or downgraded):
#   1. workspace.isPasswordAuthBypassEnabled = true           (SQL: updateWorkspace refuses API keys)
#   2. role "Connector operator": every can* = false, permission flags IMPERSONATE + SSO_BYPASS only
#                                                              (createOneRole, upsertPermissionFlags)
#   3. user connector-operator@ai-connector-gateway.invalid    (signUpInWorkspace with the workspace's
#      invite hash, password auth opened for that one call and closed again — Twenty's own sign-up path; the .invalid TLD is RFC 2606 reserved, so no mail can
#      ever be delivered for it, and the name marks it as non-human: Twenty has no bot flag)
#   4. that member holds the role                              (SQL roleTarget: the mutation refuses API keys)
#   5. core.user canImpersonate + canAccessFullAdminPanel = true, isEmailVerified = true. These are
#      SERVER-level flags with no API (Twenty documents them as a SQL update). On rc / esc-supplier
#      Twenty refuses to impersonate a target holding these flags unless the impersonator holds them
#      too (TARGET_HAS_ADMIN_PRIVILEGES) — the operator decided the bot carries them (decision 2).
#      The gateway never exposes an admin-panel operation; it only impersonates the mapped caller.
#   6. proves it: password login -> currentUser is this user.
# The admin credential for steps 1, 2 and 4 is a ONE-DAY Admin API key minted with Twenty's own
# `workspace:generate-api-key` command and REVOKED on exit, success or not.
#
# The password is never printed. Its only copies are the caller's env and the CT184
# /opt/ai-connector-gateway/.env (CRM_<STACK>_OPERATOR_PASSWORD). A re-run with a different password
# does NOT rotate it (sign-up is skipped for an existing user); step 6 then fails loudly.
set -euo pipefail

STACK="${1:-}"; APPLY=false; [[ "${2:-}" == "--apply" ]] && APPLY=true
case "$STACK" in
  esc)          PORT=3000 ;;
  rc)           PORT=3001 ;;
  esc-supplier) PORT=3002 ;;
  *) echo "usage: $0 <esc|rc|esc-supplier> [--apply]" >&2; exit 2 ;;
esac
: "${CONNECTOR_OPERATOR_PASSWORD:?set CONNECTOR_OPERATOR_PASSWORD (never passed as an argument)}"
EMAIL='connector-operator@ai-connector-gateway.invalid'
ROLE_LABEL='Connector operator'
SERVER="twenty-$STACK-server-1"; DB="twenty-$STACK-db-1"
API="http://192.168.103.175:$PORT/metadata"   # esc-supplier binds only the LAN address
ORIGIN="https://$STACK.crm.fiszu.com"
KEY=''; KEY_ID=''

say() { echo "[$STACK] $*"; }
sql() { docker exec "$DB" psql -U postgres -d default -At -v ON_ERROR_STOP=1 -c "$1"; }
gql() {  # gql <bearer> <query> [jq-args to build variables]
  local bearer="$1" query="$2"; shift 2
  local body; body=$(jq -nc --arg q "$query" "$@" '{query: $q, variables: ($ARGS.named | del(.q))}')
  local auth=(); [[ -n "$bearer" ]] && auth=(-H "Authorization: Bearer $bearer")
  local out; out=$(curl -sS -m 30 "${auth[@]}" -H 'Content-Type: application/json' "$API" -d "$body")
  if [[ "$(jq -r '.errors | length // 0' <<<"$out")" != 0 ]]; then
    echo "[$STACK] GraphQL refused: $(jq -c '[.errors[].message]' <<<"$out")" >&2; return 1
  fi
  echo "$out"
}
revoke_key() {
  [[ -n "$KEY_ID" ]] || return 0
  # revokeApiKey refuses an API-key caller ("not available to this caller", rc v2.57.1), so SQL.
  sql "update core.\"apiKey\" set \"revokedAt\" = now() where id = '$KEY_ID'" >/dev/null && say "temporary admin API key $KEY_ID revoked"
}
PASSWORD_FLIPPED=false
restore_password_auth() {
  $PASSWORD_FLIPPED || return 0
  sql "update core.workspace set \"isPasswordAuthEnabled\" = false where id = '$WS'" >/dev/null
  PASSWORD_FLIPPED=false; say "isPasswordAuthEnabled restored -> false"
}
cleanup() { restore_password_auth; revoke_key; }
trap cleanup EXIT

WS=$(sql 'select id from core.workspace')
[[ -n "$WS" && "$WS" != *$'\n'* ]] || { say "expected exactly one workspace, got: $WS" >&2; exit 1; }
INVITE=$(sql "select \"inviteHash\" from core.workspace where id = '$WS'")
BYPASS=$(sql "select \"isPasswordAuthBypassEnabled\" from core.workspace where id = '$WS'")
ROLE_ID=$(sql "select id from core.role where \"workspaceId\" = '$WS' and label = '$ROLE_LABEL'")
USER_ID=$(sql "select id from core.\"user\" where email = '$EMAIL' and \"deletedAt\" is null")
say "workspace $WS bypass=$BYPASS role=${ROLE_ID:-absent} user=${USER_ID:-absent}"
$APPLY || { say "dry run: nothing written (pass --apply)"; exit 0; }

out=$(docker exec -e NODE_ENV=development "$SERVER" yarn command:prod workspace:generate-api-key \
      -w "$WS" -n connector-operator-provision --expires-in 1 2>&1)
KEY=$(grep -o 'TOKEN:[^[:space:]]*' <<<"$out" | head -1 | sed 's/^TOKEN://')
[[ -n "$KEY" ]] || { say "could not mint the temporary admin API key: $(tail -3 <<<"$out")" >&2; exit 1; }
KEY_ID=$(sql "select id from core.\"apiKey\" where \"workspaceId\" = '$WS' and name = 'connector-operator-provision' and \"revokedAt\" is null order by \"createdAt\" desc limit 1")

if [[ "$BYPASS" != t ]]; then
  # updateWorkspace refuses an API key ("requires a token bound to a user workspace", measured on rc
  # v2.57.1 2026-11-29) and no admin user session exists, so this one column is set in SQL.
  sql "update core.workspace set \"isPasswordAuthBypassEnabled\" = true where id = '$WS'" >/dev/null
  say "isPasswordAuthBypassEnabled -> true"
fi

if [[ -z "$ROLE_ID" ]]; then
  ROLE_ID=$(gql "$KEY" 'mutation($label: String!) { createOneRole(createRoleInput: {label: $label,
      description: "ai-connector-gateway impersonation only (non-human). No object access of its own.",
      canUpdateAllSettings: false, canAccessAllTools: false, canReadAllObjectRecords: false,
      canUpdateAllObjectRecords: false, canSoftDeleteAllObjectRecords: false, canDestroyAllObjectRecords: false,
      canBeAssignedToUsers: true, canBeAssignedToAgents: false, canBeAssignedToApiKeys: false}) { id } }' \
      --arg label "$ROLE_LABEL" | jq -r '.data.createOneRole.id')
  say "role created $ROLE_ID"
fi
# permissionFlagKeys is [String] on v2.57+/v2.60 (rc, esc-supplier) and the PermissionFlagType enum on the
# v2.0 fork (esc); the string form is tried first, the enum form only after a type refusal.
gql "$KEY" 'mutation($roleId: UUID!) { upsertPermissionFlags(upsertPermissionFlagsInput:
    {roleId: $roleId, permissionFlagKeys: ["IMPERSONATE", "SSO_BYPASS"]}) { id } }' --arg roleId "$ROLE_ID" >/dev/null 2>&1 \
  || gql "$KEY" 'mutation($roleId: UUID!) { upsertPermissionFlags(upsertPermissionFlagsInput:
    {roleId: $roleId, permissionFlagKeys: [IMPERSONATE, SSO_BYPASS]}) { id } }' --arg roleId "$ROLE_ID" >/dev/null
say "role flags = IMPERSONATE, SSO_BYPASS"

if [[ -z "$USER_ID" ]]; then
  # Sign-up refuses while the workspace's password auth is off ("password auth is not enabled for this
  # workspace", rc v2.57.1 2026-11-29) and the bypass does not cover sign-up. It is opened for this one
  # call only and closed again right after (and by the EXIT trap if anything fails in between).
  [[ "$(sql "select \"isPasswordAuthEnabled\" from core.workspace where id = '$WS'")" == f ]] || {
    say "isPasswordAuthEnabled is already true; refusing to touch a policy this script did not set" >&2; exit 1; }
  sql "update core.workspace set \"isPasswordAuthEnabled\" = true where id = '$WS'" >/dev/null; PASSWORD_FLIPPED=true
  gql "$KEY" 'mutation($email: String!, $password: String!, $ws: UUID!, $hash: String!) {
      signUpInWorkspace(email: $email, password: $password, workspaceId: $ws, workspaceInviteHash: $hash) {
      workspace { id } } }' --arg email "$EMAIL" --arg password "$CONNECTOR_OPERATOR_PASSWORD" \
      --arg ws "$WS" --arg hash "$INVITE" >/dev/null
  restore_password_auth
  USER_ID=$(sql "select id from core.\"user\" where email = '$EMAIL' and \"deletedAt\" is null")
  say "user signed up $USER_ID"
fi
SCHEMA=$(sql "select nspname from pg_namespace where nspname like 'workspace\\_%'")   # one workspace per stack (checked above)
MEMBER_ID=$(sql "select id from $SCHEMA.\"workspaceMember\" where \"userId\" = '$USER_ID' and \"deletedAt\" is null")
[[ -n "$MEMBER_ID" ]] || { say "no workspace member for $USER_ID" >&2; exit 1; }
# updateWorkspaceMemberRole refuses an API-key caller ("not available to this caller", rc v2.57.1
# 2026-11-29), so the member's one user role target is repointed in SQL and the flat cache rebuilt.
UW_ID=$(sql "select id from core.\"userWorkspace\" where \"userId\" = '$USER_ID' and \"workspaceId\" = '$WS' and \"deletedAt\" is null")
TARGETS=$(sql "select count(*) from core.\"roleTarget\" where \"userWorkspaceId\" = '$UW_ID'")
if [[ "$TARGETS" == 1 ]]; then
  sql "update core.\"roleTarget\" set \"roleId\" = '$ROLE_ID' where \"userWorkspaceId\" = '$UW_ID'" >/dev/null
else
  # sign-up always writes exactly one (the default role); any other count is not a state we made
  say "user workspace $UW_ID has $TARGETS role targets, expected 1; refusing to guess" >&2; exit 1
fi
docker exec "$SERVER" yarn command:prod cache:flat-cache-invalidate --all-metadata -w "$WS" >/dev/null 2>&1 \
  || say "flat-cache-invalidate failed; the login proof below decides"
sql "update $SCHEMA.\"workspaceMember\" set \"nameFirstName\" = 'Connector', \"nameLastName\" = 'operator (bot)'
     where id = '$MEMBER_ID'" >/dev/null
say "member $MEMBER_ID holds role $ROLE_ID"

sql "update core.\"user\" set \"canImpersonate\" = true, \"canAccessFullAdminPanel\" = true, \"isEmailVerified\" = true,
     \"firstName\" = 'Connector', \"lastName\" = 'operator (bot)' where id = '$USER_ID'" >/dev/null
say "server flags canImpersonate + canAccessFullAdminPanel set"

LOGIN=$(gql '' 'mutation($e: String!, $p: String!, $o: String!) { getLoginTokenFromCredentials(email: $e, password: $p, origin: $o)
        { loginToken { token } } }' --arg e "$EMAIL" --arg p "$CONNECTOR_OPERATOR_PASSWORD" --arg o "$ORIGIN" \
        | jq -r '.data.getLoginTokenFromCredentials.loginToken.token')
ACCESS=$(gql '' 'mutation($t: String!, $o: String!) { getAuthTokensFromLoginToken(loginToken: $t, origin: $o)
        { tokens { accessOrWorkspaceAgnosticToken { token } } } }' --arg t "$LOGIN" --arg o "$ORIGIN" \
        | jq -r '.data.getAuthTokensFromLoginToken.tokens.accessOrWorkspaceAgnosticToken.token')
ME=$(gql "$ACCESS" '{ currentUser { email } }' | jq -r '.data.currentUser.email')
[[ "$ME" == "$EMAIL" ]] || { say "login proof failed: currentUser=$ME" >&2; exit 1; }
POLICY=$(sql "select \"isPasswordAuthEnabled\"::text || '/' || \"isPasswordAuthBypassEnabled\"::text from core.workspace where id = '$WS'")
[[ "$POLICY" == false/true ]] || { say "workspace password policy is $POLICY, expected false/true" >&2; exit 1; }
say "PROVEN: password login as $EMAIL works; workspace password auth off, bypass on"
