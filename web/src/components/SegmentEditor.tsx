import { formatDuration, formatMonthRange } from '../lib/kpr';
import { activeTiers, displayedLengths, type SchemeAction, type SchemeState } from '../state';
import { CloseIcon, DownIcon, UpIcon } from './icons';
import { DurationInput, NumberInput } from './inputs';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
import { IconButton } from './ui/icon-button';

// Each with a text color that is readable on it (used in the timeline bar).
const TIER_COLORS = [
  'bg-emerald-700 text-white',
  'bg-emerald-500 text-ink',
  'bg-teal-400 text-ink',
  'bg-cyan-400 text-ink',
  'bg-sky-400 text-ink',
  'bg-indigo-300 text-ink',
];
const FLOATING_COLOR = 'bg-amber-400 text-ink';
export const tierColor = (i: number) => TIER_COLORS[i % TIER_COLORS.length]!;
export const floatingColor = FLOATING_COLOR;

type Row = {
  key: string | number;
  label: string;
  months: number;
  /** Editable length; undefined when auto-filled / fixed. */
  onMonths?: (m: number) => void;
  ratePct: number;
  onRate: (pct: number) => void;
  color: string;
  tierId?: number;
  floating?: boolean;
};

export function SegmentEditor({
  scheme,
  dispatch,
  tenorMonths,
}: {
  scheme: SchemeState;
  dispatch: (action: SchemeAction) => void;
  tenorMonths: number;
}) {
  const { type, autoFillLast, floatingRatePct } = scheme;
  const tiers = activeTiers(scheme);
  const lengths = displayedLengths(scheme, tenorMonths);
  const isTiered = type === 'tiered' || type === 'tiered-floating';
  const hasFloating = type === 'fixed-floating' || type === 'tiered-floating';

  const rows: Row[] = tiers.map((t, i) => {
    const autoLast = type === 'tiered' && autoFillLast && i === tiers.length - 1;
    const editable = type !== 'fixed' && !autoLast;
    return {
      key: t.id,
      tierId: t.id,
      label: type === 'fixed' ? 'Fixed' : isTiered ? `Jenjang ${i + 1}` : 'Fixed',
      months: lengths.tiers[i]!,
      onMonths: editable ? (m) => dispatch({ type: 'updateTier', id: t.id, patch: { months: m } }) : undefined,
      ratePct: t.ratePct,
      onRate: (pct) => dispatch({ type: 'updateTier', id: t.id, patch: { ratePct: pct } }),
      color: tierColor(i),
    };
  });
  if (hasFloating) {
    rows.push({
      key: 'floating',
      label: 'Floating',
      months: lengths.floating!,
      onMonths: autoFillLast ? undefined : (m) => dispatch({ type: 'setFloatingMonths', months: m }),
      ratePct: floatingRatePct,
      onRate: (pct) => dispatch({ type: 'setFloatingRate', pct }),
      color: FLOATING_COLOR,
      floating: true,
    });
  }

  let start = 1;
  const ranges = rows.map((r) => {
    const valid = Number.isFinite(r.months) && r.months >= 1;
    const range = valid ? formatMonthRange(start, start + r.months - 1) : '–';
    if (valid) start += r.months;
    return range;
  });

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full text-sm max-sm:block sm:min-w-[560px]">
          <thead className="max-sm:hidden">
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-2 pr-2 font-medium">Periode</th>
              <th className="py-2 pr-2 font-medium">Lama</th>
              <th className="py-2 pr-2 font-medium">Bulan ke-</th>
              <th className="py-2 pr-2 font-medium">Bunga / tahun</th>
              {isTiered && <th className="py-2 font-medium" aria-label="Aksi" />}
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {rows.map((r, i) => (
              <tr
                key={r.key}
                className="border-b border-line-soft last:border-0 max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:items-center max-sm:py-2"
              >
                <td className="py-2 pr-2 max-sm:py-1">
                  <span className="flex flex-wrap items-center gap-x-2 font-medium text-ink">
                    <span className={`size-2.5 rounded-full ${r.color}`} />
                    {r.label}
                    <span className="text-xs font-normal whitespace-nowrap text-muted sm:hidden">{ranges[i]}</span>
                  </span>
                </td>
                <td className="py-2 pr-2 max-sm:col-start-1 max-sm:row-start-2 max-sm:py-1">
                  {r.onMonths ? (
                    <DurationInput label={r.label} months={r.months} onChange={r.onMonths} />
                  ) : (
                    <span className={`tabular-nums ${r.months >= 1 ? 'text-muted' : 'text-danger'}`}>
                      {r.months >= 1 ? formatDuration(r.months) : 'tidak cukup'}
                      <span className="ml-1 text-xs text-muted">{type === 'fixed' ? '(seluruh tenor)' : '(sisa tenor)'}</span>
                    </span>
                  )}
                </td>
                <td className="py-2 pr-2 tabular-nums text-muted max-sm:hidden">{ranges[i]}</td>
                <td className="py-2 pr-2 max-sm:col-start-2 max-sm:row-start-2 max-sm:py-1 max-sm:pr-0">
                  <NumberInput
                    aria-label={`Bunga ${r.label}`}
                    className="w-28 max-sm:w-24"
                    decimals={3}
                    suffix="%"
                    value={r.ratePct}
                    onChange={r.onRate}
                  />
                </td>
                {isTiered && (
                  <td className="py-2 text-right whitespace-nowrap max-sm:col-start-2 max-sm:row-start-1 max-sm:py-0">
                    {r.tierId !== undefined && (
                      <>
                        <IconButton
                          type="button"
                          size="sm"
                          aria-label={`Naikkan ${r.label}`}
                          disabled={i === 0}
                          onClick={() => dispatch({ type: 'moveTier', id: r.tierId!, dir: -1 })}
                        >
                          <UpIcon />
                        </IconButton>
                        <IconButton
                          type="button"
                          size="sm"
                          aria-label={`Turunkan ${r.label}`}
                          disabled={i === tiers.length - 1}
                          onClick={() => dispatch({ type: 'moveTier', id: r.tierId!, dir: 1 })}
                        >
                          <DownIcon />
                        </IconButton>
                        <IconButton
                          type="button"
                          size="sm"
                          aria-label={`Hapus ${r.label}`}
                          disabled={tiers.length <= 1}
                          onClick={() => dispatch({ type: 'removeTier', id: r.tierId! })}
                        >
                          <CloseIcon />
                        </IconButton>
                      </>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {isTiered ? (
          <Button type="button" variant="secondary" size="sm" onClick={() => dispatch({ type: 'addTier' })}>
            + Tambah jenjang
          </Button>
        ) : (
          <span />
        )}
        {type !== 'fixed' && (
          <Checkbox
            label="Periode terakhir otomatis = sisa tenor"
            checked={autoFillLast}
            onChange={(e) => dispatch({ type: 'setAutoFill', on: e.target.checked })}
          />
        )}
      </div>

      <Timeline rows={rows} tenorMonths={tenorMonths} />
    </div>
  );
}

/** Bar showing each period's share of the tenor. */
function Timeline({ rows, tenorMonths }: { rows: Row[]; tenorMonths: number }) {
  const valid = rows.filter((r) => Number.isFinite(r.months) && r.months >= 1);
  const total = valid.reduce((a, r) => a + r.months, 0);
  if (total <= 0) return null;
  const scale = Math.max(total, tenorMonths);
  return (
    <div>
      <div className="flex h-7 overflow-hidden rounded-md bg-sunken" aria-hidden>
        {valid.map((r) => (
          <div
            key={r.key}
            className={`${r.color} flex items-center justify-center overflow-hidden border-r border-white/60 text-[11px] font-medium whitespace-nowrap last:border-0`}
            style={{ width: `${(r.months / scale) * 100}%` }}
            title={`${r.label}: ${formatDuration(r.months)}`}
          >
            {r.months / scale > 0.08 ? `${formatPct(r.ratePct)}` : ''}
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted">
        <span>bln 1</span>
        <span className={total === tenorMonths ? '' : 'font-medium text-danger'}>
          {total === tenorMonths ? `bln ${tenorMonths} (${formatDuration(tenorMonths)})` : `${total} dari ${tenorMonths} bln`}
        </span>
      </div>
    </div>
  );
}

const formatPct = (pct: number) =>
  `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 }).format(Number.isFinite(pct) ? pct : 0)}%`;
