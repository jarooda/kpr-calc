import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  formatCalendarMonth,
  formatDuration,
  formatMonthRange,
  formatPercent,
  formatRupiah,
  paymentMonthAt,
  rowsToCsv,
  type Schedule,
  type RefinanceEvent,
} from '../lib/kpr';
import { HINTS } from '../hints';
import { WithInfo } from './InfoTip';
import { floatingColor, tierColor } from './SegmentEditor';
import type { Labeler } from './SummaryCards';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Tabs } from './ui/tabs';

type Tab = number | 'all';

export type Focus = { month: number; nonce: number };

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ScheduleTable({
  schedule,
  labelOf,
  startYm,
  focus,
}: {
  schedule: Schedule;
  labelOf: Labeler;
  startYm: string;
  /** Month to jump to and highlight (from Cek bulan). */
  focus?: Focus;
}) {
  const [tab, setTab] = useState<Tab>(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { segments, rows } = schedule;
  const showExtra = schedule.totals.prepaid > 0 || schedule.totals.fee > 0 || schedule.totals.cashDown > 0;
  const withCalendar = formatCalendarMonth(startYm, 1) !== undefined;

  // Keep the tab valid when the number of phases changes.
  const segmentPos = typeof tab === 'number' ? segments.findIndex((g) => g.index === tab) : -1;
  const activeTab: Tab = tab === 'all' || segmentPos >= 0 ? tab : (segments[0]?.index ?? 'all');
  const active = typeof activeTab === 'number' ? segments.find((g) => g.index === activeTab) : undefined;
  const visible = active ? rows.slice(active.startMonth - 1, active.endMonth) : rows;

  // Payment month that falls in today's calendar month, if the loan is running.
  const todayMonth = paymentMonthAt(startYm, new Date());
  const current = todayMonth !== undefined && todayMonth >= 1 && todayMonth <= rows.length ? todayMonth : undefined;

  // Month to bring into view: the current one when the table opens or the start month changes, or one picked in Cek Bulan.
  const [target, setTarget] = useState<Focus & { smooth: boolean }>();
  const goTo = (month: number, smooth: boolean) => setTarget({ month, nonce: Date.now(), smooth });
  useEffect(() => {
    if (current !== undefined) goTo(current, false);
  }, [current]);
  useEffect(() => {
    if (focus) goTo(focus.month, true);
  }, [focus]);

  // Switch to the phase of the target month, then scroll its row into view (only inside the table, never the page).
  // `rows` is left out on purpose: editing the loan must not pull the user back to this phase.
  useEffect(() => {
    const row = target && rows[target.month - 1];
    if (row) setTab((t) => (t === 'all' ? 'all' : row.segmentIndex));
  }, [target]);
  useEffect(() => {
    const container = scrollRef.current;
    const el = target && container?.querySelector<HTMLElement>(`[data-month="${target.month}"]`);
    if (!el || !container) return;
    container.scrollTo({
      top: el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2,
      behavior: target.smooth ? 'smooth' : 'auto',
    });
  }, [target, activeTab]);

  const sub = (k: 'installment' | 'principal' | 'interest' | 'prepayment' | 'fee' | 'totalOut') =>
    visible.reduce((a, r) => a + r[k], 0);

  const columnCount = 10 + (activeTab === 'all' ? 1 : 0) + (showExtra ? 3 : 0);

  const fileBase = active ? `kpr-${labelOf(active).toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : 'kpr-semua';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs
          variant="pill"
          aria-label="Periode"
          className="max-w-full flex-wrap"
          value={String(activeTab)}
          onChange={(v) => setTab(v === 'all' ? 'all' : Number(v))}
          items={[
            ...segments.map((g) => ({
              value: String(g.index),
              icon: <span className={`size-2 rounded-full ${g.kind === 'floating' ? floatingColor : tierColor(g.index)}`} />,
              label: (
                <>
                  {labelOf(g)}
                  <span className="text-xs font-normal text-muted">
                    {formatMonthRange(g.startMonth, g.endMonth)} · {formatPercent(g.annualRate)}
                  </span>
                </>
              ),
            })),
            { value: 'all', label: 'Semua' },
          ]}
        />
        <div className="flex gap-2">
          {active && (
            <CsvButton
              onClick={() => download(`${fileBase}.csv`, rowsToCsv(visible, { startYm, segmentLabel: labelOf }))}
            >
              CSV periode ini
            </CsvButton>
          )}
          <CsvButton onClick={() => download('kpr-semua.csv', rowsToCsv(rows, { startYm, segmentLabel: labelOf }))}>
            CSV semua
          </CsvButton>
        </div>
      </div>

      {todayMonth !== undefined && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          {current !== undefined ? (
            <>
              <span>
                Bulan ini ({formatCalendarMonth(startYm, current)}): angsuran ke-<strong>{current}</strong> dari {rows.length}.
              </span>
              <Button type="button" variant="subtle" size="sm" onClick={() => goTo(current, true)}>
                Ke bulan ini
              </Button>
            </>
          ) : todayMonth < 1 ? (
            <span className="text-muted">Angsuran belum dimulai. Angsuran pertama {formatCalendarMonth(startYm, 1)}.</span>
          ) : (
            <span className="text-muted">Menurut jadwal, pinjaman sudah lunas di {formatCalendarMonth(startYm, rows.length)}.</span>
          )}
        </div>
      )}

      {active && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          <Info label="Bunga" value={`${formatPercent(active.annualRate)} ${active.kind}`} />
          <Info label="Lama" value={`${formatDuration(active.months)} (${formatMonthRange(active.startMonth, active.endMonth)})`} />
          <Info label="Angsuran" value={formatRupiah(active.installment)} />
          <Info
            label="Sisa pokok awal → akhir"
            value={`${formatRupiah(active.openingBalance)} → ${formatRupiah(active.closingBalance)}`}
          />
        </dl>
      )}

      <div
        ref={scrollRef}
        role="tabpanel"
        className="relative max-h-[520px] overflow-auto rounded-lg border border-line"
        tabIndex={0}
        aria-label="Tabel angsuran"
      >
        <table className="w-full min-w-[960px] text-right text-sm tabular-nums">
          <thead className="sticky top-0 z-10 bg-sunken text-xs text-muted">
            <tr>
              <Th left pin="bg-sunken">Bulan ke-</Th>
              {activeTab === 'all' && <Th left>Periode</Th>}
              <Th>Angsuran</Th>
              <Th>Pokok</Th>
              <Th>Bunga</Th>
              <Th>% Bunga</Th>
              {showExtra && <Th>Pelunasan ekstra</Th>}
              {showExtra && <Th>Biaya</Th>}
              {showExtra && <Th>Total bulan ini</Th>}
              <Th>
                <WithInfo label="Sisa pokok" info={HINTS.closingBalance} />
              </Th>
              <Th>
                <WithInfo label="Total dibayar" info={HINTS.cumulative} />
              </Th>
              <Th>Total pokok dibayar</Th>
              <Th>Total bunga dibayar</Th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const focused = focus?.month === r.month;
              const isCurrent = r.month === current;
              const extra = r.prepayment > 0 || r.refinance !== undefined;
              return (
                <Fragment key={r.month}>
                <tr
                  data-month={r.month}
                  aria-current={isCurrent ? 'date' : undefined}
                  className={`border-t border-line-soft ${
                    focused || isCurrent ? 'bg-(--accent-muted)' : extra ? 'bg-info-soft' : 'odd:bg-card even:bg-sunken/50'
                  } hover:bg-brand-soft`}
                >
                  <Td left pin={focused || isCurrent ? 'bg-(--accent-muted)' : extra ? 'bg-info-soft' : 'bg-card'}>
                    <span className="font-medium text-ink">{r.month}</span>
                    {withCalendar && <span className="ml-2 text-xs text-muted">{formatCalendarMonth(startYm, r.month)}</span>}
                    {isCurrent && (
                      <Badge color="brand" solid className="ml-2">
                        Bulan ini
                      </Badge>
                    )}
                  </Td>
                  {activeTab === 'all' && (
                    <Td left>
                      <span className="text-xs text-muted">{labelOf(r)}</span>
                    </Td>
                  )}
                  <Td strong>{formatRupiah(r.installment)}</Td>
                  <Td>{formatRupiah(r.principal)}</Td>
                  <Td>{formatRupiah(r.interest)}</Td>
                  <Td muted>{r.installment > 0 ? formatPercent(Number((r.interest / r.installment).toFixed(4))) : '–'}</Td>
                  {showExtra && <Td>{r.prepayment > 0 ? formatRupiah(r.prepayment) : ''}</Td>}
                  {showExtra && <Td>{r.fee > 0 ? formatRupiah(r.fee) : ''}</Td>}
                  {showExtra && <Td strong={extra}>{formatRupiah(r.totalOut)}</Td>}
                  <Td strong>{formatRupiah(r.closingBalance)}</Td>
                  <Td>{formatRupiah(r.cumPaid)}</Td>
                  <Td>{formatRupiah(r.cumPrincipal)}</Td>
                  <Td>{formatRupiah(r.cumInterest)}</Td>
                </tr>
                {r.refinance && (
                  <tr className="bg-info-soft">
                    <td colSpan={columnCount} className="px-3 py-2 text-left text-xs text-ink">
                      <div className="sticky left-3 max-w-2xl whitespace-normal">
                        <RefinanceNote ev={r.refinance} month={r.month} />
                      </div>
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot className="sticky bottom-0 z-10 bg-sunken font-semibold text-ink">
            <tr className="border-t border-line">
              <Td left pin="bg-sunken">
                {active ? <WithInfo label="Subtotal periode" info={HINTS.subtotal} /> : 'Total'}
              </Td>
              {activeTab === 'all' && <Td />}
              <Td>{formatRupiah(sub('installment'))}</Td>
              <Td>{formatRupiah(sub('principal'))}</Td>
              <Td>{formatRupiah(sub('interest'))}</Td>
              <Td muted>{formatPercent(Number((sub('interest') / sub('installment')).toFixed(4)))}</Td>
              {showExtra && <Td>{formatRupiah(sub('prepayment'))}</Td>}
              {showExtra && <Td>{formatRupiah(sub('fee'))}</Td>}
              {showExtra && <Td>{formatRupiah(sub('totalOut'))}</Td>}
              <Td />
              <Td>{formatRupiah(sub('totalOut'))}</Td>
              <Td />
              <Td />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function CsvButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button type="button" variant="secondary" size="sm" onClick={onClick}>
      {children}
    </Button>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-medium tabular-nums text-ink">{value}</dd>
    </div>
  );
}

/** `pin` (a background class) keeps the column in view while scrolling sideways. */
const Th = ({ children, left, pin }: { children: ReactNode; left?: boolean; pin?: string }) => (
  <th className={`px-3 py-2 font-medium whitespace-nowrap ${left ? 'text-left' : ''} ${pin ? `sticky left-0 z-[1] ${pin}` : ''}`}>{children}</th>
);

const Td = ({
  children,
  left,
  strong,
  muted,
  pin,
}: {
  children?: ReactNode;
  left?: boolean;
  strong?: boolean;
  muted?: boolean;
  pin?: string;
}) => (
  <td
    className={`px-3 py-1.5 whitespace-nowrap ${left ? 'text-left' : ''} ${strong ? 'font-medium text-ink' : ''} ${
      muted ? 'text-muted' : ''
    } ${pin ? `sticky left-0 z-[1] ${pin}` : ''}`}
  >
    {children}
  </td>
);

function RefinanceNote({ ev, month }: { ev: RefinanceEvent; month: number }) {
  return (
    <>
      <strong>Take over setelah bulan ke-{month}:</strong> bank baru melunasi sisa pokok {formatRupiah(ev.oldBalance)}
      {ev.cashDown > 0 && <>, dikurangi uang tunai {formatRupiah(ev.cashDown)}</>}. Biaya {formatRupiah(ev.totalCosts)} (penalti{' '}
      {formatRupiah(ev.penalty)}, provisi {formatRupiah(ev.provisi)}, lain-lain {formatRupiah(ev.otherCosts)})
      {ev.financed ? ' ditambahkan ke pinjaman baru' : ' dibayar tunai'}. Plafon bank baru{' '}
      <strong>{formatRupiah(ev.newPrincipal)}</strong>.
    </>
  );
}
