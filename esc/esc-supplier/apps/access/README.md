# Access app (RM #27634)

## What this app is

The access app holds the roles for the people of the supplier CRM. A role says what a member
may do to the objects of the whole workspace, so it cannot live inside one module: a member
holds exactly one role, and a role for people names objects of several modules. Like core, the
access app is not a module and is never removed. It holds roles only, plus a default function
role that grants nothing: no objects, fields or views.

## What the role Ecom may do

The role `Ecom` is for the Ecom team. It is assigned to people, and it can be assigned to an
API key for testing.

| What | Grant |
|---|---|
| Supplier basic data | edit: read, create, update (the `supplier` object) |
| The four forms objects | edit: read, create, update |
| Notes, tasks and files on a record | edit: read, create, update; files can be uploaded and downloaded |
| The six `lifecycle*` fields | read only (status, the triage score and fit signal, triage date, negotiation notes, pending decision) |
| The agreements and their commitments | read only (the two agreement objects) |
| Supplier products (the price list, module `products`) | edit: read, create, update |

The role holds no grant beyond read, create and update on any object. It never soft-deletes or
destroys a record, so a record that goes out of use is archived through its archive field, not
deleted.

## What the role Manager may do

| What | Grant |
|---|---|
| Supplier, including all six lifecycle fields | Edit |
| Agreements and their commitments | Edit |
| Forms and supplier products | Edit |
| Notes, tasks and files | Edit, with file upload and download |
| Deletion | Soft delete only. Permanent deletion stays with Admin. |

## The role Member

`Member` is Twenty's built-in default role for new workspace members.
`scripts/member-role.mjs` makes supplier lifecycle fields, including status and triage,
and agreement and commitment records read-only. It also makes the status of a forms campaign
read-only — a Manager sets it to Ready. Other permissions stay as Twenty sets them.

On CT175, run from the access app directory in the same throw-away Node 24 container
described in the [core app's Applying instructions](../core/README.md#applying-to-the-supplier-workspace--run-it-from-ct175).
Use the protected environment file from those instructions with `TWENTY_API_URL` and an
Admin `TWENTY_API_KEY`.

```sh
docker run --rm --network host -v "$PWD":/app:ro -w /app --env-file /tmp/app.env \
  node:24-bookworm-slim node scripts/member-role.mjs --check
docker run --rm --network host -v "$PWD":/app:ro -w /app --env-file /tmp/app.env \
  node:24-bookworm-slim node scripts/member-role.mjs --apply
```

`--check` reports differences. `--apply` updates permissions and checks the result.
Remove the environment file after use.

## How a person gets the role

An Admin assigns Ecom or Manager to a person in **Settings → Members**. An API key cannot
assign a role to a person. Roberto Guerra is the designated Manager.

## When a module leaves the workspace

Take the module's section out of `src/constants/module-identifiers.ts` and the module's entries
out of the role in the same pull request. The gate refuses a leftover section, and the app's
typecheck a leftover use in a role.

## Applying

See the "Applying" section of the core app's README. The first apply is done with `--create`.

## Supplier product ranking fields (RM #30800)

`priorityRank` is editable by Ecom, Manager and Admin; Member reads it (Member's read-only list lives in
`scripts/member-role-desired.mjs`). `rankIssue` is written by twenty-ingest only: Ecom and Manager carry it
as an uneditable field on the supplier product object, and Member's script marks it read-only. Run
`scripts/member-role.mjs --check`, then `--apply`, after the products app is applied.

