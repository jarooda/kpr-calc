import { describe, expect, it } from 'vitest';
import {
  annuityPayment,
  buildSchedule,
  comparePrepayments,
  LoanValidationError,
  toSen,
  type LoanInput,
  type Refinance,
} from '../../src/lib/kpr';
import { expectConsistent, fixed, floating } from './helpers';

const RP = toSen;

/** The 15 th, 36/24/60/60 tiered loan. */
const loan: LoanInput = {
  principal: RP(500_000_000),
  tenorMonths: 180,
  segments: [fixed(36, 0.04), fixed(24, 0.06), fixed(60, 0.08), floating(60, 0.11)],
};

/** Take over after month 60: new bank 5% fixed 3 th then floating 10%, 10 th tenor (= remaining). */
const refi = (patch: Partial<Refinance> = {}): Refinance => ({
  month: 60,
  newTenorMonths: 120,
  segments: [fixed(36, 0.05), floating(84, 0.1)],
  oldPenaltyPct: 0.01,
  provisiPct: 0.01,
  otherCosts: RP(5_000_000),
  ...patch,
});

describe('refinance, costs paid in cash', () => {
  const base = buildSchedule(loan);
  const s = buildSchedule(loan, [], refi());
  const row = s.rows[59]!;
  const ev = row.refinance!;

  it('is consistent', () => expectConsistent(s));

  it('pays off the old balance and starts a new loan of the same amount', () => {
    expect(ev.oldBalance).toBe(base.rows[59]!.closingBalance);
    expect(ev.newPrincipal).toBe(ev.oldBalance);
    expect(row.closingBalance).toBe(ev.oldBalance);
  });

  it('charges 1% penalty, 1% provisi and Rp5 jt, paid in cash that month', () => {
    expect(ev.penalty).toBe(Math.round(ev.oldBalance * 0.01));
    expect(ev.provisi).toBe(Math.round(ev.oldBalance * 0.01));
    expect(ev.otherCosts).toBe(RP(5_000_000));
    expect(row.fee).toBe(ev.totalCosts);
    expect(row.totalOut).toBe(row.installment + ev.totalCosts);
    expect(s.totals.refinanceCosts).toBe(ev.totalCosts);
  });

  it('new loan runs months 61–180 with its own phases and re-annuitizes', () => {
    expect(s.payoffMonth).toBe(180);
    const newPhases = s.segments.filter((g) => g.loan === 'new');
    expect(newPhases.map((g) => [g.startMonth, g.endMonth, g.loanSegmentIndex, g.annualRate])).toEqual([
      [61, 96, 0, 0.05],
      [97, 180, 1, 0.1],
    ]);
    expect(s.rows[60]!.installment).toBe(annuityPayment(ev.newPrincipal, 0.05, 120));
    expect(s.rows[60]!.loan).toBe('new');
    expect(s.rows[59]!.loan).toBe('old');
  });

  it('old phases are clipped at the take over month', () => {
    expect(s.segments.filter((g) => g.loan === 'old').map((g) => [g.startMonth, g.endMonth])).toEqual([
      [1, 36],
      [37, 60],
    ]);
  });
});

describe('refinance, costs added to the new loan', () => {
  const s = buildSchedule(loan, [], refi({ financeCosts: true }));
  const row = s.rows[59]!;
  const ev = row.refinance!;

  it('is consistent', () => expectConsistent(s));
  it('new loan = balance + penalty + other costs + provisi on that', () => {
    const before = ev.oldBalance + ev.penalty + ev.otherCosts;
    expect(ev.provisi).toBe(Math.round(before * 0.01));
    expect(ev.newPrincipal).toBe(before + ev.provisi);
    expect(row.fee).toBe(0);
    expect(row.totalOut).toBe(row.installment);
  });
  it('costs more in total than paying them in cash (interest on the costs)', () => {
    const cash = buildSchedule(loan, [], refi());
    expect(s.totals.paid).toBeGreaterThan(cash.totals.paid);
  });
});

