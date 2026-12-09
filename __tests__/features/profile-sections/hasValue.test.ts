import {
  hasBoolean,
  hasNumber,
  hasText,
  labelWithYear,
} from '@/features/profile-sections/hasValue';

describe('hasText', () => {
  it.each([[null], [undefined], [''], ['   ']])('given %p, then it is no value', (v) => {
    expect(hasText(v as string | null | undefined)).toBe(false);
  });
  it('given text, then it is a value', () => {
    expect(hasText('Sunni')).toBe(true);
  });
});

describe('hasNumber', () => {
  it('given null, undefined or NaN, then it is no value', () => {
    expect(hasNumber(null)).toBe(false);
    expect(hasNumber(undefined)).toBe(false);
    expect(hasNumber(Number.NaN)).toBe(false);
  });
  it('given 0, then it is a value', () => {
    expect(hasNumber(0)).toBe(true);
  });
});

describe('hasBoolean', () => {
  it('given false, then it is a value; null/undefined are not', () => {
    expect(hasBoolean(false)).toBe(true);
    expect(hasBoolean(true)).toBe(true);
    expect(hasBoolean(null)).toBe(false);
    expect(hasBoolean(undefined)).toBe(false);
  });
});

describe('labelWithYear', () => {
  it('given label and year, then appends the year', () => {
    expect(labelWithYear('BSc', 2019)).toBe('BSc (2019)');
  });
  it.each([[null], [undefined]])('given year %p, then returns the bare label', (year) => {
    expect(labelWithYear('BSc', year as null | undefined)).toBe('BSc');
  });
  it.each([[null], [undefined], [''], ['  ']])('given label %p, then returns null', (label) => {
    expect(labelWithYear(label as string | null | undefined, 2019)).toBeNull();
  });
});
