import { describe, expect, it } from 'vitest';
import {
  annuityPayment,
  buildSchedule,
  lookupMonth,
  LoanValidationError,
  monthlyInterest,
  toSen,
  type LoanInput,
} from '../../src/lib/kpr';
import { expectConsistent, fixed, floating } from './helpers';

describe('Fixed penuh', () => {
  const s = buildSchedule({ principal: toSen(500_000_000), tenorMonths: 240, segments: [fixed(240, 0.1)] });

  it('pays Rp4.825.108,23 every month except a small last-month adjustment', () => {
    expect(s.rows.slice(0, -1).every((r) => r.installment === 482_510_823)).toBe(true);
    expect(Math.abs(s.rows.at(-1)!.installment - 482_510_823)).toBeLessThan(1000); // < Rp10
  });
  it('is consistent', () => expectConsistent(s));
  it('first month interest = 500 jt × 10% / 12', () => {
    expect(s.rows[0]!.interest).toBe(toSen(4_166_666.67));
  });
});

describe('Fixed + Floating', () => {
  const s = buildSchedule({
    principal: toSen(800_000_000),
    tenorMonths: 240,
    segments: [fixed(36, 0.05), floating(204, 0.11)],
  });
  it('is consistent', () => expectConsistent(s));
  it('re-annuitizes when floating starts', () => {
    const after36 = s.rows[35]!.closingBalance;
    expect(s.rows[36]!.installment).toBe(annuityPayment(after36, 0.11, 204));
    expect(s.rows[36]!.installment).toBeGreaterThan(s.rows[35]!.installment);
    expect(s.rows[36]!.kind).toBe('floating');
  });
});

describe('Berjenjang + Floating: 15 th, 36 bln 4% / 24 bln 6% / 60 bln 8% / 60 bln floating 11%', () => {
  const input: LoanInput = {
    principal: toSen(500_000_000),
    tenorMonths: 180,
    segments: [fixed(36, 0.04), fixed(24, 0.06), fixed(60, 0.08), floating(60, 0.11)],
  };
  const s = buildSchedule(input);

  it('is consistent', () => expectConsistent(s));

  it('has the right phase ranges', () => {
    expect(s.segments.map((g) => [g.startMonth, g.endMonth])).toEqual([
      [1, 36],
      [37, 60],
      [61, 120],
      [121, 180],
    ]);
  });

  it('re-annuitizes at months 37, 61 and 121 over the remaining full tenor', () => {
    expect(s.rows[0]!.installment).toBe(annuityPayment(input.principal, 0.04, 180));
    expect(s.rows[36]!.installment).toBe(annuityPayment(s.rows[35]!.closingBalance, 0.06, 144));
    expect(s.rows[60]!.installment).toBe(annuityPayment(s.rows[59]!.closingBalance, 0.08, 120));
    expect(s.rows[120]!.installment).toBe(annuityPayment(s.rows[119]!.closingBalance, 0.11, 60));
    // Installment is constant within a phase.
    expect(new Set(s.rows.slice(36, 60).map((r) => r.installment)).size).toBe(1);
  });

  it('Cek bulan 38: sisa pokok after month 38 and the month-39 payment', () => {
    const { after, next } = lookupMonth(s, 38);
    expect(after!.month).toBe(38);
    expect(next!.month).toBe(39);
    expect(next!.segmentIndex).toBe(1);
    expect(next!.annualRate).toBe(0.06);
    expect(next!.openingBalance).toBe(after!.closingBalance);
    expect(next!.interest).toBe(monthlyInterest(after!.closingBalance, 0.06));
    expect(next!.installment).toBe(next!.principal + next!.interest);
    expect(after!.cumPaid).toBe(s.rows.slice(0, 38).reduce((a, r) => a + r.installment, 0));
  });

  it('lookup edges: month 0 and last month', () => {
    expect(lookupMonth(s, 0)).toEqual({ after: undefined, next: s.rows[0] });
    expect(lookupMonth(s, 180).next).toBeUndefined();
    expect(() => lookupMonth(s, 181)).toThrow(RangeError);
  });
});

describe('other tier shapes', () => {
  it('decreasing rates', () => {
    expectConsistent(
      buildSchedule({ principal: toSen(300_000_000), tenorMonths: 120, segments: [fixed(24, 0.09), fixed(96, 0.05)] }),
    );
  });

  it('many 1-month tiers then a long tier', () => {
    const segments = [...Array.from({ length: 12 }, (_, i) => fixed(1, 0.03 + i * 0.005)), floating(168, 0.12)];
    const s = buildSchedule({ principal: toSen(1_250_000_000), tenorMonths: 180, segments });
    expectConsistent(s);
    expect(s.segments).toHaveLength(13);
  });

  it('0% promo tier', () => {
    expectConsistent(
      buildSchedule({ principal: toSen(200_000_000), tenorMonths: 60, segments: [fixed(12, 0), fixed(48, 0.07)] }),
    );
  });

  it('1-month tenor and odd principal with sen', () => {
    const s = buildSchedule({ principal: toSen(1_000_000.55), tenorMonths: 1, segments: [fixed(1, 0.1)] });
    expectConsistent(s);
  });
});

describe('validation', () => {
  it('rejects segments that do not add up to the tenor', () => {
    expect(() =>
      buildSchedule({ principal: toSen(1e8), tenorMonths: 180, segments: [fixed(36, 0.04), floating(100, 0.1)] }),
    ).toThrow(LoanValidationError);
  });
  it('rejects bad values', () => {
    try {
      buildSchedule({ principal: 0, tenorMonths: 12, segments: [fixed(0, -0.1), fixed(12, 0.1)] });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(LoanValidationError);
      expect((e as LoanValidationError).errors.length).toBeGreaterThanOrEqual(3);
    }
  });
});
