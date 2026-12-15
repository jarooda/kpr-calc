import { describe, expect, it } from 'vitest';
import { buildSchedule, formatCalendarMonth, paymentMonthAt, rowsToCsv, startingMonth, toSen, yearlyTotals } from '../../src/lib/kpr';
import { fixed, floating } from './helpers';

const s = buildSchedule({
  principal: toSen(500_000_000),
  tenorMonths: 180,
  segments: [fixed(36, 0.04), fixed(24, 0.06), fixed(60, 0.08), floating(60, 0.11)],
});

describe('paymentMonthAt', () => {
  const at = (startYm: string | undefined, y: number, m: number, d: number) => paymentMonthAt(startYm, new Date(y, m - 1, d));
  it('counts the start month as month 1, on any day of it', () => {
    expect(at('2026-12', 2026, 12, 1)).toBe(1);
    expect(at('2026-12', 2026, 12, 31)).toBe(1);
    expect(at('2026-01', 2026, 12, 15)).toBe(12);
    expect(at('2023-11', 2026, 12, 15)).toBe(38);
  });
  it('is 0 or less before the first payment', () => {
    expect(at('2027-01', 2026, 12, 15)).toBe(0);
    expect(at('2027-06', 2026, 12, 15)).toBe(-5);
  });
  it('matches formatCalendarMonth', () => {
    expect(formatCalendarMonth('2023-11', at('2023-11', 2026, 12, 15)!)).toBe('Des 2026');
  });
  it('is undefined without a start month', () => {
    expect(at('', 2026, 12, 15)).toBeUndefined();
    expect(at(undefined, 2026, 12, 15)).toBeUndefined();
  });
});

describe('startingMonth', () => {
  const today = new Date(2026, 11, 15);
  it('is the current payment month while the loan runs', () => {
    expect(startingMonth('2023-11', today, 180)).toBe(38);
  });
  it('is 1 without a start month or before the first payment', () => {
    expect(startingMonth('', today, 180)).toBe(1);
    expect(startingMonth('2027-06', today, 180)).toBe(1);
  });
  it('is the last month once the loan is paid off', () => {
    expect(startingMonth('2005-01', today, 180)).toBe(180);
  });
});

describe('formatCalendarMonth', () => {
  it('counts from the first payment month', () => {
    expect(formatCalendarMonth('2026-01', 1)).toBe('Jan 2026');
    expect(formatCalendarMonth('2026-01', 39)).toBe('Mar 2029');
    expect(formatCalendarMonth('2026-11', 3)).toBe('Jan 2027');
    expect(formatCalendarMonth('2026-08', 1)).toBe('Agu 2026');
  });
  it('returns undefined without a start month', () => {
    expect(formatCalendarMonth('', 5)).toBeUndefined();
    expect(formatCalendarMonth(undefined, 5)).toBeUndefined();
  });
});

describe('yearlyTotals', () => {
  it('splits 180 months into 15 years that add up', () => {
    const y = yearlyTotals(s);
    expect(y).toHaveLength(15);
    expect(y.reduce((a, r) => a + r.principal, 0)).toBe(s.totals.principal);
    expect(y.reduce((a, r) => a + r.interest, 0)).toBe(s.totals.interest);
    expect(y[0]!.interest).toBe(s.rows.slice(0, 12).reduce((a, r) => a + r.interest, 0));
  });
  it('handles a partial last year after early payoff', () => {
    const p = buildSchedule(s.input, [{ month: 30, amount: toSen(1e9), mode: 'reduce-tenor' }]);
    const y = yearlyTotals(p);
    expect(y).toHaveLength(3);
    expect(y[2]!.prepaid).toBeGreaterThan(0);
  });
});

describe('rowsToCsv', () => {
  it('uses ; separators, comma decimals and a BOM', () => {
    const csv = rowsToCsv(s.rows.slice(36, 39), { segmentLabel: () => 'Jenjang 2' });
    const lines = csv.replace('\uFEFF', '').trim().split('\r\n');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe(
      'Bulan ke-;Jenjang;Bunga per tahun (%);Angsuran;Pokok;Bunga;Sisa pokok;Total dibayar;Total pokok dibayar;Total bunga dibayar',
    );
    expect(lines[3]!.startsWith('39;Jenjang 2;6;4122222,91;2030255,54;2091967,37;')).toBe(true);
  });
  it('adds calendar and extra-payment columns when relevant', () => {
    const p = buildSchedule(s.input, [{ month: 2, amount: toSen(1_000_000.5), mode: 'reduce-tenor', feePct: 0.02 }]);
    const csv = rowsToCsv(p.rows.slice(0, 2), { startYm: '2026-01', segmentLabel: () => 'J1' });
    const [head, , row2] = csv.replace('\uFEFF', '').trim().split('\r\n');
    expect(head).toContain('Periode kalender');
    expect(head).toContain('Pelunasan ekstra;Biaya;Total keluar');
    expect(row2).toContain('Feb 2026');
    expect(row2).toContain('1000000,50;20000,01');
  });
});
