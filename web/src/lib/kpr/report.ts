import { formatCalendarMonth } from './format';
import type { Schedule, ScheduleRow, Sen } from './types';

export type YearTotals = { year: number; principal: Sen; interest: Sen; prepaid: Sen };

/** Principal (regular + extra) and interest paid in each loan year (months 1–12 = year 1). */
export function yearlyTotals(schedule: Schedule): YearTotals[] {
  const years: YearTotals[] = [];
  for (const r of schedule.rows) {
    const y = Math.ceil(r.month / 12);
    const cur = years[y - 1] ?? (years[y - 1] = { year: y, principal: 0, interest: 0, prepaid: 0 });
    cur.principal += r.principal + r.prepayment;
    cur.interest += r.interest;
    cur.prepaid += r.prepayment;
  }
  return years;
}

/** Sen → "4825108,23" (no thousands separator, comma decimal) for spreadsheets in id-ID locale. */
function csvMoney(sen: Sen): string {
  const sign = sen < 0 ? '-' : '';
  const abs = Math.abs(sen);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}

function csvCell(v: string): string {
  return /[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/**
 * CSV for a set of schedule rows, ';'-separated with comma decimals so it opens
 * correctly in Excel/Sheets set to Indonesian. Starts with a UTF-8 BOM.
 */
export function rowsToCsv(rows: ScheduleRow[], opts: { startYm?: string; segmentLabel: (r: ScheduleRow) => string }): string {
  const withCalendar = formatCalendarMonth(opts.startYm, 1) !== undefined;
  const withExtra = rows.some((r) => r.prepayment > 0 || r.fee > 0);
  const header = [
    'Bulan ke-',
    ...(withCalendar ? ['Periode kalender'] : []),
    'Jenjang',
    'Bunga per tahun (%)',
    'Angsuran',
    'Pokok',
    'Bunga',
    ...(withExtra ? ['Pelunasan ekstra', 'Biaya', 'Total keluar'] : []),
    'Sisa pokok',
    'Total dibayar',
    'Total pokok dibayar',
    'Total bunga dibayar',
  ];
  const lines = rows.map((r) =>
    [
      String(r.month),
      ...(withCalendar ? [formatCalendarMonth(opts.startYm, r.month)!] : []),
      opts.segmentLabel(r),
      String(Number((r.annualRate * 100).toPrecision(12))).replace('.', ','),
      csvMoney(r.installment),
      csvMoney(r.principal),
      csvMoney(r.interest),
      ...(withExtra ? [csvMoney(r.prepayment), csvMoney(r.fee), csvMoney(r.totalOut)] : []),
      csvMoney(r.closingBalance),
      csvMoney(r.cumPaid),
      csvMoney(r.cumPrincipal),
      csvMoney(r.cumInterest),
    ]
      .map(csvCell)
      .join(';'),
  );
  return '\uFEFF' + [header.map(csvCell).join(';'), ...lines].join('\r\n') + '\r\n';
}
