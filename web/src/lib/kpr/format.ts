import type { Sen } from './types';

const rupiahFmt = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 482510823 → "Rp4.825.108,23" */
export function formatRupiah(sen: Sen): string {
  const sign = sen < 0 ? '-' : '';
  return `${sign}Rp${rupiahFmt.format(Math.abs(sen) / 100)}`;
}

const percentFmt = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 3,
});

/** 0.0699 → "6,99%" */
export function formatPercent(annualRate: number): string {
  return `${percentFmt.format(Number((annualRate * 100).toPrecision(12)))}%`;
}

/** 27 → "2 th 3 bln", 24 → "2 th", 5 → "5 bln" */
export function formatDuration(months: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} th`);
  if (rest > 0 || years === 0) parts.push(`${rest} bln`);
  return parts.join(' ');
}

/** "bln 37–60" style range label. */
export function formatMonthRange(startMonth: number, endMonth: number): string {
  return startMonth === endMonth ? `bln ${startMonth}` : `bln ${startMonth}–${endMonth}`;
}

const calendarFmt = new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/**
 * Calendar label for payment month `n` when the first payment is in `startYm`
 * ("YYYY-MM"). Month 1 = startYm. Returns undefined if startYm is empty/invalid.
 * formatCalendarMonth('2026-01', 39) → "Mar 2029"
 */
export function formatCalendarMonth(startYm: string | undefined, n: number): string | undefined {
  const m = /^(\d{4})-(\d{2})$/.exec(startYm ?? '');
  if (!m) return undefined;
  const idx = Number(m[1]) * 12 + (Number(m[2]) - 1) + (n - 1);
  return calendarFmt.format(new Date(Date.UTC(Math.floor(idx / 12), idx % 12, 1)));
}

/**
 * Payment month number that falls in the calendar month of `today` (inverse of formatCalendarMonth).
 * 0 or less: the first payment is still ahead. Undefined if startYm is empty/invalid.
 * paymentMonthAt('2026-01', 15 Dec 2026) → 12
 */
export function paymentMonthAt(startYm: string | undefined, today: Date): number | undefined {
  const m = /^(\d{4})-(\d{2})$/.exec(startYm ?? '');
  if (!m) return undefined;
  return (today.getFullYear() - Number(m[1])) * 12 + (today.getMonth() + 1 - Number(m[2])) + 1;
}

/**
 * Month to show first: the current payment month, kept within 1..`last`.
 * 1 when there is no start month or the first payment is still ahead; `last` when the loan is already paid off.
 */
export function startingMonth(startYm: string | undefined, today: Date, last: number): number {
  return Math.min(Math.max(paymentMonthAt(startYm, today) ?? 1, 1), last);
}
