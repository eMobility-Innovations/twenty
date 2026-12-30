-- scrub.sql: takes everything out of a COPY of the supplier CRM's database that can act towards the
-- outside or open production (keys, tokens, sessions, mail accounts, webhooks, triggers, sign-in), and colleagues' mail.
-- Written for Twenty 2.60.3; every name in it was compared with production's tables and columns on 29.12.2026.
-- Runs once between restore and the FIRST start of server or worker, in one transaction: a table or
-- column that Twenty has renamed stops it, and then nothing may be started.
--   psql -v this_is_the_test_copy=yes -v only_these=<three mail addresses, with commas> -1 -f scrub.sql
\set ON_ERROR_STOP 1
\if :{?this_is_the_test_copy}
\else
  \warn 'REFUSED: pass -v this_is_the_test_copy=yes, and never run this on production'
  SELECT 1/0;
\endif
\if :{?only_these}
\else
  \warn 'REFUSED: pass -v only_these=<the three mail addresses, with commas>; they are never written into this repository'
  SELECT 1/0;
\endif

-- A table or column whose name smells of a secret, or of something that starts by itself, must be on this list; a new
-- Twenty version, or a field somebody added, stops the script until a person has read it. 'ws' is the workspace's own schema.
CREATE TEMP TABLE known(place text PRIMARY KEY, handled text) ON COMMIT DROP;
INSERT INTO known VALUES
  -- tables
  ('core.apiKey','removed'), ('core.keyValuePair','settings removed'), ('core.appToken','removed'), ('core.signingKey','removed'), ('core.userSession','removed'),
  -- columns
  ('core.applicationRegistration.oAuthClientSecretHash','removed'), ('core.connectedAccount.accessToken','removed'),
  ('core.connectedAccount.accessTokenExpiresAt','removed'), ('core.connectedAccount.refreshToken','removed'),
  ('core.connectedAccount.connectionParameters','removed'), ('core.connectedAccount.oidcTokenClaims','removed'),
  ('core.connectedAccount.lastCredentialsRefreshedAt','removed'),
  ('core.connectionProviderOAuthClient.clientSecret','removed'), ('core.connectionProviderOAuthClient.clientSecretExpiresAt','removed'),
  ('core.connectionProviderOAuthClient.tokenEndpointAuthMethod','removed'), ('core.pendingWakeUp.ownerKey','removed'),
  ('core.signingKey.privateKey','removed'), ('core.signingKey.publicKey','removed'),
  ('core.twoFactorAuthenticationMethod.secret','removed'), ('core.user.passwordHash','removed'), ('core.userSession.tokenHash','removed'),
  ('core.webhook.secret','removed'), ('core.workspace.inviteHash','removed'),
  ('core.workspaceSSOIdentityProvider.certificate','removed'), ('core.workspaceSSOIdentityProvider.clientSecret','removed'),
  ('ws._supplierFormRecipient.tokenHash','replaced'), ('ws.campaignDelivery.claimToken','removed'),
  ('ws.shortLink.templateAndResolvedUrlHash','removed'),
  ('core.agent.triggers','removed'), ('core.workflowVersion.triggers','removed'),
  ('core.logicFunction.cronTriggerSettings','removed'), ('core.logicFunction.databaseEventTriggerSettings','removed'),
  ('core.logicFunction.httpRouteTriggerSettings','removed'), ('core.logicFunction.serverRouteTriggerSettings','removed'),
  ('core.logicFunction.toolTriggerSettings','removed'), ('core.logicFunction.workflowActionTriggerSettings','removed'),
  ('core.timelineActivityType.triggerFieldUniversalIdentifiers','harmless'),
  ('core.applicationRegistrationVariable.isSecret','harmless'), ('core.applicationRegistrationVariable.key','harmless'),
  ('core.applicationVariable.isSecret','harmless'), ('core.applicationVariable.key','harmless'),
  ('core.commandMenuItem.engineComponentKey','harmless'), ('core.commandMenuItem.hotKeys','harmless'),
  ('core.featureFlag.key','harmless'), ('core.keyValuePair.key','harmless'), ('core.navigationMenuItem.nativePageKey','harmless'),
  ('core.permissionFlag.key','harmless'), ('core.role.canBeAssignedToApiKeys','harmless'), ('core.roleTarget.apiKeyId','harmless'),
  ('core.view.key','harmless'), ('core.workflow.versionDefinitionHash','harmless'),
  ('core.workspace.isPasswordAuthEnabled','harmless'), ('core.workspace.isPasswordAuthBypassEnabled','harmless'),
  ('ws._supplierForm.formKey','harmless'), ('ws._supplierProduct.productKey','harmless'), ('ws.accessGroup.groupHash','harmless'),
  ('ws.agentChatThread.contextWindowTokens','harmless'), ('ws.agentChatThread.totalCacheCreationTokens','harmless'),
  ('ws.agentChatThread.totalCacheReadTokens','harmless'), ('ws.agentChatThread.totalInputTokens','harmless'),
  ('ws.agentChatThread.totalOutputTokens','harmless'), ('ws.agentTurn.cacheCreationTokens','harmless'),
  ('ws.agentTurn.cacheReadTokens','harmless'), ('ws.agentTurn.inputTokens','harmless'), ('ws.agentTurn.outputTokens','harmless');
