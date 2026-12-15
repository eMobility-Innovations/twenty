#!/usr/bin/env bash
# Gate for rc/main, the Remote Crew CRM trunk of the eMobility-Innovations twenty fork.
#
# Upstream's whole monorepo suite is upstream's job (measured 2026-12-16 on the runner: the
# full twenty-server suite has 8 environment-bound red suites); this gate runs the specs
# that pin the FORK's own code. Add a spec here when the fork adds one.
set -euo pipefail

cd "$(dirname "$0")"

echo "gate: GitHub Actions workflows must remain absent"
./check-no-workflows.sh

FORK_SERVER_SPECS=(
  src/engine/core-modules/auth/keycloak-login/keycloak-login-access.spec.ts
  src/engine/core-modules/auth/keycloak-login/keycloak-login.controller.spec.ts
  src/engine/core-modules/auth/keycloak-login/keycloak-login.service.spec.ts
  src/engine/core-modules/client-config/client-config.controller.spec.ts
  src/engine/core-modules/workspace/__tests__/workspace.validate.spec.ts
  src/engine/core-modules/workspace/utils/__tests__/get-auth-providers-by-workspace.util.spec.ts
)

# Nx otherwise calls cloud.nx.app, which the gate runner's egress policy refuses.
export NX_NO_CLOUD=true

echo "gate: install the workspace from the lockfile"
corepack enable >/dev/null 2>&1 || true
yarn install --immutable --mode=skip-build

# `nx test` ignores --testPathPattern here and runs the whole package, so Nx builds what
# the specs import and Jest runs the named files with the package's own config.
echo "gate: build the workspace packages the specs import (nx)"
npx nx run-many -t build -p twenty-shared twenty-emails twenty-client-sdk --skip-nx-cache

echo "gate: the fork's twenty-server specs"
for spec in "${FORK_SERVER_SPECS[@]}"; do
  test -f "packages/twenty-server/$spec" || { echo "verify.sh: missing fork spec $spec" >&2; exit 1; }
done
cd packages/twenty-server
npx jest --config jest.config.mjs --ci --runTestsByPath "${FORK_SERVER_SPECS[@]}"
