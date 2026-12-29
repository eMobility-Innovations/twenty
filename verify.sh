#!/usr/bin/env bash
# Local gate for the eMobility-Innovations fork of twentyhq/twenty.

set -euo pipefail

cd "$(dirname "$0")"

echo "gate: GitHub Actions workflows must remain absent"
./check-no-workflows.sh

echo "gate: the ESC overlay must still line up with upstream"

# ---------------------------------------------------------------------------
# `esc/overlay/<upstream-relative-path>` holds PATCHED COPIES of upstream files at
# their exact upstream paths; `esc/esc-apply.sh` copies them over the working tree
# before an image is built. That design has one failure mode, and it is silent:
# when an upstream sync MOVES, RENAMES or DELETES a patched file, the overlay copy
# still exists and still applies — to a path nothing reads any more. `esc-apply.sh`
# does not refuse in that case, it CREATES the file (it cannot tell a rename from a
# new file), so the build succeeds and the patch is simply not in the product.
#
# For the SSO patch that means the Enterprise gate comes back and Keycloak login
# stops working, discovered by a person who cannot sign in. This check is what
# turns that into a refused push.
#
# It is a pure path-existence test, so it runs anywhere a checkout does — no
# dependencies, no remotes, no database. There is nothing for it to skip on.
if [ -d esc/overlay ]; then
  bash -n esc/esc-apply.sh

  overlay_orphans=""
  while IFS= read -r overlay_file; do
    target="${overlay_file#esc/overlay/}"
    if [ ! -f "$target" ]; then
      overlay_orphans="${overlay_orphans}${target}
"
    fi
  done < <(find esc/overlay -type f)

  if [ -n "$overlay_orphans" ]; then
    {
      echo "esc-overlay: these overlay files no longer have an upstream file to patch:"
      printf '%s' "$overlay_orphans" | sed 's/^/    /'
      echo
      echo "  Upstream moved, renamed or deleted them. esc-apply.sh will NOT refuse —"
      echo "  it will create the path and the patch will silently not be in the build."
      echo "  Re-point the overlay at the new path, and record it in"
      echo "  scripts/PATCH_MANIFEST.md, before this is allowed to build."
    } >&2
    exit 1
  fi

  echo "esc-overlay: every overlay file still has its upstream target — good."
fi

echo "gate: the deploy scripts must carry their own tests"

# ---------------------------------------------------------------------------
# These are the scripts that stand between a bad image and production: the boot smoke
# test, the behavioural enterprise check and its probe, the frontend collapse check,
# the overlay verifier and the tree guard. Two of them replaced greps that were wrong
# in opposite directions — one could not fail, one failed on correct input — so their
# own correctness is not a detail.
#
# It runs HERE, unconditionally, with no `node_modules` and no datastores, which is the
# point: the wizard's jest suite below skips itself on the shared gate runner, so
# without this the runner's verdict covered no code at all.
./esc/deploy/tests/run-tests.sh

echo "gate: the ESC onboarding wizard must carry its own checks"

# ---------------------------------------------------------------------------
# THE FORK-SCOPE CHECK BELOW SAYS, IN ITS OWN WORDS: "Add targeted gates for these
# paths before they are allowed into the fork." This is that gate, for the first
# application-code delta this fork has carried — the self-onboarding wizard
# (Redmine #19873, docs/esc-onboarding-wizard.md).
#
# It runs the wizard's own suite, which includes the three tests that hold the
# operator's condition for this work: the feature flag must stay absent from
# DEFAULT_FEATURE_FLAGS, from PUBLIC_FEATURE_FLAGS and from the dev seeder, so it
# reads false for every workspace until somebody turns it on deliberately. All
# three were mutation-tested both ways on 2026-09-21 — each one fails when its
# guard is removed.
#
# It also typechecks the server, because adding a FeatureFlagKey member breaks an
# upstream spec whose featureFlagsMap literal is typed Record<FeatureFlagKey,
# boolean>. Nothing but a typecheck catches that.
#
# SKIPS LOUDLY, BY NAME, WHEN IT CANNOT RUN — the same discriminator the fork-scope
# check uses below. The gate payload carries no node_modules, so the suite is not
# installed there and no amount of trying makes it answerable. A skip nobody can
# see is how a gate becomes a green-looking absence of one.
if [ -d node_modules ]; then
  npx nx typecheck twenty-server
  (cd packages/twenty-server && npx jest esc-onboarding --config=jest.config.mjs)
  echo "esc-onboarding: typecheck and the wizard suite passed."
else
  echo "esc-onboarding: SKIPPED — node_modules is absent in this checkout, so the" >&2
  echo "esc-onboarding:   suite cannot be run by anyone from here. THIS RUN DID NOT" >&2
  echo "esc-onboarding:   CHECK THE WIZARD. Run ./verify.sh on a clone with" >&2
  echo "esc-onboarding:   dependencies installed (yarn install) to prove it." >&2