describe('cash down, new tenor and extra payments', () => {
  it('cash down lowers the new loan', () => {
    const s = buildSchedule(loan, [], refi({ cashDown: RP(50_000_000) }));
    expectConsistent(s);
    const ev = s.rows[59]!.refinance!;
    expect(ev.newPrincipal).toBe(ev.oldBalance - RP(50_000_000));
    expect(ev.provisi).toBe(Math.round(ev.newPrincipal * 0.01));
    expect(s.totals.cashDown).toBe(RP(50_000_000));
  });

  it('cash down ≥ balance pays the loan off at take over', () => {
    const s = buildSchedule(loan, [], refi({ cashDown: RP(1e9), oldPenaltyPct: 0, provisiPct: 0, otherCosts: 0 }));
    expectConsistent(s);
    expect(s.payoffMonth).toBe(60);
  });

  it('a longer new tenor ends later with lower installments', () => {
    const s = buildSchedule(loan, [], refi({ newTenorMonths: 180, segments: [fixed(36, 0.05), floating(144, 0.1)] }));
    expectConsistent(s);
    expect(s.payoffMonth).toBe(240);
    const same = buildSchedule(loan, [], refi());
    expect(s.rows[60]!.installment).toBeLessThan(same.rows[60]!.installment);
  });

  it('extra payments before and after the take over', () => {
    const s = buildSchedule(
      loan,
      [
        { month: 24, amount: RP(20_000_000), mode: 'reduce-tenor' },
        { month: 84, amount: RP(30_000_000), mode: 'reduce-tenor', feePct: 0.01 },
      ],
      refi(),
    );
    expectConsistent(s);
    expect(s.rows[23]!.prepayment).toBe(RP(20_000_000));
    expect(s.rows[83]!.prepayment).toBe(RP(30_000_000));
    expect(s.rows[83]!.loan).toBe('new');
    expect(s.payoffMonth).toBeLessThan(180);
    expect(s.totals.prepayFee).toBe(RP(300_000));
  });

  it('reduce-tenor before the take over does not change the new loan tenor', () => {
    const s = buildSchedule(loan, [{ month: 12, amount: RP(50_000_000), mode: 'reduce-tenor' }], refi());
    expectConsistent(s);
    expect(s.payoffMonth).toBe(180);
  });

  it('extra payment can run past the old tenor when the new tenor is longer', () => {
    const s = buildSchedule(
      loan,
      [{ month: 200, amount: RP(1_000_000), mode: 'reduce-installment' }],
      refi({ newTenorMonths: 180, segments: [fixed(180, 0.06)] }),
    );
    expectConsistent(s);
    expect(s.rows[199]!.prepayment).toBe(RP(1_000_000));
  });
});

describe('validation', () => {
  const bad = (r: Refinance) => () => buildSchedule(loan, [], r);
  it('rejects bad refinance input', () => {
    expect(bad(refi({ month: 0 }))).toThrow(LoanValidationError);
    expect(bad(refi({ month: 180 }))).toThrow(LoanValidationError);
    expect(bad(refi({ newTenorMonths: 100 }))).toThrow(/tenor baru/);
    expect(bad(refi({ segments: [] }))).toThrow(LoanValidationError);
    expect(bad(refi({ oldPenaltyPct: -0.1 }))).toThrow(/penalti/);
    expect(bad(refi({ otherCosts: -1 }))).toThrow(/biaya lain/);
  });
  it('rejects extra payments after the new loan ends', () => {
    expect(() => buildSchedule(loan, [{ month: 181, amount: 1, mode: 'reduce-tenor' }], refi())).toThrow(LoanValidationError);
  });
});

describe('comparePrepayments with refinance', () => {
  const cmp = comparePrepayments(loan, [{ name: 'Take over', prepayments: [], refinance: refi() }]);
  const r = cmp.scenarios[0]!;

  it('net saving = baseline paid − scenario paid = interest saved − costs', () => {
    expect(r.netSaving).toBe(cmp.baseline.totals.paid - r.schedule.totals.paid);
    expect(r.netSaving).toBe(r.interestSaved - r.totalFee);
    expect(r.netSaving).toBeGreaterThan(0); // 5%/10% beats 8%/11%
  });
  it('reports costs and the new installment', () => {
    expect(r.totalFee).toBe(r.schedule.totals.refinanceCosts);
    expect(r.prepayCashOut).toBe(r.schedule.totals.refinanceCosts);
    expect(r.installmentAfterRefinance).toBe(r.schedule.rows[60]!.installment);
    expect(r.installmentAfterFirstPrepay).toBeUndefined();
  });
});
