-- scrub.sql: takes everything out of a COPY of the supplier CRM's database that can act towards the
-- outside or open production (keys, tokens, mail accounts, webhooks, triggers, sign-in), and colleagues' mail.
-- Runs once between restore and the FIRST start of server or worker, in one transaction: a table or
-- column that Twenty has renamed stops it, and then nothing may be started.
--   psql -v this_is_the_test_copy=yes -1 -f scrub.sql
\set ON_ERROR_STOP 1
\if :{?this_is_the_test_copy}
\else
  \warn 'REFUSED: pass -v this_is_the_test_copy=yes, and never run this on production'
  SELECT 1/0;
\endif

-- A column whose name smells of a secret must be on one of these two lists; a new Twenty version, or a
-- field somebody added, stops the script until a person has read it.
CREATE TEMP TABLE known(place text PRIMARY KEY, handled text) ON COMMIT DROP;
INSERT INTO known VALUES
  ('webhook.secret','removed'), ('connectedAccount.accessToken','removed'), ('connectedAccount.refreshToken','removed'),
  ('connectedAccount.connectionParameters','removed'), ('connectedAccount.oidcTokenClaims','removed'),
  ('connectedAccount.lastCredentialsRefreshedAt','removed'), ('postgresCredentials.passwordHash','removed'),
  ('twoFactorAuthenticationMethod.secret','removed'), ('workspaceSSOIdentityProvider.certificate','removed'),
  ('workspaceSSOIdentityProvider.clientSecret','removed'), ('user.passwordHash','removed'),
  ('workspace.inviteHash','removed'), ('applicationRegistration.oAuthClientSecretHash','removed'),
  ('keyValuePair.key','harmless'), ('applicationVariable.key','harmless'), ('applicationVariable.isSecret','harmless'),
  ('applicationRegistrationVariable.key','harmless'), ('applicationRegistrationVariable.isSecret','harmless'),
  ('featureFlag.key','harmless'), ('view.key','harmless'), ('billingEntitlement.key','harmless'),
  ('commandMenuItem.engineComponentKey','harmless'), ('commandMenuItem.hotKeys','harmless'),
  ('escOnboarding.keycloakSub','harmless'), ('role.canBeAssignedToApiKeys','harmless'), ('roleTarget.apiKeyId','harmless'),
  ('agentChatThread.contextWindowTokens','harmless'), ('agentChatThread.totalInputTokens','harmless'),
  ('agentChatThread.totalOutputTokens','harmless'), ('workspace.isPasswordAuthEnabled','harmless'),
  ('workspace.isPasswordAuthBypassEnabled','harmless');
DO $$
DECLARE strangers text;
BEGIN
  SELECT string_agg(table_schema || '.' || table_name || '.' || column_name, ', ') INTO strangers
    FROM information_schema.columns c
   WHERE (table_schema = 'core' OR table_schema LIKE 'workspace\_%')
     AND column_name ~* 'token|secret|password|key|hash|credential|certificate|connectionparam'
     AND NOT EXISTS (SELECT 1 FROM known k WHERE k.place = c.table_name || '.' || c.column_name AND c.table_schema = 'core');
  IF strangers IS NOT NULL THEN RAISE EXCEPTION 'read these columns first, then list them: %', strangers; END IF;
END $$;

DELETE FROM core."webhook";
DELETE FROM core."apiKey";
DELETE FROM core."connectedAccount";
DELETE FROM core."appToken";
DELETE FROM core."postgresCredentials";
DELETE FROM core."twoFactorAuthenticationMethod";
DELETE FROM core."workspaceSSOIdentityProvider";
DELETE FROM core."keyValuePair" WHERE type::text = 'CONFIG_VARIABLE';
UPDATE core."user" SET "passwordHash" = NULL;
UPDATE core."applicationVariable" SET value = '';
UPDATE core."applicationRegistrationVariable" SET "encryptedValue" = '';
UPDATE core."applicationRegistration" SET "oAuthClientSecretHash" = NULL;
UPDATE core."logicFunction"
   SET "cronTriggerSettings" = NULL, "databaseEventTriggerSettings" = NULL, "httpRouteTriggerSettings" = NULL;