fi

echo "gate: the ESC tour must carry its own checks"

# ---------------------------------------------------------------------------
# The tour (Redmine #19873, scripts/PATCH_MANIFEST.md Category 3) is the fork's second
# application-code delta, and unlike the wizard its code does NOT live at a normal package
# path: it is added by `esc/new/` and one upstream file is overlaid. That is deliberate —
# `esc/**` is what the fork-scope check below allows — but it means the suite cannot simply
# be run where the files sit in a clean checkout. The overlay has to be applied first, which
# WRITES INTO packages/. So this gate:
#
#   - refuses to touch a dirty tree, because restoring it afterwards would throw somebody's
#     uncommitted work away;
#   - applies, runs, and restores under a trap, so a failing test still puts the tree back;
#   - fails if the tree is not clean afterwards, rather than leaving the mess for the next
#     command to trip over.
#
# The suite holds the properties that make the tour survivable across an upstream sync: a
# step whose anchor is missing is skipped and named (mutation-tested — remove the guard in
# selectShowableEscTourSteps and the test fails), and no step may anchor on a generated
# class name.
#
# SKIPS LOUDLY, BY NAME, WHEN IT CANNOT RUN — same discriminator as the gates either side.
#
# WITH NO node_modules IT RUNS IN THE BUILD IMAGE RATHER THAN SKIPPING. The tour suite had
# never been executed anywhere: no checkout carries twenty-front's dependencies and the
# shared gate runner does not install them, so this gate skipped on every host it had ever
# run on — a gate that cannot run is not a gate. `build-front-layer.sh --front-only` already
# produces an image that HAS those dependencies, so when one is present the suite runs
# inside it, against the CURRENT working tree: the tour sources and the one overlaid
# upstream file are bind-mounted over the image's baked-in copies, so what is checked is
# what you are about to push, not what was compiled into the image weeks ago.
ESC_TOUR_DOCKER="${ESC_TOUR_DOCKER:-docker}"
ESC_TOUR_RUNNER_IMAGE="${ESC_TOUR_RUNNER_IMAGE:-}"

# Any image built by `build-front-layer.sh --front-only` will do — it is upstream's own
# twenty-front-build stage, so it carries node_modules and the whole workspace. The tag is
# whatever that build was told to call itself, so look for the ones we actually produce
# rather than insisting on a single name.
esc_tour_pick_runner_image() {
  command -v "${ESC_TOUR_DOCKER%% *}" >/dev/null 2>&1 || return 1
  if [ -n "${ESC_TOUR_RUNNER_IMAGE}" ]; then
    ${ESC_TOUR_DOCKER} image inspect "${ESC_TOUR_RUNNER_IMAGE}" >/dev/null 2>&1 || return 1
    return 0
  fi
  for candidate in esc-front-build:tour3 esc-front-build:tour2 esc-front-build:tour1 \
                   esc-front-build:latest; do
    if ${ESC_TOUR_DOCKER} image inspect "${candidate}" >/dev/null 2>&1; then
      ESC_TOUR_RUNNER_IMAGE="${candidate}"
      return 0
    fi
  done
  return 1
}

if [ ! -d node_modules ] && esc_tour_pick_runner_image; then
  echo "esc-tour: no node_modules here — running the suite inside ${ESC_TOUR_RUNNER_IMAGE}"
  # jest.preset.js is NOT in that image: upstream's build stage copies the workspace it needs
  # to COMPILE, and the preset is only needed to TEST. Without this mount jest stops with
  # "Preset ../../jest.preset.js not found relative to rootDir", which reads like a broken
  # config rather than a missing file. Measured 2026-09-23.
  ${ESC_TOUR_DOCKER} run --rm \
    -v "$(pwd)/jest.preset.js:/app/jest.preset.js:ro" \
    -v "$(pwd)/esc/new/packages/twenty-front/src/modules/esc-tour:/app/packages/twenty-front/src/modules/esc-tour:ro" \
    -v "$(pwd)/esc/new/packages/twenty-front/src/modules/esc-record-picker:/app/packages/twenty-front/src/modules/esc-record-picker:ro" \
    -v "$(pwd)/esc/overlay/packages/twenty-front/src/modules/object-record/select/hooks/useRecordsForSelect.ts:/app/packages/twenty-front/src/modules/object-record/select/hooks/useRecordsForSelect.ts:ro" \
    -v "$(pwd)/esc/overlay/packages/twenty-front/src/modules/navigation/components/NavigationDrawerOtherSection.tsx:/app/packages/twenty-front/src/modules/navigation/components/NavigationDrawerOtherSection.tsx:ro" \
    -w /app/packages/twenty-front \
    "${ESC_TOUR_RUNNER_IMAGE}" \
    npx jest esc-tour esc-record-picker --config=jest.config.mjs
  echo "esc-tour: the tour suite passed inside ${ESC_TOUR_RUNNER_IMAGE}."
