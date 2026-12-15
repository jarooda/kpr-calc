import type { Sen } from './types';

/**
 * Round half up (away from zero for negatives) to an integer.
 * `toPrecision(15)` first strips binary floating-point noise such as
 * 2.4999999999997 that should really be 2.5.
 */
export function roundHalfUp(x: number): number {
  const clean = Number(x.toPrecision(15));
  return clean >= 0 ? Math.floor(clean + 0.5) : -Math.floor(-clean + 0.5);
}

/** Rupiah (may have up to 2 decimals) → integer sen. */
export function toSen(rupiah: number): Sen {
  return roundHalfUp(rupiah * 100);
}

/** Integer sen → rupiah number (for display or input fields). */
export function fromSen(sen: Sen): number {
  return sen / 100;
}

/** Monthly rate from an annual decimal rate. */
export function monthlyRate(annualRate: number): number {
  return annualRate / 12;
}

/** Interest for one month on a balance, rounded to whole sen. */
export function monthlyInterest(balance: Sen, annualRate: number): Sen {
  return roundHalfUp(balance * monthlyRate(annualRate));
}
