import { makeWordByWordSearchFilter } from '@/esc-record-picker/utils/makeWordByWordSearchFilter';

const PERSON = ['name.firstName', 'name.lastName'];

const eitherName = (word: string) => ({
  or: [
    { name: { firstName: { ilike: `%${word}%` } } },
    { name: { lastName: { ilike: `%${word}%` } } },
  ],
});

describe('makeWordByWordSearchFilter', () => {
  it('finds a full name although no single field holds it', () => {
    expect(makeWordByWordSearchFilter(PERSON, 'ada example')).toEqual({
      and: [eitherName('ada'), eitherName('example')],
    });
  });

  it('keeps the upstream filter for a single word', () => {
    expect(makeWordByWordSearchFilter(PERSON, 'ada')).toEqual(
      eitherName('ada'),
    );
  });

  it('ignores extra spaces', () => {
    expect(makeWordByWordSearchFilter(PERSON, '  ada   example ')).toEqual(
      makeWordByWordSearchFilter(PERSON, 'ada example'),
    );
  });

  it('handles an object whose name is one field', () => {
    expect(makeWordByWordSearchFilter(['name'], 'blue shop')).toEqual({
      and: [{ name: { ilike: '%blue%' } }, { name: { ilike: '%shop%' } }],
    });
  });

  it.each(['', '   '])('does not filter on empty text (%j)', (text) => {
    expect(makeWordByWordSearchFilter(PERSON, text)).toBeUndefined();
  });
});
