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

Twenty's normal access rules decide who gets in: existing members, invited people, and
people whose email domain is approved in the workspace. Nobody else.

## Settings (server environment)

| Variable | Value |
|---|---|
| `AUTH_KEYCLOAK_ENABLED` | `true` (default `false`, so the feature is off) |
| `AUTH_KEYCLOAK_ISSUER_URL` | the realm URL |
| `AUTH_KEYCLOAK_CLIENT_ID` | the Keycloak client |
| `AUTH_KEYCLOAK_CLIENT_SECRET` | secret; never in git |
| `AUTH_KEYCLOAK_CALLBACK_URL` | `https://<crm host>/auth/keycloak/redirect` |

The callback URL must be listed on the Keycloak client. Rollback: set
`AUTH_KEYCLOAK_ENABLED=false`, or return to the stock image. There is no database change.

## Not done yet

- No run against a live server and real Keycloak; tests use a local stand-in.
- `generated-metadata` was edited by hand; regenerate it when a server is running.