DO $$
DECLARE strangers text;
BEGIN
  SELECT string_agg(place, ', ' ORDER BY place) INTO strangers FROM (
    SELECT DISTINCT CASE WHEN table_schema = 'core' THEN 'core' ELSE 'ws' END || '.' || table_name || part AS place
      FROM information_schema.columns
      CROSS JOIN LATERAL (VALUES (table_name::text, ''), (column_name::text, '.' || column_name)) AS n(name, part)
     WHERE (table_schema = 'core' OR table_schema LIKE 'workspace\_%')
       AND name ~* 'token|secret|password|key|hash|credential|certificate|connectionparam|session|trigger|cron') found
   WHERE place NOT IN (SELECT known.place FROM known);
  IF strangers IS NOT NULL THEN RAISE EXCEPTION 'read these places first, then list them: %', strangers; END IF;
END $$;

-- Twenty lets every member in who passes the company sign-in, so only the three people stay members. Not exactly three
-- addresses, or one that is no member: nothing is done. The message gives a number, never an address.
CREATE TEMP TABLE let_in ON COMMIT DROP AS
  SELECT DISTINCT lower(trim(mail)) AS mail FROM unnest(string_to_array(:'only_these', ',')) AS mail WHERE trim(mail) <> '';
CREATE TEMP TABLE stays ON COMMIT DROP AS
  SELECT w.id, u.id AS person FROM core."userWorkspace" w JOIN core."user" u ON u.id = w."userId" JOIN let_in ON let_in.mail = lower(u.email)
   WHERE w."deletedAt" IS NULL AND u."deletedAt" IS NULL;
DO $$
DECLARE named int := (SELECT count(*) FROM let_in); members int := (SELECT count(DISTINCT person) FROM stays);
BEGIN
  IF named <> 3 OR members <> 3 THEN
    RAISE EXCEPTION 'exactly three people get in: % addresses given, % of them are members', named, members;
  END IF;
END $$;
DELETE FROM core."userWorkspace" WHERE id NOT IN (SELECT id FROM stays);

