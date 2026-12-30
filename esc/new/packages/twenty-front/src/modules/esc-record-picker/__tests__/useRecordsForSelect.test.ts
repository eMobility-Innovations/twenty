import { renderHook } from '@testing-library/react';

import { makeWordByWordSearchFilter } from '@/esc-record-picker/utils/makeWordByWordSearchFilter';
import { useFindManyRecords } from '@/object-record/hooks/useFindManyRecords';
import { useRecordsForSelect } from '@/object-record/select/hooks/useRecordsForSelect';

jest.mock('@/object-record/hooks/useFindManyRecords', () => ({
  useFindManyRecords: jest.fn(() => ({ loading: false, records: [] })),
}));
jest.mock('@/object-metadata/hooks/useGetObjectOrderByField', () => ({
  useGetObjectOrderByField: () => ({ getObjectOrderByField: () => [] }),
}));
jest.mock('@/object-metadata/hooks/useMapToObjectRecordIdentifier', () => ({
  useMapToObjectRecordIdentifier: () => ({
    mapToObjectRecordIdentifier: (record: unknown) => record,
  }),
}));

// Fails when a fresh upstream copy of the hook replaces the overlay: upstream looks for
// the whole typed text inside one field, so a full name finds nobody.
describe('useRecordsForSelect with the ESC overlay', () => {
  it('searches people word by word', () => {
    renderHook(() =>
      useRecordsForSelect({
        searchFilterText: 'ada example',
        selectedIds: [],
        objectNameSingular: 'person',
        allowRequestsToTwentyIcons: false,
      }),
    );

    expect(useFindManyRecords).toHaveBeenCalledWith(
      expect.objectContaining({
        filter: makeWordByWordSearchFilter(
          ['name.firstName', 'name.lastName'],
          'ada example',
        ),
      }),
    );
  });
});
