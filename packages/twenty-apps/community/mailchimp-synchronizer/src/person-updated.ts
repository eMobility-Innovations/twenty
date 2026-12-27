import { defineLogicFunction } from 'twenty-sdk/define';

import { main } from './index';

export default defineLogicFunction({
  universalIdentifier: '657ece26-4478-4408-a257-4e9e16cce279',
  name: 'mailchimp-synchronizer-person-updated',
  handler: main,
  databaseEventTriggerSettings: { eventName: 'person.updated' },
});
