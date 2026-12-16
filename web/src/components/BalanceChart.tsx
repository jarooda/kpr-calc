import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatRupiah } from '../lib/kpr';
import type { Col } from './Comparison';

const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });
const axisRp = (sen: number) => `Rp${compact.format(sen / 100)}`;

export default function BalanceChart({ cols }: { cols: Col[] }) {
  const maxMonth = Math.max(...cols.map((c) => c.schedule.payoffMonth));
  const data: Record<string, number>[] = [];
  for (let m = 0; m <= maxMonth; m++) {
    const point: Record<string, number> = { month: m };
    for (const c of cols) {
      if (m === 0) point[c.key] = c.schedule.input.principal;
      else if (m <= c.schedule.payoffMonth) point[c.key] = c.schedule.rows[m - 1]!.closingBalance;
    }
    data.push(point);
  }
  const step = maxMonth > 240 ? 60 : maxMonth > 120 ? 36 : 12;
  const ticks: number[] = [];
  for (let m = 0; m <= maxMonth; m += step) ticks.push(m);

  return (
    <figure>
      <figcaption className="mb-2 text-sm font-semibold text-ink">Sisa pokok: tanpa pelunasan vs skenario</figcaption>
      <div className="h-72">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
            <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
            <XAxis
              dataKey="month"
              type="number"
              domain={[0, maxMonth]}
              ticks={ticks}
              tickFormatter={(m: number) => `bln ${m}`}
              tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
              stroke="var(--border-subtle)"
            />
            <YAxis tickFormatter={axisRp} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} width={72} stroke="var(--border-subtle)" />
            <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} formatter={(v: string) => <span className="text-ink">{v}</span>} />
            <Tooltip
              cursor={{ stroke: 'var(--border-strong)' }}
              content={({ active, label }) => {
                if (!active || typeof label !== 'number') return null;
                const point = data[label];
                return (
                  <div className="rounded-md border border-line bg-card px-3 py-2 text-xs shadow-md">
                    <div className="mb-1 font-medium text-ink">{label === 0 ? 'Awal' : `Setelah bulan ke-${label}`}</div>
                    {cols.map((c) => (
                      <div key={c.key} className="flex items-center gap-1.5 text-muted">
                        <span className="size-2 rounded-full" style={{ background: c.color }} />
                        {c.name}
                        <span className="ml-auto pl-3 tabular-nums text-ink">
                          {point?.[c.key] !== undefined ? formatRupiah(point[c.key]!) : 'lunas'}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              }}
            />
            {cols.map((c) => (
              <Line
                key={c.key}
                dataKey={c.key}
                name={c.name}
                type="linear"
                stroke={c.color}
                strokeWidth={2}
                strokeDasharray={c.key === 'base' ? '5 4' : undefined}
                dot={false}
                activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }}
                isAnimationActive={false}
                connectNulls={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
