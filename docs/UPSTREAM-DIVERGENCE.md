# Upstream divergence

This repository is a fork of `twentyhq/twenty` and tracks its `main` branch through the
`upstream` remote. The eMobility-Innovations default branch is `emobility-unity`.

GitHub Actions is permanently unavailable for the eMobility-Innovations organization by operator
decision. The following 35 upstream workflow paths are therefore removed from this fork:

- `.github/workflows/cd-deploy-main.yaml`
- `.github/workflows/cd-deploy-tag.yaml`
- `.github/workflows/changed-files.yaml`
- `.github/workflows/ci-ai-catalog-sync.yaml`
- `.github/workflows/ci-breaking-changes.yaml`
- `.github/workflows/ci-create-app-e2e-hello-world.yaml`
- `.github/workflows/ci-create-app-e2e-minimal.yaml`
- `.github/workflows/ci-create-app-e2e-postcard.yaml`
- `.github/workflows/ci-create-app.yaml`
- `.github/workflows/ci-docs.yaml`
- `.github/workflows/ci-emails.yaml`
- `.github/workflows/ci-example-app-hello-world.yaml`
- `.github/workflows/ci-example-app-postcard.yaml`
- `.github/workflows/ci-front-component-renderer.yaml`
- `.github/workflows/ci-front.yaml`
- `.github/workflows/ci-merge-queue.yaml`
- `.github/workflows/ci-release-create.yaml`
- `.github/workflows/ci-release-merge.yaml`
- `.github/workflows/ci-sdk.yaml`
- `.github/workflows/ci-server.yaml`
- `.github/workflows/ci-shared.yaml`
- `.github/workflows/ci-test-docker-compose.yaml`
- `.github/workflows/ci-ui.yaml`
- `.github/workflows/ci-utils.yaml`
- `.github/workflows/ci-website.yaml`
- `.github/workflows/ci-zapier.yaml`
- `.github/workflows/claude.yml`
- `.github/workflows/docs-i18n-pull.yaml`
- `.github/workflows/docs-i18n-push.yaml`
- `.github/workflows/i18n-pull.yaml`
- `.github/workflows/i18n-push.yaml`
- `.github/workflows/post-ci-comments.yaml`
- `.github/workflows/preview-env-dispatch.yaml`
- `.github/workflows/preview-env-keepalive.yaml`
- `.github/workflows/visual-regression-dispatch.yaml`

The gate and synchronization policy are intentionally maintained as fork-only files. On later
upstream syncs, `sync-upstream.sh` removes workflows again. The running record of those removals is
available with:

```sh
git log --grep="dropping upstream .github/workflows"
```

## Fork-only features

Features this fork adds that upstream does not have. Each keeps its code in one directory and
records here every upstream file it edits, so an upstream merge has a short conflict list.

### The `esc/` overlay

The SSO enterprise bypass and the SSRF allowlist. Unlike the wizard, these MODIFY upstream files,
so they are kept as patched copies at their upstream paths under `esc/overlay/`, applied to a
checkout by `esc/esc-apply.sh` before an image is built. `scripts/PATCH_MANIFEST.md` documents
each patch and how to re-point it when upstream moves the code.

The `dependency-floors` gate covers nodemailer across the root, server and seed manifests
and the root and seed lockfiles. The SMTP type compatibility patch lives under
`esc/overlay/` and is documented in Category 5 of `scripts/PATCH_MANIFEST.md`.

It also holds floors for vite (7.3.8), cross-spawn (7.1.1), handlebars (4.7.10), axios (1.21.0), form-data (4.0.6), undici (6.29.1), tinypool (2.1.2), zod (4.6.6) and tar (8.0.2) in lockfiles this
fork raised above upstream on 2026-12-26 and 2026-12-27: fourteen sample apps under `packages/twenty-apps`, the seed lockfile and the
common-layer lockfile of the logic functions. The sample apps are never deployed here, but
scanners rate their lockfiles. An upstream sync that brings an old lockfile back is refused until it
is raised again. Ten sample apps differ from upstream in their manifest and source as well, because
they had stopped building when their source moved to `twenty-sdk/define` without a newer SDK
(repaired 2026-12-27): `community/` apollo-enrich, fireflies, last-email-interaction,
mailchimp-synchronizer and stripe-synchronizer, `examples/` hello-world and postcard, `internal/`
call-recording, self-hosting and twenty-for-twenty. The `fork-scope` gate allows these ten folders
whole, so it no longer flags a change in them; upstream has since removed or rewritten most of them,
so a sync has to choose there. Two of them check signed webhooks and want `rawBody` in the function's
event, which upstream's server has since 2.2.0 and ours (2.0.0) has not: here stripe-synchronizer
refuses every webhook, and fireflies accepts only those whose sender writes compact JSON.
The desktop demo `packages/twenty-companion` differs in its manifest and in `src/main.js`, because
electron 42 shows notifications of signed apps only on macOS.
A raised seed lockfile reaches only newly written files: workspaces that exist
keep the copy in their file storage.

