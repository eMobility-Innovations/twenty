import { type RecordGqlOperationFilter } from 'twenty-shared/types';

import { makeAndFilterVariables } from '@/object-record/utils/makeAndFilterVariables';
import { makeOrFilterVariables } from '@/object-record/utils/makeOrFilterVariables';

const makeFieldFilter = (
  fieldName: string,
  word: string,
): RecordGqlOperationFilter => {
  const [parentFieldName, subFieldName] = fieldName.split('.');
  const condition = { ilike: `%${word}%` };

  return subFieldName
    ? { [parentFieldName]: { [subFieldName]: condition } }
    : { [parentFieldName]: condition };
};

// A person's name is stored in two fields, so "Ada Example" is in neither of them.
// Every typed word has to be found, each in whichever field holds it.
export const makeWordByWordSearchFilter = (
  fieldNames: string[],
  searchText: string,
): RecordGqlOperationFilter | undefined =>
  makeAndFilterVariables(
    searchText
      .split(/\s+/)
      .filter((word) => word !== '')
      .map((word) =>
        makeOrFilterVariables(
          fieldNames.map((fieldName) => makeFieldFilter(fieldName, word)),
        ),
      ),
  );
