import { describe, expect, it } from 'vitest';
import { annuityPayment, formatDuration, formatMonthRange, formatPercent, formatRupiah, fromSen, monthlyInterest, roundHalfUp, toSen } from '../../src/lib/kpr';

describe('roundHalfUp', () => {
  it('rounds .5 up and ignores float noise', () => {
    expect(roundHalfUp(2.5)).toBe(3);
    expect(roundHalfUp(2.4999999999999996)).toBe(3); // really 2.5
    expect(roundHalfUp(2.49)).toBe(2);
    expect(roundHalfUp(-2.5)).toBe(-3);
    expect(roundHalfUp(0)).toBe(0);
  });
});

describe('sen conversion', () => {
  it('converts rupiah ↔ sen', () => {
    expect(toSen(4_825_108.23)).toBe(482_510_823);
    expect(toSen(0.1 + 0.2)).toBe(30);
    expect(fromSen(482_510_823)).toBe(4_825_108.23);
  });
});

describe('annuityPayment', () => {
  it('Rp500 jt, 20 th, 10% → Rp4.825.108,23', () => {
    expect(annuityPayment(toSen(500_000_000), 0.1, 240)).toBe(482_510_823);
  });
  it('handles 0% rate', () => {
    expect(annuityPayment(toSen(1_200_000), 0, 12)).toBe(toSen(100_000));
  });
  it('1 month pays balance + interest', () => {
    const b = toSen(10_000_000);
    expect(annuityPayment(b, 0.12, 1)).toBe(b + monthlyInterest(b, 0.12));
  });
  it('rejects invalid months', () => {
    expect(() => annuityPayment(100, 0.1, 0)).toThrow(RangeError);
    expect(() => annuityPayment(100, 0.1, 1.5)).toThrow(RangeError);
  });
});

describe('format', () => {
  it('formats rupiah with 2 decimals', () => {
    expect(formatRupiah(482_510_823)).toBe('Rp4.825.108,23');
    expect(formatRupiah(toSen(1_500_000_000))).toBe('Rp1.500.000.000,00');
    expect(formatRupiah(-5)).toBe('-Rp0,05');
  });
  it('formats percent', () => {
    expect(formatPercent(0.0699)).toBe('6,99%');
    expect(formatPercent(0.04)).toBe('4%');
    expect(formatPercent(0.0525)).toBe('5,25%');
  });
  it('formats durations and ranges', () => {
    expect(formatDuration(27)).toBe('2 th 3 bln');
    expect(formatDuration(24)).toBe('2 th');
    expect(formatDuration(5)).toBe('5 bln');
    expect(formatMonthRange(37, 60)).toBe('bln 37–60');
  });
});