elif [ ! -d node_modules ]; then
  echo "esc-tour: SKIPPED — node_modules is absent in this checkout AND no esc-front-build" >&2
  echo "esc-tour:   image is present, so the suite cannot be run by anyone from here." >&2
  echo "esc-tour:   THIS RUN DID NOT CHECK THE TOUR." >&2
  echo "esc-tour:   Either run ./verify.sh on a clone with dependencies installed, or build" >&2
  echo "esc-tour:   the runner image once on a host with room:" >&2
  echo "esc-tour:     REACT_APP_SERVER_BASE_URL= ESC_FRONT_BUILD_IMAGE=esc-front-build:tour3 \\" >&2
  echo "esc-tour:       ./esc/deploy/build-front-layer.sh --front-only" >&2
elif [ -n "$(git status --porcelain -- packages/ 2>/dev/null)" ]; then
  echo "esc-tour: SKIPPED — packages/ has uncommitted changes, and this gate has to" >&2
  echo "esc-tour:   apply the overlay into packages/ and then restore it. Restoring over" >&2
  echo "esc-tour:   your work would delete it. THIS RUN DID NOT CHECK THE TOUR." >&2
  echo "esc-tour:   Commit or stash packages/ and run ./verify.sh again." >&2
else
  esc_tour_restore() {
    git checkout -- packages/ 2>/dev/null || true
    git clean -fdq packages/twenty-front/src/modules/esc-tour packages/twenty-front/src/modules/esc-record-picker 2>/dev/null || true
    rm -rf .esc-originals
  }
  trap esc_tour_restore EXIT

  ./esc/esc-apply.sh --no-verify >/dev/null
  (cd packages/twenty-front && npx jest esc-tour esc-record-picker --config=jest.config.mjs)

  esc_tour_restore
  trap - EXIT

  if [ -n "$(git status --porcelain -- packages/ 2>/dev/null)" ]; then
    echo "esc-tour: the tree was NOT restored after applying the overlay:" >&2
    git status --porcelain -- packages/ | sed 's/^/    /' >&2
    echo "  Restore it by hand before pushing — the overlay belongs in esc/, not packages/." >&2
    exit 1
  fi

  echo "esc-tour: the tour suite passed and the tree was restored."
fi

echo "gate: the supplier hub app must stay pinned, identified and buildable"
bash esc/esc-supplier/tests/check-apps.test.sh
bash esc/esc-supplier/check-apps.sh

echo "gate: the zapier app and the client generator, both ours to change"
if [ -d node_modules ]; then
  npx nx typecheck twenty-zapier
  (cd packages/twenty-zapier && NODE_ENV=test npx jest src/utils)
  (cd packages/twenty-client-sdk && npx vitest run)
else
  echo "zapier-and-generator: SKIPPED — node_modules is absent in this checkout. THIS RUN DID" >&2
  echo "zapier-and-generator:   NOT CHECK THEM. Run ./verify.sh on a clone after yarn install." >&2
fi

echo "gate: security dependency floors must hold"
python3 - <<'PYTHON'
import json
import re
from pathlib import Path

floors = {
    "nodemailer": (10, 2, 1),
    "tar": (7, 5, 23),
    "handlebars": (4, 7, 10),
    "protobufjs": (7, 6, 6),
    "proxy-addr": (2, 0, 8),
}
stable_version = r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)"


def fail(message):
    raise SystemExit(f"dependency-floors: {message}")


resolutions = json.loads(Path("package.json").read_text())["resolutions"]
nodemailer = re.fullmatch(rf">={stable_version} <11\.0\.0", resolutions.get("nodemailer", ""))
if not nodemailer or not floors["nodemailer"] <= tuple(map(int, nodemailer.groups())) < (11, 0, 0):
    fail("package.json resolutions.nodemailer must keep >=10.2.1 <11.0.0 or a higher 10.x floor")
for parent in ("@mapbox/node-pre-gyp", "cacache", "node-gyp"):
    key = f"{parent}/tar"
    if resolutions.get(key) != "^8.0.2":
        fail(f"package.json resolutions.{key} must be ^8.0.2")