Landed on the trunk 2026-09-21. Until then it lived only on unmerged branches while the patched
image ran in production — the image CT175 runs was not reproducible from anything on the trunk.

`verify.sh`'s `esc-overlay` gate refuses a push the moment an overlay file loses the upstream file
it patches, which is the one way this design fails silently: `esc-apply.sh` cannot tell a rename
from a new file, so it would create the path and the patch would simply not be in the build.

### Lines a raised package needs

Upstream source files that carry one line of ours because a security release changed a type.
On an upstream sync take upstream's version once it compiles with our lockfile.

- `packages/twenty-server/src/utils/image.ts`: `String(contentType)`. axios 1.21 and later, the
  first versions without open advisories, type a response header as more than a string.

### The client generator and the Zapier app

Changed on 2026-12-28 to close advisories, both listed file by file in verify.sh. On an upstream
sync take upstream's version of all of them: upstream made the same steps.

- `packages/twenty-client-sdk`: `src/generate/genql/` is the generator of `@genql/cli` 3.0.5, which
  upstream took into its own code (0ca62dfa) because only a rewritten version 6 is repaired. Its tests are in
  `src/generate/__tests__/upstream-3.0.5/`. `runtime-templates.ts`, the two `generate-*-client.ts`,
  `package.json`, `vite.config.ts`, `tsconfig.lib.json` and `.prettierignore` only connect it.
- `packages/twenty-sdk/package.json` and `packages/create-twenty-app/package.json`: the unused line
  for `@genql/cli` is gone.
- `packages/twenty-zapier`: `zapier-platform` 19.4. Its command has a new name (`project.json`), and
  its types ask for `InputData` in `crud_record.ts` and `triggers.utils.ts` and for two more fields
  in `getBundleForTest.ts`.

verify.sh runs the tests of both packages only where `node_modules` is present. The shared gate
runner has none, so a green gate says nothing about them: run them after `yarn install` when one of
these files changes.

### ESC self-onboarding wizard

Redmine [#19873](https://redmine.fiszu.com/issues/19873); documented in
[`esc-onboarding-wizard.md`](./esc-onboarding-wizard.md). Off by default behind the
`IS_ESC_ONBOARDING_WIZARD_ENABLED` workspace feature flag.

Upstream files edited:

- `packages/twenty-shared/src/types/FeatureFlagKey.ts` — one enum member
- `packages/twenty-server/src/engine/core-modules/core-engine.module.ts` — one import, one list entry
- `packages/twenty-server/src/engine/twenty-orm/entity-manager/workspace-entity-manager.spec.ts` — one line; its `featureFlagsMap` literal is typed `Record<FeatureFlagKey, boolean>`, so adding any flag forces it
- `packages/twenty-server/src/database/commands/upgrade-version-command/instance-commands.constant.ts` — one import, one array entry, registering the wizard's fast instance command. Upstream's own `generate:instance-command` edits this file, so an upstream sync will conflict here whenever upstream adds a command; keep BOTH entries.

Fork-only files added outside the module directory:

- `packages/twenty-server/src/database/commands/upgrade-version-command/2-0/2-0-instance-command-fast-1790000100000-add-esc-onboarding.ts`
- `packages/twenty-server/src/database/typeorm/core/migrations/common/1790000100000-add-esc-onboarding.ts`

The table is shipped TWICE on purpose. The image entrypoint runs `yarn database:init:prod` — the
only code path in the server that executes TypeORM migrations — only when the `core` schema is
absent, so a legacy migration alone is applied on a fresh install and never on an existing
instance. The fast instance command is what `yarn command:prod upgrade` executes on every boot.
Both copies emit the same DDL, guarded by
`esc-onboarding/__tests__/esc-onboarding-migration-path.spec.ts`, which also fails if a future
fork-owned migration is added with no instance command beside it.
