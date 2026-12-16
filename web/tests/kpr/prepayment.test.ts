import { describe, expect, it } from 'vitest';
import {
  annuityPayment,
  buildSchedule,
  comparePrepayments,
  expandPrepayments,
  LoanValidationError,
  shortestTenor,
  toSen,
  type LoanInput,
  type Prepayment,
} from '../../src/lib/kpr';
import { expectConsistent, fixed, floating } from './helpers';

const RP = toSen;

const fixedLoan: LoanInput = { principal: RP(500_000_000), tenorMonths: 180, segments: [fixed(180, 0.08)] };

/** The 15 th, 36/24/60/60 tiered loan. */
const tieredLoan: LoanInput = {
  principal: RP(500_000_000),
  tenorMonths: 180,
  segments: [fixed(36, 0.04), fixed(24, 0.06), fixed(60, 0.08), floating(60, 0.11)],
};

const prepay = (month: number, amount: number, mode: Prepayment['mode'], feePct = 0): Prepayment => ({
  month,
  amount: RP(amount),
  mode,
  feePct,
});

describe('fee is paid on top of the prepayment', () => {
  const base = buildSchedule(fixedLoan);
  const s = buildSchedule(fixedLoan, [prepay(36, 100_000_000, 'reduce-installment', 0.02)]);
  const row = s.rows[35]!;

  it('Rp100 jt + 2% → Rp102 jt out, Rp100 jt off sisa pokok', () => {
    expect(row.prepayment).toBe(RP(100_000_000));
    expect(row.fee).toBe(RP(2_000_000));
    expect(row.totalOut).toBe(row.installment + RP(102_000_000));
    expect(row.closingBalance).toBe(base.rows[35]!.closingBalance - RP(100_000_000));
    expect(s.totals.fee).toBe(RP(2_000_000));
    expect(s.totals.prepaid).toBe(RP(100_000_000));
  });
  it('the regular installment that month is unchanged', () => {
    expect(row.installment).toBe(base.rows[35]!.installment);
  });
  it('is consistent', () => expectConsistent(s));
  it('fee defaults to 0', () => {
    const noFee = buildSchedule(fixedLoan, [{ month: 36, amount: RP(1_000_000), mode: 'reduce-tenor' }]);
    expect(noFee.totals.fee).toBe(0);
  });
});

describe('Kurangi angsuran (reduce installment)', () => {
  const base = buildSchedule(fixedLoan);
  const s = buildSchedule(fixedLoan, [prepay(36, 100_000_000, 'reduce-installment')]);

  it('keeps the loan end at 180', () => expect(s.payoffMonth).toBe(180));
  it('recalculates a lower installment over the same remaining months', () => {
    const after = s.rows[36]!;
    expect(after.installment).toBe(annuityPayment(s.rows[35]!.closingBalance, 0.08, 144));
    expect(after.installment).toBeLessThan(base.rows[36]!.installment);
  });
  it('is consistent', () => expectConsistent(s));
});

describe('Percepat tenor (reduce tenor)', () => {
  const base = buildSchedule(fixedLoan);
  const s = buildSchedule(fixedLoan, [prepay(36, 100_000_000, 'reduce-tenor')]);
  const balance36 = s.rows[35]!.closingBalance;
  const n = s.payoffMonth - 36;

  it('ends earlier with an installment no higher than before', () => {
    expect(s.payoffMonth).toBeLessThan(180);
    expect(s.rows[36]!.installment).toBeLessThanOrEqual(base.rows[36]!.installment);
  });
  it('picks the shortest whole-month tenor that fits the old installment', () => {
    const old = base.rows[35]!.installment;
    expect(annuityPayment(balance36, 0.08, n)).toBeLessThanOrEqual(old);
    expect(annuityPayment(balance36, 0.08, n - 1)).toBeGreaterThan(old);
  });
  it('saves more interest than reduce-installment for the same amount', () => {
    const ri = buildSchedule(fixedLoan, [prepay(36, 100_000_000, 'reduce-installment')]);
    expect(s.totals.interest).toBeLessThan(ri.totals.interest);
    expect(ri.totals.interest).toBeLessThan(base.totals.interest);
  });
  it('is consistent', () => expectConsistent(s));
});

describe('reduce tenor on the tiered loan (36/24/60/60)', () => {
  const s = buildSchedule(tieredLoan, [prepay(37, 100_000_000, 'reduce-tenor', 0.02)]);

  it('is consistent', () => expectConsistent(s));
  it('later rate changes re-annuitize toward the new, shorter end', () => {
    expect(s.payoffMonth).toBeLessThan(180);
    const row61 = s.rows[60]!;
    expect(row61.annualRate).toBe(0.08);
    expect(row61.installment).toBe(annuityPayment(s.rows[59]!.closingBalance, 0.08, s.payoffMonth - 60));
  });
  it('skips segments the loan never reaches', () => {
    const big = buildSchedule(tieredLoan, [prepay(37, 380_000_000, 'reduce-tenor')]);
    expectConsistent(big);
    expect(big.payoffMonth).toBeLessThanOrEqual(120);
    expect(big.segments.every((g) => g.kind === 'fixed')).toBe(true);
  });
  it('prepayment on the last month of a phase uses the next phase rate', () => {
    const atBoundary = buildSchedule(tieredLoan, [prepay(36, 50_000_000, 'reduce-installment')]);
    expectConsistent(atBoundary);
    expect(atBoundary.rows[36]!.installment).toBe(annuityPayment(atBoundary.rows[35]!.closingBalance, 0.06, 144));
  });
});

