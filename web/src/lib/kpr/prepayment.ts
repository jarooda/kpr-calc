import type { LoanInput, Prepayment, PrepaymentMode, Sen } from './types';

/** One prepayment on one month, after recurring ones are expanded. */
export type PrepaymentEvent = {
  month: number;
  amount: Sen;
  mode: PrepaymentMode;
  feePct: number;
};

/** Error messages (Bahasa Indonesia) for a list of prepayments; empty when valid. */
export function validatePrepayments(prepayments: Prepayment[], loan: Pick<LoanInput, 'tenorMonths'>): string[] {
  const errors: string[] = [];
  prepayments.forEach((p, i) => {
    const label = `Pelunasan ${i + 1}`;
    if (!Number.isInteger(p.month) || p.month < 1 || p.month > loan.tenorMonths) {
      errors.push(`${label}: bulan harus antara 1 dan ${loan.tenorMonths}.`);
    }
    if (!Number.isInteger(p.amount) || p.amount <= 0) {
      errors.push(`${label}: jumlah harus lebih dari 0.`);
    }
    const fee = p.feePct ?? 0;
    if (!Number.isFinite(fee) || fee < 0 || fee >= 1) {
      errors.push(`${label}: biaya harus antara 0% dan 100%.`);
    }
    if (p.recurring) {
      const { everyMonths, until } = p.recurring;
      if (!Number.isInteger(everyMonths) || everyMonths < 1) {
        errors.push(`${label}: interval berulang minimal 1 bulan.`);
      }
      if (until !== undefined && (!Number.isInteger(until) || until < p.month)) {
        errors.push(`${label}: bulan akhir harus ≥ bulan mulai.`);
      }
    }
  });
  if (errors.length > 0) return errors;

  const modes = new Map<number, PrepaymentMode>();
  for (const p of prepayments) {
    for (const month of prepaymentMonths(p, loan.tenorMonths)) {
      const seen = modes.get(month);
      if (seen && seen !== p.mode) {
        errors.push(`Bulan ke-${month}: dua pelunasan dengan mode berbeda di bulan yang sama.`);
        return errors;
      }
      modes.set(month, p.mode);
    }
  }
  return errors;
}

/** Months a (possibly recurring) prepayment falls on, within the tenor. */
export function prepaymentMonths(p: Prepayment, tenorMonths: number): number[] {
  const last = p.recurring ? Math.min(p.recurring.until ?? tenorMonths, tenorMonths) : p.month;
  const step = p.recurring?.everyMonths ?? 1;
  const months: number[] = [];
  for (let m = p.month; m <= last; m += step) months.push(m);
  return months;
}

/**
 * Expand recurring prepayments into one event per month (sorted by month).
 * Assumes valid input. Several prepayments in the same month are merged:
 * amounts add up, and the fee is computed per original prepayment, so the
 * merged event keeps an amount-weighted fee rate.
 */
export function expandPrepayments(prepayments: Prepayment[], tenorMonths: number): PrepaymentEvent[] {
  const byMonth = new Map<number, { amount: Sen; feeWeighted: number; mode: PrepaymentMode }>();
  for (const p of prepayments) {
    for (const m of prepaymentMonths(p, tenorMonths)) {
      const cur = byMonth.get(m) ?? { amount: 0, feeWeighted: 0, mode: p.mode };
      cur.amount += p.amount;
      cur.feeWeighted += p.amount * (p.feePct ?? 0);
      cur.mode = p.mode;
      byMonth.set(m, cur);
    }
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => a - b)
    .map(([month, v]) => ({ month, amount: v.amount, mode: v.mode, feePct: v.amount > 0 ? v.feeWeighted / v.amount : 0 }));
}
