#!/usr/bin/env bash
# Every line that would take packages/twenty-apps into an image is refused, every line the
# real Dockerfiles use is not. The rule and its reason stand in the script under test.

source "$(dirname "$0")/harness.sh"

setup_scratch
trap teardown_scratch EXIT
CHECK="${DEPLOY_DIR}/lib/assert-sample-apps-not-in-image.py"
mkdir -p "${SCRATCH}/repo/sub"

check() { # expected_rc name dockerfile_body
  local out rc=0
  begin "$2"
  printf 'FROM scratch\n%b\n' "$3" > "${SCRATCH}/repo/sub/Dockerfile.x"
  out="$(python3 "${CHECK}" "${SCRATCH}/repo" 2>&1)" || rc=$?
  assert_exit "$1" "$rc" || { printf '%s\n' "$out"; return; }
  if [ "$1" = 1 ]; then assert_contains "$out" 'Dockerfile.x:' || return; fi
  pass
}

check 1 'refuses the folder itself'            'COPY packages/twenty-apps /app/apps'
check 1 'refuses one app inside it'            'COPY ./packages/twenty-apps/examples/postcard /app'
check 1 'refuses the parent folder'            'COPY ./packages /app/packages'
check 1 'refuses the parent with a slash'      'COPY packages/ /app/packages/'
check 1 'refuses the repository root'          'COPY . /app'
check 1 'refuses the root behind flags'        'COPY --chown=1000 --link ./ /app'
check 1 'refuses a wildcard that matches'      'COPY packages/*/package.json /app/'
check 1 'refuses a way round by ..'            'COPY esc/../packages/twenty-apps /app'
check 1 'refuses the second of two sources'    'COPY package.json packages/twenty-apps /app/'
check 1 'refuses ADD, in small letters'        'add packages/twenty-apps /app'
check 1 'refuses the JSON form'                'COPY ["packages/twenty-apps", "/app"]'
check 1 'refuses a continued line'             'COPY package.json \\\n  packages/twenty-apps \\\n  /app/'
check 1 'refuses a source in a variable'       'ARG P\nCOPY packages/$P /app'
check 1 'refuses a bind mount of the root'     'RUN --mount=type=bind,target=/src cp -r /src /app'
check 1 'refuses a bind mount of the folder'   'RUN --mount=type=bind,source=packages/twenty-apps,target=/s true'

check 0 'takes a named package'                'COPY ./packages/twenty-server /app/packages/twenty-server'
check 0 'takes root files by name'             'COPY ./package.json ./yarn.lock /app/'
check 0 'takes a copy from another stage'      'COPY --from=build /packages /app/packages'
check 0 'takes a package with a like name'     'COPY packages/twenty-apps-core /app'
check 0 'takes a cache mount'                  'RUN --mount=type=cache,target=/c yarn build'
check 0 'takes a comment'                      '# COPY packages/twenty-apps /app'
check 0 'takes the folder as a target only'    'COPY build /app/packages/twenty-apps'

begin 'a tree without any Dockerfile is not called good'
mkdir "${SCRATCH}/empty"; rc=0
python3 "${CHECK}" "${SCRATCH}/empty" >/dev/null 2>&1 || rc=$?
assert_exit 2 "$rc" && pass

begin 'the Dockerfiles of this repository keep the rule'
rc=0; out="$(python3 "${CHECK}" "${REPO_DIR}" 2>&1)" || rc=$?
assert_exit 0 "$rc" && pass || printf '%s\n' "$out"

summary