describe('pelunasan penuh (full payoff)', () => {
  const s = buildSchedule(fixedLoan, [prepay(24, 1_000_000_000, 'reduce-tenor', 0.02)]);
  const row = s.rows[23]!;

  it('clamps the amount to the balance and closes the loan that month', () => {
    expect(s.payoffMonth).toBe(24);
    expect(row.closingBalance).toBe(0);
    expect(row.prepayment).toBe(row.openingBalance - row.principal);
    expect(row.fee).toBe(Math.round(row.prepayment * 0.02));
  });
  it('is consistent', () => expectConsistent(s));
});

describe('recurring prepayments', () => {
  it('every 12 months from month 12 until month 60', () => {
    const s = buildSchedule(tieredLoan, [
      { month: 12, amount: RP(10_000_000), mode: 'reduce-tenor', recurring: { everyMonths: 12, until: 60 } },
    ]);
    expectConsistent(s);
    expect(s.rows.filter((r) => r.prepayment > 0).map((r) => r.month)).toEqual([12, 24, 36, 48, 60]);
    expect(s.totals.prepaid).toBe(RP(50_000_000));
  });
  it('without until, stops when the loan is paid off', () => {
    const s = buildSchedule(fixedLoan, [
      { month: 1, amount: RP(20_000_000), mode: 'reduce-tenor', recurring: { everyMonths: 1 } },
    ]);
    expectConsistent(s);
    expect(s.payoffMonth).toBeLessThan(30);
  });
  it('expands and merges same-month prepayments', () => {
    const events = expandPrepayments(
      [
        { month: 12, amount: 100, mode: 'reduce-tenor', recurring: { everyMonths: 12, until: 36 } },
        { month: 24, amount: 300, mode: 'reduce-tenor', feePct: 0.02 },
      ],
      180,
    );
    expect(events.map((e) => [e.month, e.amount])).toEqual([
      [12, 100],
      [24, 400],
      [36, 100],
    ]);
    expect(events[1]!.feePct).toBeCloseTo(0.015); // (100×0% + 300×2%) / 400
  });
});

describe('validation', () => {
  const bad = (p: Prepayment[]) => () => buildSchedule(fixedLoan, p);
  it('rejects bad month, amount, fee and recurring', () => {
    expect(bad([prepay(0, 1, 'reduce-tenor')])).toThrow(LoanValidationError);
    expect(bad([prepay(181, 1, 'reduce-tenor')])).toThrow(LoanValidationError);
    expect(bad([{ month: 5, amount: 0, mode: 'reduce-tenor' }])).toThrow(LoanValidationError);
    expect(bad([prepay(5, 1, 'reduce-tenor', 1.5)])).toThrow(LoanValidationError);
    expect(bad([{ ...prepay(5, 1, 'reduce-tenor'), recurring: { everyMonths: 0 } }])).toThrow(LoanValidationError);
    expect(bad([{ ...prepay(5, 1, 'reduce-tenor'), recurring: { everyMonths: 1, until: 3 } }])).toThrow(
      LoanValidationError,
    );
  });
  it('rejects two modes in the same month', () => {
    expect(bad([prepay(12, 1, 'reduce-tenor'), prepay(12, 1, 'reduce-installment')])).toThrow(/mode berbeda/);
  });
});

describe('shortestTenor', () => {
  it('matches a linear search', () => {
    const balance = RP(250_000_000);
    const inst = annuityPayment(balance, 0.09, 100) + 12345;
    let linear = 1;
    while (annuityPayment(balance, 0.09, linear) > inst) linear++;
    expect(shortestTenor(balance, 0.09, inst, 200)).toBe(linear);
  });
});

describe('comparePrepayments', () => {
  const cmp = comparePrepayments(tieredLoan, [
    { name: 'A', prepayments: [prepay(37, 100_000_000, 'reduce-installment', 0.02)] },
    { name: 'B', prepayments: [prepay(37, 100_000_000, 'reduce-tenor', 0.02)] },
  ]);
  const [a, b] = cmp.scenarios as [(typeof cmp.scenarios)[0], (typeof cmp.scenarios)[0]];

  it('baseline has no prepayments', () => {
    expect(cmp.baseline.totals.prepaid).toBe(0);
    expect(cmp.baseline.payoffMonth).toBe(180);
  });
  it('reports cash out, savings and new tenor', () => {
    for (const r of [a, b]) {
      expect(r.prepayCashOut).toBe(RP(102_000_000));
      expect(r.totalFee).toBe(RP(2_000_000));
      expect(r.interestSaved).toBe(cmp.baseline.totals.interest - r.totalInterest);
      expect(r.netSaving).toBe(r.interestSaved - RP(2_000_000));
      expect(r.monthsSaved).toBe(180 - r.payoffMonth);
    }
    expect(a.monthsSaved).toBe(0);
    expect(b.monthsSaved).toBeGreaterThan(0);
    expect(b.interestSaved).toBeGreaterThan(a.interestSaved);
    expect(a.installmentAfterFirstPrepay).toBe(a.schedule.rows[37]!.installment);
    expect(a.installmentAfterFirstPrepay!).toBeLessThan(cmp.baseline.rows[37]!.installment);
  });
});
