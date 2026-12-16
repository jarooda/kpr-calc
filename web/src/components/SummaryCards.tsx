import {
  formatDuration,
  formatMonthRange,
  formatPercent,
  formatRupiah,
  type LoanSide,
  type RateKind,
  type Schedule,
  type SchemeType,
} from '../lib/kpr';
import { floatingColor, tierColor } from './SegmentEditor';
import { Stat } from './ui/stat';

export function segmentLabel(scheme: SchemeType, index: number, kind: RateKind): string {
  if (kind === 'floating') return 'Floating';
  return scheme === 'tiered' || scheme === 'tiered-floating' ? `Jenjang ${index + 1}` : 'Fixed';
}

export type Labeler = (x: { loan: LoanSide; loanSegmentIndex: number; kind: RateKind }) => string;

/** Phase names for a schedule; after a take over the new loan's phases get a "Bank baru" prefix. */
export function makeLabeler(oldScheme: SchemeType, newScheme?: SchemeType): Labeler {
  return ({ loan, loanSegmentIndex, kind }) =>
    loan === 'new'
      ? `Bank baru · ${segmentLabel(newScheme ?? 'tiered', loanSegmentIndex, kind)}`
      : segmentLabel(oldScheme, loanSegmentIndex, kind);
}

export function SummaryCards({ schedule, scheme }: { schedule: Schedule; scheme: SchemeType }) {
  const { totals, segments, input } = schedule;
  const interestShare = totals.interest / input.principal;

  return (
    <div className="space-y-5">
      <div className="kpr-stats grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <Stat
          plain
          className="kpr-stat-lead sm:max-lg:col-span-3"
          label="Angsuran pertama"
          value={formatRupiah(segments[0]!.installment)}
          caption="per bulan"
        />
        <Stat plain label="Plafon kredit" value={formatRupiah(input.principal)} />
        <Stat
          plain
          label="Total bunga"
          value={formatRupiah(totals.interest)}
          caption={`${formatPercent(Number(interestShare.toFixed(4)))} dari plafon`}
        />
        <Stat plain label="Total pembayaran" value={formatRupiah(totals.paid)} caption={`selama ${formatDuration(schedule.payoffMonth)}`} />
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold text-ink">Angsuran per periode</h3>
        <ol className="divide-y divide-line-soft rounded-lg border border-line">
          {segments.map((g, i) => {
            const prev = segments[i - 1];
            const diff = prev ? g.installment - prev.installment : 0;
            const isJumpToFloating = g.kind === 'floating' && prev?.kind === 'fixed';
            return (
              <li
                key={g.index}
                className={`flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 ${isJumpToFloating ? 'bg-warn-soft' : ''}`}
              >
                <span className={`size-2.5 shrink-0 rounded-full ${g.kind === 'floating' ? floatingColor : tierColor(g.index)}`} />
                <div className="min-w-40 flex-1">
                  <div className="text-sm font-medium text-ink">
                    {segmentLabel(scheme, g.index, g.kind)}{' '}
                    <span className="font-normal text-muted">
                      · {formatMonthRange(g.startMonth, g.endMonth)} · {formatPercent(g.annualRate)} {g.kind}
                    </span>
                  </div>
                  <div className="text-xs text-muted">
                    Bunga dibayar di periode ini {formatRupiah(g.totalInterest)} · sisa pokok akhir {formatRupiah(g.closingBalance)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-base font-semibold tabular-nums text-ink">{formatRupiah(g.installment)}</div>
                  {prev && diff !== 0 && (
                    <div className={`text-xs tabular-nums ${diff > 0 ? 'text-danger' : 'text-brand'}`}>
                      {diff > 0 ? '▲ +' : '▼ '}
                      {formatRupiah(diff)} ({diff > 0 ? '+' : ''}
                      {formatPercent(Number((diff / prev.installment).toFixed(4)))})
                    </div>
                  )}
                  {isJumpToFloating && <div className="text-xs font-medium text-warn">Mulai floating</div>}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
