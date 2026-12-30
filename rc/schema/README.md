# rc/schema

Schema changes for the Remote Crew CRM (rc.crm.fiszu.com), applied through the workspace
`/metadata` GraphQL API. Each script is idempotent: it reads what exists first, creates only what is
missing, and prints `already exists` for the rest. Re-run them freely.

## Before you run anything

1. A one-hour admin API key for the RC workspace, written to `/tmp/rc-key.json` inside the server
   container as `{"token": "..."}`. `temp-admin-key.cjs` makes it; it is not kept on this branch. Read it with
   `git show 3da86dbe0:rc/schema/temp-admin-key.cjs` (`create`, then always `revoke`).
   Twenty does not let one API key create another, so the key has to be an admin one.
2. The script copied into the `twenty-rc-server-1` container — the scripts talk to
   `http://localhost:3000/metadata`, so they only work from inside it.
3. `node <script>` from that container. Nothing else to install; they use Node's built-in `fetch`.

A run that fails prints `ERR <message>` and exits 1. Because the scripts are idempotent, the fix is
to correct the cause and run it again.

## lead-details.cjs

`leadType` (SELECT: B2B, B2C), `need` (TEXT, "What they need") and `agentNote` (TEXT, "Agent note")
on Opportunity, all nullable. Filled from the Chatwoot Remote Crew lead form by twenty-ingest `src/rc-leads`.

```
node lead-details.cjs
# leadType created
# need created
# agentNote created
```

Second run, unchanged:

```
# leadType already exists
# need already exists
# agentNote already exists
```

An existing field is never edited. If `leadType` is there but one of its options is not, the script
prints it as missing and leaves the field alone — change the option in the CRM, or ask before
extending the script to do it.

## outreach-status.cjs

`outreachStatus` (SELECT) on Person: Prospect, Contacted, Interested, Not now, Not interested, Do not
contact. Nullable with no default: a person nobody has judged stays empty. The values are shared with
twenty-ingest `src/rc-leads/outreach-status.ts` — keep the two in step.

It also makes two shared views on People: **Outreach by status** (everybody, grouped by status) and
**Interested**. An existing field, option, column or filter is never changed; a missing column is added.
Undo: delete the two views and deactivate the field in the CRM settings.

## ai-reply.cjs

`aiReplyState` ("AI state", SELECT) and `aiReplyAgreed` ("Agree with AI", SELECT: Yes, No) on Person, and the shared
view **AI check**: everybody with an AI state, grouped by the answer. twenty-ingest `src/rc-replies` writes the state and
reads the answer. The states are its classes in `reply-class.ts`: keep the two in step. An existing field, option,
column or filter is never changed. Undo: switch `rc_replies.suggest` off first, then delete the view and deactivate the fields.

## The others

| Script | What it does |
| --- | --- |
| `outreach-links.cjs` | Outreach fields on Opportunity (`chatwootConversationId`, `chatwootCode`, `websiteLink`) plus the limited `remote-crew-leadgen` role. |
| `lead-source.cjs` | `source` (SELECT) on Person and Opportunity. The values are shared with twenty-ingest `src/rc-leads/lead-source.ts` — keep the two in step. |
| `leadgen-opt-out.cjs` | Lets the `remote-crew-leadgen` role edit Person `outreachStatus` and no other Person field, so a website unsubscribe becomes Do not contact. Run it again after adding a Person field: a new field is editable for the role until locked. `undo` makes people read-only again. It always sends the role's three objects together: the CRM replaces the whole list on each save, and sending people alone on 2026-12-21 took away opportunities and companies. Test: `node --test rc/schema/leadgen-opt-out.test.cjs`. Applied 2026-12-21 (Amir), proven: other fields answer 403. |
| `leadgen-key.cjs` | The Lead Generator's API key on that role, written to `/tmp/leadgen-key`. Refuses when a live key already exists. Move it to the Lead Generator's host and delete it afterwards. |

Run `leadgen-key.cjs` only after `outreach-links.cjs` has created the role.
