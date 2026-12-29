# esc-supplier-test: a test copy of the supplier CRM

`https://esc-supplier-test.fiszu.com`, asked for by Karol and approved by Patryk on 28.12.2026: a lasting
copy of the supplier CRM ([`../esc-supplier/`](../esc-supplier/README.md)) with **real supplier data**, behind the
company sign-in. Changes made here never reach the real CRM. **NOT DEPLOYED YET** (28.12.2026).

## Why it can reach no supplier
Three walls, each enough alone:
1. **Network.** Server, worker, database and redis stand on a network without a way out. `gate` passes the web page
   in and `auth.fiszu.com:443` out, chosen by NAME: the edge serves the real CRM on the same address.
2. **Settings.** Mail is written to the log (`EMAIL_DRIVER: logger`), timed jobs are not registered,
   settings stored in the database are not read (`IS_CONFIG_VARIABLES_IN_DB_ENABLED`).
3. **Data.** `scrub.sql` removes keys, tokens, sessions, signing keys, mail accounts, webhooks, triggers, password hashes and the
   sign-in entry from the copy before the first start, and colleagues' mail, calendars and assistant chats. It is written for
   Twenty 2.60.3; a table or column it does not know, named like a secret or a trigger, stops it.

A workflow whose steps name a key loses its steps; old workflow runs are removed.

## Fill or refresh it
Server and worker are stopped from step 1 to step 4. A failed step means: start nothing.
1. BEFORE any data: with an empty database, from `server` and `worker` try the mail proxy, the internet, the real CRM and
   one more public name of ours, by address and by name, and the machine's own address (port 22 and one more: an
   `internal` docker network can still reach its host): all refused, only `auth.fiszu.com` answers.
   Then empty the database and restore `pg_dump` of production as a pipe, without a file.
2. `psql -v this_is_the_test_copy=yes -1 -f scrub.sql`; every line of the proof says 0.
3. Copy from production's files volume only what a row of the scrubbed database still names, so that attachments of
   colleagues' mail stay out, and search the functions' source files for keys. Put the sign-in entry of the client `twenty-esc-supplier-test` in.
4. `docker compose up -d`; repeat the trials of step 1.

`.env` on the machine (root, 0600, never in git): `TAG` (the same as production), `APP_SECRET`, `ENCRYPTION_KEY`,
`PG_DATABASE_PASSWORD` (all three its own, never production's), `BIND_IP`, `AUTH_EDGE_IP`.
