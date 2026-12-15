import { expect } from 'vitest';
import { monthlyInterest, type RateSegment, type Schedule } from '../../src/lib/kpr';

export const fixed = (months: number, annualRate: number): RateSegment => ({ months, annualRate, kind: 'fixed' });
export const floating = (months: number, annualRate: number): RateSegment => ({ months, annualRate, kind: 'floating' });

/** Invariants every schedule must satisfy, with or without prepayments. */
export function expectConsistent(s: Schedule) {
  const { rows, input } = s;
  expect(rows).toHaveLength(s.payoffMonth);
  expect(rows.at(-1)!.closingBalance).toBe(0);
  const refi = rows.find((r) => r.refinance)?.refinance;
  const financedCosts = refi?.financed ? refi.totalCosts : 0;
  expect(s.totals.principal).toBe(input.principal + financedCosts);
  expect(s.totals.paid).toBe(s.totals.principal + s.totals.interest + s.totals.fee);
  expect(s.totals.paid).toBe(input.principal + s.totals.interest + s.totals.prepayFee + s.totals.refinanceCosts);

  let prevClosing = input.principal;
  let cumPaid = 0;
  for (const r of rows) {
    expect(Number.isInteger(r.installment)).toBe(true);
    expect(r.openingBalance).toBe(prevClosing);
    expect(r.interest).toBe(monthlyInterest(r.openingBalance, r.annualRate));
    expect(r.installment).toBe(r.principal + r.interest);
    if (r.refinance) {
      expect(r.refinance.oldBalance).toBe(r.openingBalance - r.principal - r.prepayment);
      expect(r.closingBalance).toBe(r.refinance.newPrincipal);
    } else {
      expect(r.closingBalance).toBe(r.openingBalance - r.principal - r.prepayment);
    }
    expect(r.closingBalance).toBeGreaterThanOrEqual(0);
    expect(r.totalOut).toBe(r.installment + r.prepayment + r.fee + (r.refinance?.cashDown ?? 0));
    cumPaid += r.totalOut;
    expect(r.cumPaid).toBe(cumPaid);
    expect(r.cumPaid).toBe(r.cumPrincipal + r.cumInterest + r.cumFee);
    prevClosing = r.closingBalance;
  }

  // Phase subtotals add up to the grand total.
  const sum = (k: 'totalPaid' | 'totalPrincipal' | 'totalInterest' | 'totalFee' | 'totalPrepaid') =>
    s.segments.reduce((a, g) => a + g[k], 0);
  expect(sum('totalPaid')).toBe(s.totals.paid);
  expect(sum('totalPrincipal')).toBe(s.totals.principal);
  expect(sum('totalInterest')).toBe(s.totals.interest);
  expect(sum('totalFee')).toBe(s.totals.fee);
  expect(sum('totalPrepaid')).toBe(s.totals.prepaid);
  expect(s.segments.reduce((a, g) => a + g.months, 0)).toBe(rows.length);
}