DELETE FROM core."webhook";
DELETE FROM core."roleTarget" WHERE "apiKeyId" IS NOT NULL;
DELETE FROM core."apiKey";
DELETE FROM core."messageFolder";
DELETE FROM core."messageChannel";
DELETE FROM core."calendarChannel";
DELETE FROM core."connectedAccount";
DELETE FROM core."connectionProviderOAuthClient";
DELETE FROM core."applicationAuthorization";
DELETE FROM core."appToken";
DELETE FROM core."userSession";
-- The server makes itself a new signing key at its first start.
DELETE FROM core."signingKey";
DELETE FROM core."twoFactorAuthenticationMethod";
DELETE FROM core."workspaceSSOIdentityProvider";
DELETE FROM core."approvedAccessDomain";
DELETE FROM core."emailingDomain";
DELETE FROM core."pendingWakeUp";
DELETE FROM core."keyValuePair" WHERE type::text = 'CONFIG_VARIABLE';
DELETE FROM core."userApplicationVariableValue";
UPDATE core."user" SET "passwordHash" = NULL, "canImpersonate" = false, "canAccessFullAdminPanel" = false;
UPDATE core."applicationVariable" SET value = '';
UPDATE core."applicationRegistrationVariable" SET "encryptedValue" = '';
UPDATE core."applicationRegistration" SET "oAuthClientSecretHash" = NULL;
UPDATE core."application" SET "autoUpgrade" = false;
UPDATE core."mcpServer" SET "isActive" = false;
-- An agent can start by a timetable or by a change of a record.
UPDATE core."agent" SET triggers = '[]'::jsonb;
-- The address of a foreign database would carry its password.
UPDATE core."dataSource" SET url = NULL;
UPDATE core."logicFunction"
   SET "cronTriggerSettings" = NULL, "databaseEventTriggerSettings" = NULL, "httpRouteTriggerSettings" = NULL,
       "serverRouteTriggerSettings" = NULL, "toolTriggerSettings" = NULL, "workflowActionTriggerSettings" = NULL;
-- Without its triggers no workflow starts by itself; a key can stand in the text of a step (the headers of a web request).
UPDATE core."workflowVersion"
   SET steps = CASE WHEN concat(steps::text, triggers::text) ~* 'authorization|bearer|api.?key|token|secret|password' THEN '[]'::jsonb ELSE steps END,
       triggers = NULL;
UPDATE core."workspace"
   SET "displayName" = 'TEST - ESC Supplier', "inviteHash" = NULL, "isPublicInviteLinkEnabled" = false,
       "isPasswordAuthEnabled" = false, "isPasswordAuthBypassEnabled" = false, "isGoogleAuthEnabled" = false,
       "isGoogleAuthBypassEnabled" = false, "isMicrosoftAuthEnabled" = false, "isMicrosoftAuthBypassEnabled" = false,
       "customDomain" = NULL, "isCustomDomainEnabled" = false;

-- In the workspace's own schema: colleagues' mail, calendars and chats with the assistant are not supplier data, and a
-- campaign may not go on sending. The counts are printed, never a content.
DO $$
DECLARE place record; name text; gone bigint; found int := 0;
BEGIN
  FOR place IN SELECT table_schema AS s FROM information_schema.tables
                WHERE table_name = 'messageChannelMessageAssociation' AND table_schema LIKE 'workspace\_%' LOOP
    found := found + 1;
    -- The history of a supplier keeps the subject of a linked mail or meeting.
    EXECUTE format($q$DELETE FROM %I."timelineActivity" t
      WHERE t."timelineActivityTypeSnapshot"::text ~* 'message|calendarEvent' OR t."timelineActivityTypeId" IS NULL
         OR EXISTS (SELECT 1 FROM core."timelineActivityType" k WHERE k.id = t."timelineActivityTypeId" AND k.name ~* 'message|calendarEvent')
         OR EXISTS (SELECT 1 FROM core."objectMetadata" o WHERE o.id = t."linkedObjectMetadataId" AND o."nameSingular" ~* 'message|calendarEvent')$q$, place.s);
    GET DIAGNOSTICS gone = ROW_COUNT;
    RAISE NOTICE 'timelineActivity: % rows on mail or meetings removed', gone;
    FOREACH name IN ARRAY ARRAY['workflowRun', 'campaignDelivery', 'shortLink',
        'messageChannelMessageAssociationMessageFolder', 'messageChannelMessageAssociation', 'messageParticipant', 'messageThreadTarget',
        'message', 'messageThread', 'calendarChannelEventAssociation', 'calendarEventParticipant', 'calendarEventTarget', 'callRecording',
        'calendarEvent', 'agentMessageReaction', 'agentMessagePart', 'agentMessage', 'agentTurn', 'agentChatThreadParticipant',
        'agentChatThreadTarget', 'agentChatThread'] LOOP
      IF to_regclass(format('%I.%I', place.s, name)) IS NULL THEN RAISE EXCEPTION 'no table %.%', place.s, name; END IF;
      EXECUTE format('DELETE FROM %I.%I', place.s, name);
      GET DIAGNOSTICS gone = ROW_COUNT;
      RAISE NOTICE '%: % rows removed', name, gone;
    END LOOP;
    -- The link in a supplier's mail opens the real form; here it may open nothing.
    EXECUTE format($q$UPDATE %I."_supplierFormRecipient" SET "tokenHash" = encode(sha256(gen_random_uuid()::text::bytea), 'hex')
      WHERE "tokenHash" IS NOT NULL$q$, place.s);
  END LOOP;
  IF found = 0 THEN RAISE EXCEPTION 'no workspace schema found: is this a Twenty database?'; END IF;
