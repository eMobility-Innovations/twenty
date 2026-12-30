import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineFrontComponent } from 'twenty-sdk/define';
import {
  Command,
  enqueueSnackbar,
  useSelectedRecordIds,
  useSelectedRecordsFilter,
  useUserId,
} from 'twenty-sdk/front-component';

import { CONFIRM_RESUPPLY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import {
  buildResupplyConfirmation,
  chunk,
  describeResupplyConfirmation,
  type ResupplyCandidate,
} from 'src/utils/resupply-confirmation';

const PAGE_SIZE = 200;
const UPDATE_BATCH_SIZE = 100;

type Filter = Record<string, unknown>;

// The typed client generated from the live schema marks every connection optional.
type SupplierProductsPage = {
  supplierProducts?: {
    edges: { node: ResupplyCandidate }[];
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
};

type WorkspaceMembersPage = {
  workspaceMembers?: { edges: { node: { id: string } }[] };
};

// The command acts as the signed-in user, so the member is looked up from the user id.
const findWorkspaceMemberId = async (client: CoreApiClient, userId: string) => {
  const result: WorkspaceMembersPage = await client.query({
    workspaceMembers: {
      __args: { filter: { userId: { eq: userId } }, first: 1 },
      edges: { node: { id: true } },
    },
  });

  return result.workspaceMembers?.edges[0]?.node.id ?? null;
};

// Under "Select all" the ids are empty and only the filter describes the selection.
const readSelection = async (client: CoreApiClient, filter: Filter) => {
  const records: ResupplyCandidate[] = [];
  let after: string | null = null;

  do {
    const page: SupplierProductsPage = await client.query({
      supplierProducts: {
        __args: { filter, first: PAGE_SIZE, ...(after === null ? {} : { after }) },
        edges: { node: { id: true, resupply: true } },
        pageInfo: { hasNextPage: true, endCursor: true },
      },
    });

    const connection = page.supplierProducts;

    // A missing page is a failed read, never an empty selection.
    if (connection === undefined) {
      throw new Error('The CRM returned no supplier products page.');
    }

    records.push(...connection.edges.map((edge) => edge.node));
    after = connection.pageInfo.hasNextPage ? connection.pageInfo.endCursor : null;
  } while (after !== null);

  return records;
};

const confirmResupply = async ({
  userId,
  filter,
}: {
  userId: string | null;
  filter: Filter | null;
}) => {
  if (userId === null || filter === null) {
    await enqueueSnackbar({ message: 'Select the products to confirm first.', variant: 'info' });
    return;
  }

  const client = new CoreApiClient();
  const workspaceMemberId = await findWorkspaceMemberId(client, userId);

  if (workspaceMemberId === null) {
    await enqueueSnackbar({
      message: 'Could not find your workspace member; nothing was confirmed.',
      variant: 'error',
    });
    return;
  }

  const plan = buildResupplyConfirmation({
    records: await readSelection(client, filter),
    workspaceMemberId,
    now: new Date(),
  });

  for (const ids of chunk(plan.confirmIds, UPDATE_BATCH_SIZE)) {
    await client.mutation({
      updateSupplierProducts: {
        __args: { filter: { id: { in: ids } }, data: plan.data },
        id: true,
      },
    });
  }

  await enqueueSnackbar({
    message: describeResupplyConfirmation({
      confirmedCount: plan.confirmIds.length,
      skippedCount: plan.skippedIds.length,
    }),
    variant: plan.confirmIds.length > 0 ? 'success' : 'warning',
  });
};

const ConfirmResupply = () => {
  const userId = useUserId();
  const selectedRecordIds = useSelectedRecordIds();
  const selectedRecordsFilter = useSelectedRecordsFilter();
  const filter: Filter | null =
    (selectedRecordsFilter as Filter | null) ??
    (selectedRecordIds.length > 0 ? { id: { in: selectedRecordIds } } : null);

  const execute = async () => {
    try {
      await confirmResupply({ userId, filter });
    } catch {
      await enqueueSnackbar({
        message: 'Could not confirm resupply. Check the Resupply claims due view before retrying.',
        variant: 'error',
      });
    }
  };

  return <Command execute={execute} />;
};

export default defineFrontComponent({
  universalIdentifier: CONFIRM_RESUPPLY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  name: 'confirm-resupply',
  description:
    'Stamps resupplyConfirmedAt/By and clears resupplyDue on the selected supplier products that have a resupply value',
  isHeadless: true,
  component: ConfirmResupply,
});
