# Company login (Keycloak)

Our own OpenID Connect login for self-hosted Twenty, built on upstream `twenty/v2.57.1`
for the Remote Crew CRM. It uses the OpenID Connect specification, the `openid-client`
library and Twenty's open-source sign-in service. It does not use, change or unlock the
files marked `@license Enterprise`, and the licence check is untouched.

## Flow

1. The sign-in page shows "Continue with company login" and opens `/auth/keycloak`.
2. The server stores a one-time attempt (state, nonce, PKCE verifier) in the server-side
   session and redirects to Keycloak.
3. `/auth/keycloak/redirect` checks the attempt and the signed ID token, requires a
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
| `AUTH_KEYCLOAK_CALLBACK_URL` | `https://<crm host>/auth/keycloak/redirect` |

The callback URL must be listed on the Keycloak client. Rollback: set
`AUTH_KEYCLOAK_ENABLED=false`, or return to the stock image. There is no database change.

## Not done yet

- No run against a live server and real Keycloak; tests use a local stand-in.
- `generated-metadata` was edited by hand; regenerate it when a server is running.

## Blocked on: one Keycloak redirect URI

The realm client `twenty-rc` accepts only `https://rc.crm.fiszu.com/auth/oidc/callback`
(measured 2026-12-10: the new address returns `Invalid parameter: redirect_uri`, the old one
shows the login form). Clients are declared in `eMobility-Innovations/keycloak-client-manifest`,
where `twenty-rc` is not declared yet, see that repository's
`docs/finds/2026-11-22_twenty-esc-and-twenty-rc-clients-undeclared.md`.

Request for someone with access there: declare the existing `twenty-rc` login client, tier
`none`, keeping its secret and its current redirect URI, and **add**
`https://rc.crm.fiszu.com/auth/keycloak/redirect`.

Also check that realm users carry `email_verified=true`. This login refuses anyone without it,
because CRM accounts are matched on email.