UPDATE core."workspace"
   SET "displayName" = 'TEST - ESC Supplier', "inviteHash" = NULL, "isPublicInviteLinkEnabled" = false,
       "isPasswordAuthEnabled" = false, "isPasswordAuthBypassEnabled" = false, "isGoogleAuthEnabled" = false, "isMicrosoftAuthEnabled" = false,
       "customDomain" = NULL;

-- In the workspace's own schema: without its trigger no workflow starts by itself, and colleagues' mail and
-- calendars are not supplier data. The counts are printed, never a content.
DO $$
DECLARE place record; name text; gone bigint; found int := 0;
BEGIN
  FOR place IN SELECT table_schema AS s FROM information_schema.tables
                WHERE table_name = 'workflowAutomatedTrigger' AND table_schema LIKE 'workspace\_%' LOOP
    found := found + 1;
    FOREACH name IN ARRAY ARRAY['workflowAutomatedTrigger', 'workflowRun', 'messageChannelMessageAssociation',
        'messageParticipant', 'message', 'messageThread', 'calendarChannelEventAssociation', 'calendarEventParticipant', 'calendarEvent'] LOOP
      IF to_regclass(format('%I.%I', place.s, name)) IS NULL THEN RAISE EXCEPTION 'no table %.%', place.s, name; END IF;
      EXECUTE format('DELETE FROM %I.%I', place.s, name);
      GET DIAGNOSTICS gone = ROW_COUNT;
      RAISE NOTICE '%: % rows removed', name, gone;
    END LOOP;
    -- The history of a supplier keeps the subject of a linked mail or meeting ('message.linked', 'calendarEvent.linked').
    EXECUTE format($q$DELETE FROM %I."timelineActivity" WHERE name ~* 'message|calendarEvent'$q$, place.s);
    GET DIAGNOSTICS gone = ROW_COUNT;
    RAISE NOTICE 'timelineActivity: % rows on mail or meetings removed', gone;
    -- A key can stand in the text of a step (the headers of a web request): such a version loses its steps.
    EXECUTE format($q$UPDATE %I."workflowVersion" SET steps = '[]', trigger = NULL
      WHERE concat(steps::text, trigger::text) ~* 'authorization|bearer|api.?key|token|secret|password'$q$, place.s);
    GET DIAGNOSTICS gone = ROW_COUNT;
    RAISE NOTICE 'workflowVersion: % emptied, their steps named a key', gone;
  END LOOP;
  IF found = 0 THEN RAISE EXCEPTION 'no workspace schema found: is this a Twenty database?'; END IF;
END $$;

-- The proof: every line must say 0.
SELECT 'webhook' AS what, count(*) AS left_over FROM core."webhook"
UNION ALL SELECT 'apiKey', count(*) FROM core."apiKey"
UNION ALL SELECT 'connectedAccount', count(*) FROM core."connectedAccount"
UNION ALL SELECT 'appToken', count(*) FROM core."appToken"
UNION ALL SELECT 'SSO provider', count(*) FROM core."workspaceSSOIdentityProvider"
UNION ALL SELECT 'password hashes', count(*) FROM core."user" WHERE "passwordHash" IS NOT NULL
UNION ALL SELECT 'postgresCredentials', count(*) FROM core."postgresCredentials"
UNION ALL SELECT 'second factors', count(*) FROM core."twoFactorAuthenticationMethod"
UNION ALL SELECT 'registration values', count(*) FROM core."applicationRegistrationVariable" WHERE "encryptedValue" <> ''
UNION ALL SELECT 'stored settings', count(*) FROM core."keyValuePair" WHERE type::text = 'CONFIG_VARIABLE'
UNION ALL SELECT 'app values', count(*) FROM core."applicationVariable" WHERE value <> ''
UNION ALL SELECT 'function triggers', count(*) FROM core."logicFunction"
  WHERE num_nonnulls("cronTriggerSettings", "databaseEventTriggerSettings", "httpRouteTriggerSettings") > 0;
