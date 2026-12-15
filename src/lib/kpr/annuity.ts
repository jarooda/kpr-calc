import { monthlyRate, roundHalfUp } from './money';
import type { Sen } from './types';

/**
 * Annuity installment (angsuran) that pays off `balance` in `months`
 * at `annualRate`, rounded to whole sen:
 *   angsuran = sisaPokok × r / (1 − (1 + r)^−n),  r = annual / 12
 */
export function annuityPayment(balance: Sen, annualRate: number, months: number): Sen {
  if (!Number.isInteger(months) || months < 1) {
    throw new RangeError(`months must be an integer ≥ 1, got ${months}`);
  }
  if (balance <= 0) return 0;
  const r = monthlyRate(annualRate);
  if (r === 0) return roundHalfUp(balance / months);
  return roundHalfUp((balance * r) / (1 - Math.pow(1 + r, -months)));
}
