# Company login (Keycloak)

Our own OpenID Connect login for self-hosted Twenty, built on upstream `twenty/v2.57.1`
for the Remote Crew CRM. It uses the OpenID Connect specification, the `openid-client`
library and Twenty's open-source sign-in service. It does not use, change or unlock the
files marked `@license Enterprise`, and the licence check is untouched.

## Flow

1. The sign-in page shows "Continue with company login" and opens `/auth/keycloak`.
2. The server stores a one-time attempt (state, nonce, PKCE verifier) in the server-side
   session and redirects to Keycloak.
3. `/auth/oidc/callback` checks the attempt and the signed ID token, requires a
   verified email, then calls `AuthService.signInUpWithSocialSso`.

With `AUTH_KEYCLOAK_ALLOW_ALL_USERS=true` everyone with a company login joins the
workspace with its **default role**, so check that role before switching it on. With it off,
Twenty's normal rules apply: existing members, invited people and approved email domains.

## Settings (server environment)

| Variable | Value |
|---|---|
| `AUTH_KEYCLOAK_ENABLED` | `true` (default `false`, so the feature is off) |
| `AUTH_KEYCLOAK_ALLOW_ALL_USERS` | `true` to admit everyone with a company login (default `false`) |
| `AUTH_KEYCLOAK_ISSUER_URL` | the realm URL |
| `AUTH_KEYCLOAK_CLIENT_ID` | the Keycloak client |
| `AUTH_KEYCLOAK_CLIENT_SECRET` | secret; never in git |
| `OUTBOUND_HTTP_ALLOWED_INTERNAL_HOSTS` | must include the Keycloak host when it resolves to an internal address (it does from CT175); otherwise Twenty blocks the call and login fails |
| `AUTH_KEYCLOAK_CALLBACK_URL` | `https://<crm host>/auth/oidc/callback` |

Rollback: set
`AUTH_KEYCLOAK_ENABLED=false`, or return to the stock image. There is no database change.

## Not done yet

- A real person completing the login on the live CRM.
- `esc/rc-own-keycloak-login` is not merged: the fork has no trunk for Twenty 2.57, so production
  runs this branch. Decide where it lives.
- `generated-metadata` was edited by hand; regenerate it when a server is running.

## No Keycloak change needed

The callback uses `/auth/oidc/callback`, the address the realm client `twenty-rc` already
accepts. Our controller is registered first and handles it only when company login is on;
otherwise the request passes to Twenty unchanged.

Realm users need `email_verified=true`: this login refuses anyone without it, because CRM
accounts are matched on email.

## Rehearsal, 2026-12-10

A production build ran locally against temporary PostgreSQL, Redis and Keycloak 26, driven by a
real browser. A new person joined the workspace without an invitation and without admin rights,
could log in again, and an unverified email was refused. It exposed two faults unit tests missed:
the untranslated button label (fixed) and the outbound allow-list setting above.

## At switch-over

- Back up the database first.
- Disable the old `Keycloak` provider in the workspace, or its broken button shows as well.
- Review the default role: `Member` can permanently delete every record.

## Live on the Remote Crew CRM since 2026-12-10

Image `twenty-rc-login:v2.57.1-4f6f15741` on CT175, `/root/twenty-rc`, built from
`/root/twenty-rc-login-build`. Switched with `esc/rc/switch.sh`; the backup is
`/root/twenty-rc-backup-20261210T144003Z` (database dump, compose file, `.env`).

Rollback, as root in `/root/twenty-rc`: move `docker-compose.override.yml` away and run
`docker compose up -d --no-deps server worker`. `upgrade.sh` there changes `TAG`, which the
override replaces, so rebuild this image for the new version before upgrading.

The old `Keycloak` provider row was left untouched; the sign-in page hides its button.
