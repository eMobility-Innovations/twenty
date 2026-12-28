import { useEffect } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { useRecordId, updateProgress, enqueueSnackbar, unmountFrontComponent } from 'twenty-sdk/front-component';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { isDefined } from '../utils/is-defined';

const SendPostCardsEffect = () => {
  const recordId = useRecordId();

  useEffect(() => {
    const send = async () => {
      try {
        await updateProgress(0.1);
        const client = new CoreApiClient();

        let idsToSend: string[] = [];

        if (isDefined(recordId)) {
          idsToSend = [recordId];
        } else {
          const { postCards } = await client.query({
            postCards: {
              __args: {
                filter: { status: { eq: 'DRAFT' } },
              },
              edges: { node: { id: true } },
            },
          });

          idsToSend =
            postCards?.edges?.map(
              (edge: { node: { id: string; status: true } }) => edge.node.id,
            ) ?? [];
        }

        if (idsToSend.length === 0) {
          await updateProgress(1);
          await unmountFrontComponent();
          return;
        }

        await updateProgress(0.3);

        for (let i = 0; i < idsToSend.length; i++) {
          await client.mutation({
            updatePostCard: {
              __args: {
                id: idsToSend[i],
                data: { status: 'SENT' },
              },
              id: true,
            },
          });

          await updateProgress(0.3 + (0.7 * (i + 1)) / idsToSend.length);
        }

        const count = idsToSend.length;

        await enqueueSnackbar({
          message: `${count} postcard${count > 1 ? 's' : ''} sent`,
          variant: 'success',
        });

        await unmountFrontComponent();
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to send postcards';

        await enqueueSnackbar({ message, variant: 'error' });
        await unmountFrontComponent();
      }
    };

    send();
  }, [recordId]);

  return null;
};

export const SEND_POST_CARDS_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER =
  'a3b7c2d1-4e5f-4a8b-9c0d-1e2f3a4b5c6d';

export default defineFrontComponent({
  universalIdentifier: SEND_POST_CARDS_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  name: 'Send Post Cards',
  description: 'Sets postcard status to Sent',
  isHeadless: true,
  component: SendPostCardsEffect,
});
