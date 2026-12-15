import { describe, expect, it } from 'vitest';
import { cleanNumberText, isAllowedChar, parseCleanNumber } from '../src/lib/numberText';

describe('number field text', () => {
  it.each([
    ['12abc', '12'],
    ['-5', '5'],
    ['1e5', '15'],
    ['abc', ''],
    ['1.500.000', '1500000'],
    ['Rp1.500.000,50', '1500000'],
    ['1,500,000', '1500000'],
    ['1,500,000.00', '1500000'],
    ['1.50', '150'], // "1.500" after deleting one digit
    ['9'.repeat(20), '9'.repeat(13)],
  ])('integer %s → %s', (raw, out) => expect(cleanNumberText(raw, 0)).toBe(out));

  it.each([
    ['6,99', '6,99'],
    ['6.99%', '6,99'],
    ['6,', '6,'],
    [',5', ',5'],
    ['6,9,9', '6,99'],
    ['6,123456', '6,123'],
    ['6x,5y', '6,5'],
  ])('decimal %s → %s', (raw, out) => expect(cleanNumberText(raw, 3)).toBe(out));

  it('parses cleaned text', () => {
    expect(parseCleanNumber('6,99')).toBe(6.99);
    expect(parseCleanNumber('6,')).toBe(6);
    expect(parseCleanNumber(',5')).toBe(0.5);
    expect(parseCleanNumber('')).toBeNaN();
    expect(parseCleanNumber(',')).toBeNaN();
  });

  it('allows digits, and a decimal mark only in decimal fields', () => {
    expect(['5', ',', '.', '-', 'e', ' '].map((c) => isAllowedChar(c, 0))).toEqual([true, false, false, false, false, false]);
    expect(['5', ',', '.', '-', 'e', ' '].map((c) => isAllowedChar(c, 2))).toEqual([true, true, true, false, false, false]);
  });
});