# Each Yarn lock has quoted, top-level npm descriptor lists and indented fields.
# Exempt only the existing legacy selectors, independently of their resolved versions.
legacy = {
    "handlebars": {"4.7.8"},
    "tar": {"^6.0.5", "^6.1.0", "^6.1.11", "^6.1.15", "^6.2.1"},
}
# A package in may_be_absent has the same floor, but the lockfile may do without it.
def check_lock(path, floors, legacy, may_be_absent=frozenset()):
    blocks = re.split(r"(?m)^(?=\S)", path.read_text())
    seen = set()
    for block in blocks:
        header, _, fields = block.partition("\n")
        for descriptor in header.removesuffix(":").strip('"').split(", "):
            name, _, selector = descriptor.partition("@npm:")
            if name not in floors or not selector or selector in legacy.get(name, ()):
                continue
            version = re.search(r"(?m)^  version: ([^\n]+)$", fields)
            match = re.fullmatch(stable_version, version[1]) if version else None
            if not match or tuple(map(int, match.groups())) < floors[name]:
                floor = ".".join(map(str, floors[name]))
                fail(f"{path} {descriptor} must resolve to a stable version >= {floor}")
            if not re.search(rf'(?m)^  resolution: "{re.escape(name)}@npm:{re.escape(version[1])}"$', fields):
                fail(f"{path} {descriptor} has a resolution inconsistent with version {version[1]}")
            seen.add(name)

    if missing := floors.keys() - seen - may_be_absent:
        fail(f"{path} is missing protected entries for {', '.join(sorted(missing))}")

server = Path("packages/twenty-server")
seed = server / "src/engine/core-modules/application/application-package/constants/seed-dependencies"
check_lock(Path("yarn.lock"), floors, legacy)
for manifest in (server / "package.json", seed / "package.json"):
    dependencies = json.loads(manifest.read_text())["dependencies"]
    nodemailer = re.fullmatch(rf">={stable_version} <11\.0\.0", dependencies.get("nodemailer", ""))
    if not nodemailer or not floors["nodemailer"] <= tuple(map(int, nodemailer.groups())) < (11, 0, 0):
        fail(f"{manifest} dependencies.nodemailer must keep >=10.2.1 <11.0.0 or a higher 10.x floor")
check_lock(seed / "yarn.lock", {**{name: floors[name] for name in ("nodemailer", "tar")}, "cross-spawn": (7, 1, 1), "sharp": (0, 35, 5)}, {})
common_layer = server / "src/engine/core-modules/logic-function/logic-function-drivers/constants/common-layer-dependencies"
check_lock(common_layer / "yarn.lock", {"cross-spawn": (7, 1, 1)}, {})
# Upstream's sample apps: never deployed here, but their lockfiles are scanned. Only the lockfiles
# are ours to raise (operator, 2026-12-26: "Update them in our copy"); after an upstream sync that
# brings an old one back, this refuses until it is raised again.
apps = Path("packages/twenty-apps")
# twenty-sdk 2.10.1 no longer brings vite and cross-spawn, so they may be absent; an old one that
# comes back is refused.
sdk_floors = {"axios": (1, 21, 0), "form-data": (4, 0, 6), "cross-spawn": (7, 1, 1), "vite": (7, 3, 8),
              "tar": (8, 0, 2), "undici": (6, 29, 1), "tinypool": (2, 1, 2)}
check_lock(apps / "internal/call-recording/yarn.lock", {**sdk_floors, "zod": (4, 6, 6)}, {},
           {"cross-spawn", "vite", "tar", "undici", "tinypool"})
for app in ("community/apollo-enrich", "community/last-email-interaction", "examples/hello-world",
            "examples/postcard", "internal/self-hosting", "internal/twenty-for-twenty"):
    check_lock(apps / app / "yarn.lock", sdk_floors, {}, {"cross-spawn", "tinypool"})
# rollup-engine has no cross-spawn any more: node-gyp 13.2 dropped it together with tar 7.
check_lock(apps / "community/rollup-engine/yarn.lock", {"tar": (8, 0, 2), "cross-spawn": (7, 1, 1)}, {}, {"cross-spawn"})
for app in ("community/ai-meeting-transcript", "community/meeting-transcript", "community/webmetic"):
    check_lock(apps / app / "yarn.lock", {"axios": (1, 21, 0), "form-data": (4, 0, 6)}, {})
check_lock(apps / "community/fireflies/yarn.lock", {"cross-spawn": (7, 1, 1), "handlebars": (4, 7, 10), "axios": (1, 21, 0), "form-data": (4, 0, 6)}, {})
for app in ("community/mailchimp-synchronizer", "community/stripe-synchronizer"):
    check_lock(apps / app / "yarn.lock", {"axios": (1, 21, 0), "form-data": (4, 0, 6)}, {})
# Upstream's websites and desktop demo: not deployed here, but their manifests are scanned.
for package, wanted in {
    "twenty-companion": {"zod": (4, 6, 6), "electron": (42, 11, 16)},
    "twenty-website": {"next": (15, 5, 29), "drizzle-orm": (0, 45, 2)},
    "twenty-website-new": {"next": (16, 4, 5), "sharp": (0, 35, 5)},
}.items():
    manifest = Path("packages") / package / "package.json"
    content = json.loads(manifest.read_text())
    declared = {**content.get("devDependencies", {}), **content.get("dependencies", {})}
    for name, floor in wanted.items():
        version = re.fullmatch(rf"\^?{stable_version}", declared.get(name, ""))
        if not version or tuple(map(int, version.groups())) < floor:
            fail(f"{manifest} {name} must ask for {'.'.join(map(str, floor))} or newer")