END $$;

-- The proof: every line must say 0.
SELECT 'webhook' AS what, count(*) AS left_over FROM core."webhook"
UNION ALL SELECT 'members beside the three', count(*) FROM core."userWorkspace" w
  WHERE NOT EXISTS (SELECT 1 FROM core."user" u JOIN let_in ON let_in.mail = lower(u.email) WHERE u.id = w."userId")
UNION ALL SELECT 'missing of the three', 3 - count(DISTINCT "userId") FROM core."userWorkspace"
UNION ALL SELECT 'apiKey', count(*) FROM core."apiKey"
UNION ALL SELECT 'connectedAccount', count(*) FROM core."connectedAccount"
UNION ALL SELECT 'message channels', count(*) FROM core."messageChannel"
UNION ALL SELECT 'calendar channels', count(*) FROM core."calendarChannel"
UNION ALL SELECT 'OAuth clients', count(*) FROM core."connectionProviderOAuthClient"
UNION ALL SELECT 'OAuth permissions', count(*) FROM core."applicationAuthorization"
UNION ALL SELECT 'appToken', count(*) FROM core."appToken"
UNION ALL SELECT 'sessions', count(*) FROM core."userSession"
UNION ALL SELECT 'signing keys', count(*) FROM core."signingKey"
UNION ALL SELECT 'SSO provider', count(*) FROM core."workspaceSSOIdentityProvider"
UNION ALL SELECT 'password hashes', count(*) FROM core."user" WHERE "passwordHash" IS NOT NULL
UNION ALL SELECT 'may act as others', count(*) FROM core."user" WHERE "canImpersonate" OR "canAccessFullAdminPanel"
UNION ALL SELECT 'second factors', count(*) FROM core."twoFactorAuthenticationMethod"
UNION ALL SELECT 'waiting wake-ups', count(*) FROM core."pendingWakeUp"
UNION ALL SELECT 'registration values', count(*) FROM core."applicationRegistrationVariable" WHERE "encryptedValue" <> ''
UNION ALL SELECT 'stored settings', count(*) FROM core."keyValuePair" WHERE type::text = 'CONFIG_VARIABLE'
UNION ALL SELECT 'app values', count(*) FROM core."applicationVariable" WHERE value <> ''
UNION ALL SELECT 'personal app values', count(*) FROM core."userApplicationVariableValue"
UNION ALL SELECT 'active tool servers', count(*) FROM core."mcpServer" WHERE "isActive"
UNION ALL SELECT 'agent triggers', count(*) FROM core."agent" WHERE triggers <> '[]'::jsonb
UNION ALL SELECT 'foreign databases', count(*) FROM core."dataSource" WHERE url IS NOT NULL
UNION ALL SELECT 'workflow triggers', count(*) FROM core."workflowVersion" WHERE triggers IS NOT NULL
UNION ALL SELECT 'function triggers', count(*) FROM core."logicFunction"
  WHERE num_nonnulls("cronTriggerSettings", "databaseEventTriggerSettings", "httpRouteTriggerSettings",
                     "serverRouteTriggerSettings", "toolTriggerSettings", "workflowActionTriggerSettings") > 0;
