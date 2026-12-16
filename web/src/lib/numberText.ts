/** Enough for Rp9,9 triliun; keeps amounts exact when stored in sen. */
const MAX_INTEGER_DIGITS = 13;

/** Can this typed character appear in the field? Integers take digits only, decimals also one comma (or dot). */
export function isAllowedChar(ch: string, decimals: number): boolean {
  return /^\d$/.test(ch) || (decimals > 0 && /^[.,]$/.test(ch));
}

/**
 * Clean typed or pasted text to digits, plus a decimal comma when `decimals` > 0.
 * Understands "Rp1.500.000,50", "1,500,000.00" and "6.99%".
 */
export function cleanNumberText(text: string, decimals: number): string {
  let t = text.replace(/[^\d.,]/g, '');
  const lastDot = t.lastIndexOf('.');
  const lastComma = t.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    // Both present: the last one is the decimal mark.
    t = lastComma > lastDot ? t.replace(/\./g, '') : t.replace(/,/g, '').replace('.', ',');
  } else if (decimals > 0) {
    t = t.replace(/\./g, ',');
  } else {
    // Dots are thousands separators; so are commas in "1,500" or "1,500,000".
    t = t.replace(/\./g, '');
    if (/^\d{1,3}(,\d{3})+$/.test(t)) t = t.replace(/,/g, '');
  }
  const [whole = '', ...rest] = t.split(',');
  const int = whole.slice(0, MAX_INTEGER_DIGITS);
  return decimals > 0 && rest.length > 0 ? `${int},${rest.join('').slice(0, decimals)}` : int;
}

/** Cleaned text to a number; NaN when empty. */
export function parseCleanNumber(text: string): number {
  return /\d/.test(text) ? Number(text.replace(',', '.')) : NaN;
}
