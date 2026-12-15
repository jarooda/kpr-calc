import { useState } from 'react';
import { formatCalendarMonth, formatPercent, formatRupiah, lookupMonth, startingMonth, type Schedule } from '../lib/kpr';
import { NumberInput } from './inputs';
import type { Labeler } from './SummaryCards';
import { Button } from './ui/button';

export function MonthLookup({
  schedule,
  labelOf,
  startYm,
  onShowInTable,
}: {
  schedule: Schedule;
  labelOf: Labeler;
  startYm: string;
  onShowInTable: (month: number) => void;
}) {
  const last = schedule.payoffMonth;
  const [month, setMonth] = useState(() => startingMonth(startYm, new Date(), last));
  // Follow the current month when the first installment month changes; other edits keep the month the user typed.
  const [seenStartYm, setSeenStartYm] = useState(startYm);
  if (startYm !== seenStartYm) {
    setSeenStartYm(startYm);
    setMonth(startingMonth(startYm, new Date(), last));
  }
  const valid = Number.isInteger(month) && month >= 0 && month <= last;
  const { after, next } = valid ? lookupMonth(schedule, month) : {};
  const cal = (n: number) => {
    const c = formatCalendarMonth(startYm, n);
    return c ? ` (${c})` : '';
  };
  // Share of the debt paid off so far (after a take over, of the new loan's plafon).
  const refiRow = schedule.rows.find((r) => r.refinance);
  const paidPct = !after
    ? 0
    : refiRow && after.month >= refiRow.month
      ? 1 - after.closingBalance / refiRow.refinance!.newPrincipal
      : 1 - after.closingBalance / schedule.input.principal;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
          Bulan ke-
          <NumberInput className="w-28" value={month} onChange={setMonth} aria-label="Bulan ke-" />
        </label>
        <Button type="button" disabled={!valid || month === 0} onClick={() => onShowInTable(month)}>
          Lihat di tabel
        </Button>
        {!valid && <p className="text-sm text-danger">Isi bulan 0–{last}.</p>}
      </div>

      {valid && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-line p-4">
            <h4 className="text-sm font-semibold text-ink">
              {after ? `Setelah bulan ke-${month}${cal(month)}` : 'Sebelum angsuran pertama'}
            </h4>
            <div className="mt-2 text-xs text-muted">
              Sisa pokok{after?.loan === 'new' || after?.refinance ? ' (bank baru)' : ''}
            </div>
            <div className="text-xl font-semibold tabular-nums text-ink">
              {formatRupiah(after ? after.closingBalance : schedule.input.principal)}
            </div>
            {after && (
              <>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-sunken" aria-hidden>
                  <div className="h-full rounded-full bg-accent" style={{ width: `${paidPct * 100}%` }} />
                </div>
                <div className="mt-1 text-xs text-muted">{formatPercent(Number(paidPct.toFixed(4)))} pokok {refiRow && after.month >= refiRow.month ? 'bank baru ' : ''}sudah lunas
                </div>
                <dl className="mt-3 space-y-1 text-sm">
                  <Line label="Sudah dibayar" value={formatRupiah(after.cumPaid)} strong />
                  <Line label="· pokok" value={formatRupiah(after.cumPrincipal)} />
                  <Line label="· bunga" value={formatRupiah(after.cumInterest)} />
                  {after.cumFee > 0 && <Line label="· biaya" value={formatRupiah(after.cumFee)} />}
                </dl>
              </>
            )}
          </div>

          <div className="rounded-lg border border-accent bg-brand-soft p-4">
            {next ? (
              <>
                <h4 className="text-sm font-semibold text-ink">
                  Bulan ke-{next.month}
                  {cal(next.month)}
                  <span className="font-normal text-muted">
                    {' '}
                    · {labelOf(next)}, {formatPercent(next.annualRate)}
                  </span>
                </h4>
                <div className="mt-2 text-xs text-muted">Angsuran</div>
                <div className="text-xl font-semibold tabular-nums text-brand">{formatRupiah(next.installment)}</div>
                <div className="mt-2 flex h-2 overflow-hidden rounded-full" aria-hidden>
                  <div className="h-full bg-[#257de0]" style={{ width: `${(next.principal / next.installment) * 100}%` }} />
                  <div className="h-full bg-[#f47230]" style={{ width: `${(next.interest / next.installment) * 100}%` }} />
                </div>
                <dl className="mt-3 space-y-1 text-sm">
                  <Line label="Pokok" value={formatRupiah(next.principal)} dot="bg-[#257de0]" />
                  <Line
                    label={`Bunga (${formatPercent(Number((next.interest / next.installment).toFixed(4)))} dari angsuran)`}
                    value={formatRupiah(next.interest)}
                    dot="bg-[#f47230]"
                  />
                  <Line label="Sisa pokok setelahnya" value={formatRupiah(next.closingBalance)} />
                </dl>
              </>
            ) : (
              <p className="text-sm font-medium text-brand">Pinjaman sudah lunas di bulan ke-{last}.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Line({ label, value, strong, dot }: { label: string; value: string; strong?: boolean; dot?: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="flex items-center gap-1.5 text-muted">
        {dot && <span className={`size-2 rounded-full ${dot}`} />}
        {label}
      </dt>
      <dd className={`tabular-nums ${strong ? 'font-semibold text-ink' : 'text-ink'}`}>{value}</dd>
    </div>
  );
}
