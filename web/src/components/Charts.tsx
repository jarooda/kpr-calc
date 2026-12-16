import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatRupiah, yearlyTotals, type Schedule, type SchemeType } from '../lib/kpr';
import { segmentLabel } from './SummaryCards';

// Validated categorical pair (dataviz reference palette slots 1–2).
const PRINCIPAL = '#257de0';
const INTEREST = '#f47230';
const GRID = 'var(--border-subtle)';
const AXIS = 'var(--text-secondary)';

const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });
/** Sen → "Rp500 jt" for axes. */
const axisRp = (sen: number) => `Rp${compact.format(sen / 100)}`;

const tooltipBox = 'rounded-md border border-line bg-card px-3 py-2 text-xs shadow-md';

export default function Charts({ schedule, scheme }: { schedule: Schedule; scheme: SchemeType }) {
  const balance = [
    { month: 0, balance: schedule.input.principal },
    ...schedule.rows.map((r) => ({ month: r.month, balance: r.closingBalance })),
  ];
  const years = yearlyTotals(schedule);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <figure>
        <figcaption className="mb-2 text-sm font-semibold text-ink">Sisa pokok per bulan</figcaption>
        <div className="h-64">
          <ResponsiveContainer>
            <AreaChart data={balance} margin={{ top: 18, right: 12, left: 4, bottom: 0 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis
                dataKey="month"
                type="number"
                domain={[0, schedule.payoffMonth]}
                ticks={yearTicks(schedule.payoffMonth)}
                tickFormatter={(m: number) => `th ${m / 12}`}
                tick={{ fill: AXIS, fontSize: 11 }}
                stroke={GRID}
              />
              <YAxis tickFormatter={axisRp} tick={{ fill: AXIS, fontSize: 11 }} width={72} stroke={GRID} />
              {schedule.segments.slice(1).map((g) => (
                <ReferenceLine
                  key={g.index}
                  x={g.startMonth - 1}
                  stroke="var(--border-strong)"
                  strokeDasharray="3 3"
                  label={{ value: segmentLabel(scheme, g.index, g.kind), position: 'top', fill: AXIS, fontSize: 10 }}
                />
              ))}
              <Tooltip
                cursor={{ stroke: 'var(--border-strong)' }}
                content={({ active, payload }) => {
                  const p = payload?.[0]?.payload as { month: number; balance: number } | undefined;
                  if (!active || !p) return null;
                  return (
                    <div className={tooltipBox}>
                      <div className="font-medium text-ink">{p.month === 0 ? 'Awal' : `Setelah bulan ke-${p.month}`}</div>
                      <div className="text-muted">Sisa pokok {formatRupiah(p.balance)}</div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="balance"
                stroke={PRINCIPAL}
                strokeWidth={2}
                fill={PRINCIPAL}
                fillOpacity={0.12}
                activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </figure>

      <figure>
        <figcaption className="mb-2 text-sm font-semibold text-ink">Pokok dan bunga dibayar per tahun</figcaption>
        <div className="h-64">
          <ResponsiveContainer>
            <BarChart data={years} margin={{ top: 18, right: 12, left: 4, bottom: 0 }} barCategoryGap="20%">
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="year" tickFormatter={(y: number) => `th ${y}`} tick={{ fill: AXIS, fontSize: 11 }} stroke={GRID} />
              <YAxis tickFormatter={axisRp} tick={{ fill: AXIS, fontSize: 11 }} width={72} stroke={GRID} />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: 12, top: -6, color: 'var(--text-primary)' }}
                formatter={(v: string) => <span className="text-ink">{v}</span>}
              />
              <Tooltip
                cursor={{ fill: 'var(--surface-sunken)' }}
                content={({ active, payload }) => {
                  const p = payload?.[0]?.payload as (typeof years)[number] | undefined;
                  if (!active || !p) return null;
                  return (
                    <div className={tooltipBox}>
                      <div className="font-medium text-ink">Tahun ke-{p.year}</div>
                      <Row color={PRINCIPAL} label="Pokok" value={p.principal} />
                      <Row color={INTEREST} label="Bunga" value={p.interest} />
                      <div className="mt-1 border-t border-line-soft pt-1 text-ink">
                        Total {formatRupiah(p.principal + p.interest)}
                      </div>
                    </div>
                  );
                }}
              />
              <Bar dataKey="principal" name="Pokok" stackId="a" fill={PRINCIPAL} stroke="#fff" strokeWidth={1} isAnimationActive={false} />
              <Bar
                dataKey="interest"
                name="Bunga"
                stackId="a"
                fill={INTEREST}
                stroke="#fff"
                strokeWidth={1}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </figure>
    </div>
  );
}

function Row({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <div className="flex items-center gap-1.5 text-muted">
      <span className="size-2 rounded-full" style={{ background: color }} />
      {label} <span className="ml-auto pl-3 tabular-nums text-ink">{formatRupiah(value)}</span>
    </div>
  );
}

function yearTicks(months: number): number[] {
  const years = Math.ceil(months / 12);
  const step = years > 20 ? 5 : years > 10 ? 3 : years > 5 ? 2 : 1;
  const ticks: number[] = [];
  for (let y = 0; y * 12 <= months; y += step) ticks.push(y * 12);
  return ticks;
}