print("dependency-floors: root, server, seed, common-layer and sample app security floors hold.")
PYTHON

echo "gate: the fleet build-root marker must never reach an image"
# `.fleet-build-root` (repo root) declares every checkout of this fork a BUILD TREE to the
# fleet's update-intel collector (proxmox-fleet-manager docs/modules/update-intel.md,
# "Owner-declared build roots"), so lockfiles of upstream example apps in a build checkout
# are not rated as deployments. It is safe ONLY while no image copies the repo root
# wholesale: a `COPY . …` / `ADD ./ …` would ship the marker and hide a real deployment.
# This check refuses such a line in any tracked Dockerfile, and proves itself on a fixture.
root_copy_lines() {
  grep -nHE '^[[:space:]]*(COPY|ADD)([[:space:]]+--[^[:space:]]+)*[[:space:]]+\.?/?[[:space:]]' "$@" || true
}
build_root_fixture="$(mktemp)"
printf 'FROM scratch\nCOPY --chown=1000 . /app\n' > "$build_root_fixture"
if [ -z "$(root_copy_lines "$build_root_fixture")" ]; then
  rm -f "$build_root_fixture"
  echo "build-root: SELF-TEST FAILED — a wholesale root COPY fixture was not detected" >&2
  exit 1
fi
rm -f "$build_root_fixture"
if [ ! -s .fleet-build-root ]; then
  echo "build-root: .fleet-build-root is missing or empty at the repo root" >&2
  exit 1
fi
dockerfiles="$(git ls-files -- '*Dockerfile*' 2>/dev/null || true)"
if [ -z "$dockerfiles" ]; then
  # The shared gate runner's payload has no git repository (see fork-scope below).
  dockerfiles="$(find . -name 'Dockerfile*' -not -path '*/node_modules/*' -not -path './.git/*')"
fi
root_copies="$(printf '%s\n' "$dockerfiles" | while IFS= read -r f; do
  [ -f "$f" ] && root_copy_lines "$f"
done)"
if [ -n "$root_copies" ]; then
  {
    echo "build-root: a Dockerfile copies the repo root wholesale, which would ship .fleet-build-root:"
    echo "$root_copies" | sed 's/^/    /'
    echo "  Copy named files and packages only."
  } >&2
  exit 1
fi
echo "build-root: marker present; no Dockerfile copies the repo root."

echo "gate: org-specific application changes must have targeted checks"

