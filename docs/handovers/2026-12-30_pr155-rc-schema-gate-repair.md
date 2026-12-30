# Repair of #155: the gate refused the test of the Lead Generator script

**Audience:** whoever reads #155 or adds a file to `rc/schema/`. Record only, no task.

**Status:** DONE. The repair is pushed and handed in to the merge queue (submission `sub-76e9b795`). The merge itself had not happened when this was written.

## What was done

- Cause: the fork-scope check in `verify.sh` allowed only `rc/schema/<name>.cjs`. #155 added `rc/schema/leadgen-opt-out.test.cjs`, so the gate stopped with "Add targeted gates for these paths before they are allowed into the fork."
- Commit `1a3830a5e` on `fix/rc-leadgen-role-keeps-rights`: `verify.sh` runs every `rc/schema/*.test.cjs` with `node --test` and allows those paths.
- Checked on 2026-12-30:
  - `./verify.sh` on the gate runner: exit 0, four rc/schema tests passed, fork-scope answered.
  - Old scope check on the same tree: refuses the test file.
  - Previous `leadgen-opt-out.cjs` under the new gate: red.
  - A new `rc/schema/x.test.sh`: still refused.
- Not run on the runner, because `node_modules` is absent there: the onboarding wizard, tour and supplier-app suites. #155 does not touch them.

## Decisions and why

- The test runs in the gate and is not only allowed by name: the scope check asks for a gate before a path is let in.

## Next steps

None. A red merge opens its own repair window. The script already ran on the CRM on 2026-12-30, 13:19 UTC (see #155), so nothing is deployed after the merge.

## How to resume

Read #155 and its hand-in note. Test: `node --test rc/schema/leadgen-opt-out.test.cjs`.

## Gotchas

- Until #155 is merged, do not run the older `rc/schema/leadgen-opt-out.cjs`, not even with `undo`: it removes the role's rights on opportunities and companies.
- On macOS without GNU sed, `./verify.sh` stops in the supplier app check (`sed: invalid command code f`), before the rc/schema step. Use the gate runner.
