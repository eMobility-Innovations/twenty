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

## Who gets in
Three people by name, held in three places: the list at the edge, the door of `gate` (port 3000 answers only the edge's
address, `EDGE_SOURCE_IP`) and the copy's own members (`scrub.sql` removes every other membership and stops unless
exactly the three are members already).

## The image
Production's own, carried over: `docker save twenty-esc-supplier-sso:$TAG | ssh <new machine> docker load`, then write down
and compare `docker image inspect -f '{{.Id}}'` on both; the tag alone proves nothing. Not built anew: a new build can differ from what production runs. The images
of `gate`, `db` and `redis` are pulled on the new machine.

## Fill or refresh it
Server and worker are REMOVED (`docker compose rm -sf server worker`) from the restore to step 4: a stopped one comes back by
itself when docker or the machine restarts. A failed step means: start nothing, and drop the copy's database at once.
1. BEFORE any data: with an empty database, from `server` and `worker` try the mail proxy, the internet, the real CRM and
   one more public name of ours, by address and by name, and the machine's own address (port 22 and one more: an
   `internal` docker network can still reach its host): all refused, only `auth.fiszu.com` answers.
   Also with the sign-in's TLS name and the real CRM's name in the request:
   `curl -sk -H 'Host: <the real CRM>' https://auth.fiszu.com/`: the real CRM must not answer. If it does: stop, no data.
   From another guest on the same node port 3000 must not answer.
   Then empty the database and restore `pg_dump` of production as a pipe, without a file.
2. `psql -v this_is_the_test_copy=yes -v only_these=<three mail addresses, with commas> -1 -f scrub.sql`; every line of the proof says 0.
   Then `VACUUM FULL` and `CHECKPOINT`: deleted rows otherwise stay in the database's files. The disk is on an encrypted store.
3. Copy from production's files volume only what a row of the scrubbed database still names, so that attachments of
   colleagues' mail stay out, and search the functions' source files for keys. Put the sign-in entry of the client `twenty-esc-supplier-test` in.
4. `docker compose up -d`; repeat the trials of step 1.

`.env` on the machine (root, 0600, never in git): `TAG` (the same as production), `APP_SECRET`, `ENCRYPTION_KEY`,
`PG_DATABASE_PASSWORD` (all three its own, never production's), `BIND_IP`, `AUTH_EDGE_IP`,
`EDGE_SOURCE_IP` (the address the edge comes from, read on the machine and not guessed).