# ---------------------------------------------------------------------------
# WHEN THIS CHECK CANNOT BE ANSWERED AT ALL, IT SKIPS BY NAME — IT DOES NOT PASS.
#
# This gate asks how the fork differs from `upstream/main`. The shared gate runner
# cannot answer it.
#
# 🔧 CORRECTED 2026-08-25, and the correction matters more than the original claim.
# This comment used to say "the payload carries NO GIT REMOTES AT ALL — `git remote`
# prints nothing — and the runner holds no credential with which to add one." The first
# half was a MISREADING of the symptom. Probed directly on ct211 that day, running
# `git` inside the payload for THIS repo:
#
#     fatal: not a git repository (or any of the parent directories): .git
#
# `git remote` printed nothing because it FAILED, not because the list was empty. There
# are no remotes here because there is no repository — `claude-gate-run` builds the
# payload's history with `git clone file://<root>`, and for a repo this size that clone
# dies (`git upload-pack: git-pack-objects died with error`, reproducible locally in
# ~30s). The client treats history as best-effort and never says it went missing.
#
# It is NOT corruption: `git fsck --connectivity-only` is clean and all 19 packs pass
# `git verify-pack`. A plain local `git clone` of the same repo succeeds in 7 seconds and
# carries every object. Only the `file://` form fails. Filed against the gate client.
#
# WHAT THAT MEANS HERE, PLAINLY: on the runner this repo has no git history at all, so
# NO git-based fork-scope check can run there, however it is written — including the
# recorded sync point below. That is a property of the payload, not of this gate.
#
# Operator's ruling, 2026-08-25: "we pull from upstream and apply our overlay, so at
# the end only OUR fork has to run." So the runner being unable to answer this is not
# a failure of the push. What was left open was only HOW it declines, and a silent
# pass was refused: a skip that nobody can see is how a gate becomes a green-looking
# absence of one.
#
# THE DISCRIMINATOR IS WHETHER THE QUESTION IS ANSWERABLE, NOT WHERE WE ARE RUNNING.
# Guessing "am I on the runner" would skip for the wrong reason and skip too often.
#
#   upstream remote CONFIGURED, ref missing -> a workstation that has not fetched.
#                                              The check IS answerable. Still FAILS,
#                                              and still says to fetch — skipping here
#                                              would hide a real gap behind a shrug.
#   upstream remote ABSENT ENTIRELY         -> the gate payload. Not answerable by
#                                              anyone. SKIPS, loudly, naming why.
#
# ✅ AND IT TRAVELS AS FAR AS A REPOSITORY GOES, so the skip is the last resort rather
# than the first — on every machine that has one. On the runner today there is no
# repository, so this still skips there; when the payload carries history again, this
# check starts answering with no further change.
# `.upstream-sync` records the commit this fork was last synced onto, as a tracked file
# written by sync-upstream.sh. That commit is an ANCESTOR OF HEAD in this repository's
# own history, so it resolves by SHA with no remote configured at all — which is exactly
# the payload's state. The question stops needing a remote to be asked.
#
# PROVEN EQUIVALENT, not assumed. Measured here 2026-08-25:
#     git diff --name-only upstream/main...HEAD      ->  44 paths
#     git diff --name-only <recorded sync point>..HEAD -> the same 44 paths
# A three-dot diff is DEFINED against the merge base, and the merge base is what is
# recorded — so this is the same question asked in a way the runner can answer, not a
# weaker one substituted for it.
#
# ORDER OF PREFERENCE, and why the recorded point wins:
#   1. `.upstream-sync`  — answerable everywhere, including the payload. Preferred.
#   2. `upstream/main`   — the same answer, on a clone that has fetched it. The fallback
#                          for a fork that has not recorded a point yet.
#   3. remote configured but unfetched -> still FAILS. Answerable, so a skip would hide
#                          a real gap behind a shrug.
#   4. nothing at all    -> SKIPS, loudly, naming why.
# ---------------------------------------------------------------------------
SYNC_POINT=""
if [ -f .upstream-sync ]; then
  # The file is written by a script and read by this one. Parse it strictly: a line
  # `commit = <sha>`, nothing clever, comments ignored.
  SYNC_POINT="$(sed -n 's/^commit[[:space:]]*=[[:space:]]*//p' .upstream-sync | head -1)"
  # A recorded SHA this repository does not have is worse than none: it would compare
  # against a commit nobody merged, or die mid-gate. Refuse to use it, and say so.
  if [ -n "$SYNC_POINT" ] && ! git cat-file -e "${SYNC_POINT}^{commit}" 2>/dev/null; then
    echo "fork-scope: .upstream-sync names $SYNC_POINT, which is not a commit in this" >&2
    echo "fork-scope:   repository. Ignoring it and falling back to the remote ref." >&2
    SYNC_POINT=""
  fi
fi

if [ -n "$SYNC_POINT" ]; then
  BASE_DESC="the recorded sync point $(git rev-parse --short "$SYNC_POINT") (.upstream-sync)"
  DIFF_RANGE="${SYNC_POINT}..HEAD"
elif ! git rev-parse --verify -q upstream/main >/dev/null; then
  if git remote get-url upstream >/dev/null 2>&1; then
    echo "fork-scope: upstream/main is unavailable; cannot prove the fork's change scope." >&2
    echo "fork-scope: the 'upstream' remote IS configured here, so this is answerable —" >&2
    echo "fork-scope: fetch it (git fetch upstream main), then run ./verify.sh again." >&2
    exit 1
  fi
  echo "fork-scope: SKIPPED — no 'upstream' remote exists in this checkout, so the" >&2
  echo "fork-scope:   fork's change scope cannot be measured by anyone from here." >&2
  echo "fork-scope:   remotes present: $(git remote | tr '\n' ' ' | sed 's/ $//')" >&2
  echo "fork-scope:   On the shared gate runner that list is EMPTY: the payload has" >&2
  echo "fork-scope:   no remotes and no credential to add one, by design." >&2
  echo "fork-scope:   THIS RUN DID NOT PROVE FORK SCOPE. Run ./verify.sh on a clone" >&2
  echo "fork-scope:   that has 'upstream' to prove it." >&2
else
  BASE_DESC="upstream/main"
  DIFF_RANGE="upstream/main...HEAD"
fi

if [ -n "${DIFF_RANGE:-}" ]; then

