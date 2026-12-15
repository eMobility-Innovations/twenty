#!/usr/bin/env bash
# Gate for rc/main, the Remote Crew CRM trunk of the eMobility-Innovations twenty fork.
#
# rc/main tracks upstream twentyhq/twenty plus the fork's own commits (Keycloak company
# login, Remote Crew packaging under esc/rc). Upstream's whole monorepo suite is upstream's
# job; this gate runs the Jest specs that pin the FORK's code, through Nx, on the runner.
# The list is the fork's own spec files: add one here when the fork adds one.
set -euo pipefail

cd "$(dirname "$0")"

FORK_SERVER_SPECS='keycloak-login|workspace\.validate\.spec|get-auth-providers-by-workspace\.util\.spec|client-config\.controller\.spec'

echo "gate: install the workspace (yarn $(node -p 'require("./package.json").packageManager'))"
corepack enable >/dev/null 2>&1 || true
yarn install --immutable --mode=skip-build

echo "gate: the fork's twenty-server specs (nx test twenty-server)"
npx nx test twenty-server --skip-nx-cache --testPathPattern="$FORK_SERVER_SPECS"
