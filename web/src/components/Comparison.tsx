import type { ReactNode } from 'react';
import { HINTS } from '../hints';
import { formatDuration, formatRupiah, type ScenarioResult, type Schedule } from '../lib/kpr';
import type { ScenarioOutcome } from '../state';
import { WithInfo } from './InfoTip';
import { LazyBalanceChart } from './LazyCharts';
import { BASELINE_COLOR, scenarioColor } from './ScenarioPanel';
import { Badge } from './ui/badge';

export type Col = { key: string; name: string; color: string; result?: ScenarioResult; schedule: Schedule };

export function Comparison({ baseline, outcomes }: { baseline: Schedule; outcomes: ScenarioOutcome[] }) {
  const cols: Col[] = [
    { key: 'base', name: 'Tanpa pelunasan', color: BASELINE_COLOR, schedule: baseline },
    ...outcomes.flatMap((o, i) =>
      o.ok ? [{ key: String(o.scenario.id), name: o.scenario.name, color: scenarioColor(i), result: o.result, schedule: o.result.schedule }] : [],
    ),
  ];
  const scenarioCols = cols.filter((c) => c.result);
  if (scenarioCols.length === 0) {
    return <p className="text-sm text-muted">Belum ada skenario yang valid untuk dibandingkan.</p>;
  }
  const bestNet = Math.max(...scenarioCols.map((c) => c.result!.netSaving));
  const isBest = (r: ScenarioResult) => r.netSaving > 0 && r.netSaving === bestNet;
  const dash = <span className="text-muted">–</span>;
  const val = (c: Col, f: (r: ScenarioResult) => ReactNode) => (c.result ? f(c.result) : dash);

  const rows: { label: string; info?: string; strong?: boolean; cell: (c: Col) => ReactNode }[] = [
    {
      label: 'Uang keluar tambahan',
      info: HINTS.cashOut,
      cell: (c) => val(c, (r) => formatRupiah(r.prepayCashOut)),
    },
    {
      label: 'Biaya',
      info: HINTS.totalFee,
      cell: (c) =>
        val(c, (r) => (
          <>
            {formatRupiah(r.totalFee)}
            {r.schedule.totals.refinanceCosts > 0 && r.schedule.totals.refinanceCosts !== r.totalFee && (
              <div className="text-xs text-muted">take over {formatRupiah(r.schedule.totals.refinanceCosts)}</div>
            )}
          </>
        )),
    },
    { label: 'Total bunga', cell: (c) => formatRupiah(c.schedule.totals.interest) },
    { label: 'Bunga dihemat', cell: (c) => val(c, (r) => formatRupiah(r.interestSaved)) },
    {
      label: 'Penghematan bersih',
      info: HINTS.netSaving,
      strong: true,
      cell: (c) =>
        val(c, (r) => (
          <span className={isBest(r) ? 'text-brand' : r.netSaving < 0 ? 'text-danger' : ''}>
            {formatRupiah(r.netSaving)}
            {isBest(r) && scenarioCols.length > 1 && (
              <span className="mt-1 flex justify-end">
                <Badge color="brand" solid>Paling hemat</Badge>
              </span>
            )}
          </span>
        )),
    },
    {
      label: 'Lunas di bulan ke-',
      cell: (c) => (
        <>
          {c.schedule.payoffMonth} <span className="text-xs text-muted">({formatDuration(c.schedule.payoffMonth)})</span>
        </>
      ),
    },
    { label: 'Lebih cepat', cell: (c) => val(c, (r) => (r.monthsSaved > 0 ? formatDuration(r.monthsSaved) : '0 bln')) },
    {
      label: 'Angsuran setelah pelunasan / take over',
      info: HINTS.installmentAfter,
      cell: (c) =>
        val(c, (r) => {
          const first = r.schedule.rows.find((x) => x.prepayment > 0 || x.refinance);
          if (!first) return dash;
          const after = r.schedule.rows[first.month];
          if (!after) return 'lunas';
          const month = first.month + 1;
          const before = baseline.rows[month - 1]?.installment;
          return (
            <>
              {formatRupiah(after.installment)}
              {before !== undefined && (
                <div className="text-xs text-muted">tanpa pelunasan {formatRupiah(before)}</div>
              )}
            </>
          );
        }),
    },
    { label: 'Total pembayaran', info: HINTS.totalPaid, cell: (c) => formatRupiah(c.schedule.totals.paid) },
  ];

  return (
    <div className="space-y-5">
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-sunken text-xs text-muted">
            <tr>
              <th className="px-3 py-2 text-left font-medium" />
              {cols.map((c) => (
                <th key={c.key} className="px-3 py-2 text-right font-semibold text-ink">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full" style={{ background: c.color }} />
                    {c.name}
                  </span>
                  {c.result && <div className="font-normal text-muted">{describe(c.result.schedule)}</div>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className={`border-t border-line-soft ${row.strong ? 'bg-brand-soft' : ''}`}>
                <th className={`px-3 py-2 text-left ${row.strong ? 'font-semibold text-ink' : 'font-normal text-muted'}`}>
                  {row.info ? <WithInfo label={row.label} info={row.info} /> : row.label}
                </th>
                {cols.map((c) => (
                  <td key={c.key} className={`px-3 py-2 text-right tabular-nums ${row.strong ? 'font-semibold' : ''}`}>
                    {row.cell(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <LazyBalanceChart cols={cols} />
    </div>
  );
}

function describe(s: Schedule): string {
  const parts: string[] = [];
  if (s.refinance) parts.push(`Take over bln ${s.refinance.month}`);
  const mode = s.prepayments[0]?.mode;
  if (mode) parts.push(mode === 'reduce-tenor' ? 'Percepat tenor' : 'Kurangi angsuran');
  return parts.join(' + ');
}