#
# `REPO-CONTRACT.toml` joined this list on 2026-08-25, by the same argument. It is a
# gate-policy file by this gate's own definition — the org-standard declaration of what
# this repo is, what proves it, and what the shared gate runner must provide, read by
# `repo-contract-guard`. It did not exist when the list was written, so the gate read a
# compliant gate-policy change as an application change and refused it. The predicate had
# gone stale against what it claims to guard; the fix is the predicate, not the change.
#
# ---------------------------------------------------------------------------
# 🔧 WIDENED 2026-09-21, and the reason matters: THE SENTENCE BELOW ABOUT THIS FORK
# HAVING "no application-code delta" STOPPED BEING TRUE ON THAT DATE. The
# self-onboarding wizard (Redmine #19873) is the first application code this org
# writes into the fork, by operator direction, so the predicate had gone stale
# against what it guards. Per the gate's own instruction — "Add targeted gates for
# these paths before they are allowed into the fork" — the wizard's paths are
# allowlisted here ONLY because the esc-onboarding gate above runs typecheck and
# the wizard's suite over them on every push that can run them.
#
# `.gitignore` is allowlisted because the overlay writes `.esc-originals/` into the
# working tree and an untracked backup directory would itself trip this check.
#
# `esc/**` and the `scripts/` files that serve it (PATCH_MANIFEST.md,
# esc-modified-files.txt, verify-esc-*.sh) are allowlisted because they ARE the
# fork's deployment policy — the overlay that turns an upstream release into the
# image CT175 runs, plus its manifest and its verifier. They are covered by the
# esc-overlay gate above, which refuses a push the moment an overlay file loses
# the upstream file it patches. Added 2026-09-21, when the overlay was proposed
# for the trunk so that a source build could carry the SSO and SSRF patches.
#
# NOTE that esc/overlay/ does contain a COPY of an application file
# (enterprise-plan.service.ts). That is the point of an overlay, and it is why the
# existence check above is not optional: the copy is the only thing keeping the
# patch alive across an upstream sync.
#
# `docs/preflight/*.md` joins them 2026-09-22: the record of a 116-agent read-only preflight
# over this fork's delta, written after a cutover took the CRM down for 16h41m. It is a record
# of decisions and measurements, not application code.
#
# `docs/handovers/*.md` is allowlisted for the same reason `docs/UPSTREAM-DIVERGENCE.md`
# already was: it is a record of the fork's own decisions, not application code, and the
# org requires one per session. Added 2026-09-21, when the first handover tripped this.
#
# `upgrade-version-command/2-0/2-0-instance-command-fast-*-add-esc-onboarding.ts` and
# `upgrade-version-command/instance-commands.constant.ts` join them 2026-09-22. The
# wizard's table was shipped as a legacy TypeORM migration alone, and the image
# entrypoint runs those ONLY when the `core` schema is absent — so on CT175 it would
# never have been created. The instance command is the mechanism `command:prod
# upgrade` actually executes, and the constant is the single registry it is read
# from (upstream's own generator edits that file, which is why it is one line of
# ours in an upstream file, listed in docs/UPSTREAM-DIVERGENCE.md). Both are covered
# by the esc-onboarding gate above: esc-onboarding-migration-path.spec.ts asserts the
# command lands in the sequence after the cursor production is parked on, that its
# DDL matches the migration's, and that no fork-owned migration is left without a
# registered command.
#
# Three of the allowlisted paths are upstream files, not fork files:
# FeatureFlagKey.ts, core-engine.module.ts and workspace-entity-manager.spec.ts.
# Each carries exactly one line of ours, and each is forced: a new flag member, a
# module registration, and a typed featureFlagsMap literal that will not compile
# without the new key. They are listed in docs/UPSTREAM-DIVERGENCE.md so an
# upstream merge has a short conflict list. Allowlisting them does mean an
# UNRELATED edit to one of those three files no longer trips this check — the
# typecheck above is what covers them instead.
# ---------------------------------------------------------------------------
# Added 2026-11-24: .fleet-build-root, the update-intel build-tree marker, is covered by
# the build-root gate above (marker present, no Dockerfile copies the repo root).
# Added 2026-11-20: .openapi-policy.toml holds gate policy (waiver records),
# like REPO-CONTRACT.toml. todo/*.md holds records, like docs/handovers/*.md.
# The root and server manifests, root lockfile, seed manifest and seed lockfile
# are checked by the dependency-floors gate above, which needs no node_modules
# and therefore answers on the runner.
# Added 2026-12-26: the common-layer lockfile and the lockfiles of four sample apps, each held
# by a floor in the same gate. Only these files: any other path in those folders is still refused.
# Widened 2026-12-27 (operator: repair the sample apps, do not remove them): the whole folder of
# the ten sample apps that did not build and are repaired here. Every other app is still refused.
# ---------------------------------------------------------------------------
# Measured across all 30 gated repos on 2026-08-25, this bites exactly three of them: the
# 22 others with a checkout carry no path allowlist at all, and the three that do
# (docuseal-full, chatwoot, twenty) are all vendored upstream forks. All three were widened
# in the same pass, so this does not come back one repo at a time.
# Added 2026-12-15: rc/schema/ holds the one-off scripts that changed the Remote Crew CRM's live
# schema, kept as its record. They are run by hand on CT175, so the gate is that each one parses.
rc_schema_bad=0
for script in rc/schema/*.cjs; do
  [ -e "$script" ] || continue
  node --check "$script" || { echo "rc-schema: $script does not parse" >&2; rc_schema_bad=1; }
done
[ "$rc_schema_bad" -eq 0 ] || exit 1
echo "rc-schema: every rc/schema script parses — good."

unexpected="$({
  git diff --name-only "$DIFF_RANGE"
  git diff --name-only
  git diff --cached --name-only
  git ls-files --others --exclude-standard
} | sort -u | grep -Ev '^($|\.fleet-build-root|\.upstream-sync|\.githooks/pre-push(\.vendored|\.local)?|\.githooks/pre-commit|\.sync-upstream\.conf|README\.md|REPO-CONTRACT\.toml|check-no-workflows\.sh|docs/UPSTREAM-DIVERGENCE\.md|install-hooks\.sh|sync-upstream\.sh|verify\.sh|\.github/workflows/.*|docs/esc-onboarding-wizard\.md|docs/handovers/.*\.md|docs/preflight/.*\.md|esc/.*|scripts/PATCH_MANIFEST\.md|scripts/esc-modified-files\.txt|scripts/verify-esc-[a-z-]+\.sh|\.gitignore|packages/twenty-server/src/engine/core-modules/esc-onboarding/.*|packages/twenty-server/src/database/typeorm/core/migrations/common/[0-9]+-add-esc-onboarding\.ts|packages/twenty-server/src/database/commands/upgrade-version-command/2-0/2-0-instance-command-fast-[0-9]+-add-esc-onboarding\.ts|packages/twenty-server/src/database/commands/upgrade-version-command/instance-commands\.constant\.ts|packages/twenty-shared/src/types/FeatureFlagKey\.ts|packages/twenty-server/src/engine/core-modules/core-engine\.module\.ts|packages/twenty-server/src/engine/twenty-orm/entity-manager/workspace-entity-manager\.spec\.ts|rc/schema/[a-z-]+\.cjs|rc/schema/README\.md|\.openapi-policy\.toml|todo/.*\.md|package\.json|yarn\.lock|packages/twenty-server/package\.json|packages/twenty-(companion|website|website-new)/package\.json|packages/twenty-server/src/engine/core-modules/application/application-package/constants/seed-dependencies/package\.json|packages/twenty-server/src/engine/core-modules/application/application-package/constants/seed-dependencies/yarn\.lock|packages/twenty-server/src/engine/core-modules/logic-function/logic-function-drivers/constants/common-layer-dependencies/yarn\.lock|packages/twenty-companion/src/main\.js|packages/twenty-apps/community/(ai-meeting-transcript|meeting-transcript|rollup-engine|webmetic)/yarn\.lock|packages/twenty-apps/(community/(apollo-enrich|fireflies|last-email-interaction|mailchimp-synchronizer|stripe-synchronizer)|examples/(hello-world|postcard)|internal/(call-recording|self-hosting|twenty-for-twenty))/.*)$' || true)"

# Added 2026-12-27: single upstream source files with one line of ours, listed in
# docs/UPSTREAM-DIVERGENCE.md ("Lines a raised package needs"). The type check covers them.
unexpected="$(printf '%s\n' "$unexpected" | grep -vxF \
  -e 'packages/twenty-server/src/utils/image.ts' \
  -e 'packages/twenty-front/package.json' \
  -e '.yarn/patches/@mapbox-node-pre-gyp-npm-2.0.3-tar-8.patch' \
  -e 'packages/twenty-sdk/package.json' \
  -e 'packages/create-twenty-app/package.json' \
  -e 'packages/twenty-zapier/package.json' \
  -e 'packages/twenty-zapier/project.json' \
  -e 'packages/twenty-zapier/src/creates/crud_record.ts' \
  -e 'packages/twenty-zapier/src/utils/getBundleForTest.ts' \
  -e 'packages/twenty-zapier/src/utils/triggers/triggers.utils.ts' \
  -e 'packages/twenty-client-sdk/.prettierignore' \
  -e 'packages/twenty-client-sdk/package.json' \
  -e 'packages/twenty-client-sdk/tsconfig.lib.json' \
  -e 'packages/twenty-client-sdk/vite.config.ts' \
  -e 'packages/twenty-client-sdk/src/generate/runtime-templates.ts' \
  -e 'packages/twenty-client-sdk/src/generate/generate-core-client.ts' \
  -e 'packages/twenty-client-sdk/src/generate/generate-metadata-client.ts' \
  | grep -Ev '^packages/twenty-client-sdk/src/generate/(genql|__tests__/upstream-3\.0\.5)/' || true)"
if [ -n "$unexpected" ]; then
  {
    echo "fork-scope: org-specific application paths now differ from $BASE_DESC:"
    echo "$unexpected" | sed 's/^/    /'
    echo
    echo "  This deployment fork currently has no application-code delta, so reproducing"
    echo "  upstream's monorepo CI locally would check code this org does not change. Add"
    echo "  targeted gates for these paths before they are allowed into the fork."
  } >&2
  exit 1
fi

echo "fork-scope: no org-specific application-code changes — good (measured against $BASE_DESC)."
fi

echo "verify: all local gates passed."
