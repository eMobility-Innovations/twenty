// The pure part of "Confirm resupply": which selected products are confirmed, and with what.
// Kept free of React and the API client so it is unit-tested directly.

export type ResupplyCandidate = {
  id: string;
  resupply: string | null;
};

export type ResupplyConfirmationData = {
  resupplyConfirmedAt: string;
  resupplyConfirmedById: string;
  resupplyDue: boolean;
};

export type ResupplyConfirmationPlan = {
  confirmIds: string[];
  skippedIds: string[];
  data: ResupplyConfirmationData;
};

// A product whose resupply is empty has nothing to confirm: it is skipped, never stamped.
const hasResupply = (candidate: ResupplyCandidate) =>
  typeof candidate.resupply === 'string' && candidate.resupply.length > 0;

export const buildResupplyConfirmation = ({
  records,
  workspaceMemberId,
  now,
}: {
  records: ResupplyCandidate[];
  workspaceMemberId: string;
  now: Date;
}): ResupplyConfirmationPlan => {
  if (workspaceMemberId.length === 0) {
    throw new Error('Confirm resupply needs the current workspace member');
  }

  return {
    confirmIds: records.filter(hasResupply).map((record) => record.id),
    skippedIds: records.filter((record) => !hasResupply(record)).map((record) => record.id),
    data: {
      resupplyConfirmedAt: now.toISOString(),
      resupplyConfirmedById: workspaceMemberId,
      resupplyDue: false,
    },
  };
};

const products = (count: number) => `${count} product${count === 1 ? '' : 's'}`;

export const describeResupplyConfirmation = ({
  confirmedCount,
  skippedCount,
}: {
  confirmedCount: number;
  skippedCount: number;
}): string => {
  const confirmed = `Resupply confirmed for ${products(confirmedCount)}`;

  if (skippedCount === 0) {
    return confirmed;
  }

  return `${confirmed}; skipped ${products(skippedCount)} with no resupply value`;
};

// Splits ids into bounded batches so one bulk update never carries an unbounded filter.
export const chunk = <TItem>(items: TItem[], size: number): TItem[][] => {
  const batches: TItem[][] = [];

  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }

  return batches;
};
