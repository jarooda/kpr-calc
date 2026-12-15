import type { Dispatch, ReactNode } from 'react';
import { HINTS } from '../hints';
import { formatDuration, formatRupiah, toSen, type PrepaymentMode, type Schedule } from '../lib/kpr';
import { MAX_SCENARIOS, type Action, type PaymentRow, type RefinanceRow, type ScenarioOutcome, type SchemeAction } from '../state';
import { CloseIcon } from './icons';
import { InfoTip, WithInfo } from './InfoTip';
import { DurationInput, NumberInput } from './inputs';
import { SchemePicker } from './SchemePicker';
import { SegmentEditor } from './SegmentEditor';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
import { IconButton } from './ui/icon-button';
import { SegmentedControl } from './ui/segmented-control';

/** Validated categorical slots 1–4 (dataviz reference palette); baseline is neutral gray. */
export const SCENARIO_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600'];
export const BASELINE_COLOR = '#64748b';

export const scenarioColor = (index: number) => SCENARIO_COLORS[index % SCENARIO_COLORS.length]!;

export function ScenarioPanel({
  outcomes,
  baseline,
  dispatch,
}: {
  outcomes: ScenarioOutcome[];
  baseline: Schedule;
  dispatch: Dispatch<Action>;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {outcomes.map((o, i) => (
          <ScenarioCard key={o.scenario.id} outcome={o} index={i} baseline={baseline} dispatch={dispatch} canDuplicate={outcomes.length < MAX_SCENARIOS} />
        ))}
        {outcomes.length < MAX_SCENARIOS && (
          <Button type="button" variant="secondary" className="self-start justify-self-start" onClick={() => dispatch({ type: 'addScenario' })}>
            + Tambah skenario ({outcomes.length}/{MAX_SCENARIOS})
          </Button>
        )}
      </div>
    </div>
  );
}

function ScenarioCard({
  outcome,
  index,
  baseline,
  dispatch,
  canDuplicate,
}: {
  outcome: ScenarioOutcome;
  index: number;
  baseline: Schedule;
  dispatch: Dispatch<Action>;
  canDuplicate: boolean;
}) {
  const sc = outcome.scenario;
  const schedule = outcome.ok ? outcome.result.schedule : baseline;
  const update = (patch: Parameters<typeof updateScenario>[1]) => dispatch(updateScenario(sc.id, patch));

  return (
    <div
      className={`rounded-lg border border-line bg-card p-3 sm:p-4 ${sc.refinance ? 'lg:col-span-2' : ''}`}
      style={{ borderTop: `4px solid ${scenarioColor(index)}` }}
    >
      <div className="flex items-center gap-2">
        <input
          aria-label="Nama skenario"
          className="scenario-name min-w-0 flex-1 rounded-md border border-transparent px-1.5 py-1 font-semibold text-ink hover:border-line focus:border-accent"
          value={sc.name}
          onChange={(e) => update({ name: e.target.value })}
        />
        {canDuplicate && (
          <SmallButton label={`Salin ${sc.name}`} onClick={() => dispatch({ type: 'duplicateScenario', id: sc.id })}>
            Salin
          </SmallButton>
        )}
        <SmallButton label={`Hapus ${sc.name}`} onClick={() => dispatch({ type: 'removeScenario', id: sc.id })}>
          Hapus
        </SmallButton>
      </div>

      <div>
        <section className="mt-3">
          <h4 className="text-sm font-semibold text-ink">Pembayaran ekstra</h4>
          {sc.payments.length > 0 && (
            <>
              <div className="mt-2 flex flex-wrap items-end gap-3">
                <div className="flex max-w-full items-center gap-1">
                  <SegmentedControl
                    aria-label="Mode pelunasan"
                    options={[
                      { value: 'reduce-installment', label: 'Kurangi angsuran' },
                      { value: 'reduce-tenor', label: 'Percepat tenor' },
                    ]}
                    value={sc.mode}
                    onChange={(mode) => update({ mode: mode as PrepaymentMode })}
                  />
                  <InfoTip label="Mode pelunasan">
                    {HINTS.mode}
                    {sc.refinance && ' Berlaku di bank lama dan bank baru.'}
                  </InfoTip>
                </div>
                <div className="flex items-center gap-2 text-sm text-ink">
                  <WithInfo label="Biaya pelunasan" info={HINTS.prepayFee} />
                  <NumberInput aria-label="Biaya pelunasan" className="w-20" decimals={2} suffix="%" value={sc.feePct} onChange={(feePct) => update({ feePct })} />
                </div>
              </div>
            </>
          )}

          <div className="mt-2 space-y-2">
            {sc.payments.map((p, i) => (
              <PaymentEditor key={p.id} payment={p} index={i} scenarioId={sc.id} schedule={schedule} feePct={sc.feePct} dispatch={dispatch} />
            ))}
            <Button type="button" variant="subtle" size="sm" onClick={() => dispatch({ type: 'addPayment', scenarioId: sc.id })}>
              + Tambah pembayaran ekstra
            </Button>
          </div>
        </section>

        <section className="mt-4 border-t border-line-soft pt-4">
          <div className="flex items-center gap-1">
            <Checkbox
              label={<span className="font-semibold">Take over ke bank lain (refinance)</span>}
              checked={sc.refinance !== null}
              onChange={(e) => dispatch({ type: 'setRefinance', scenarioId: sc.id, on: e.target.checked })}
            />
            <InfoTip label="Take over">{HINTS.takeOver}</InfoTip>
          </div>
          {sc.refinance && (
            <RefinanceEditor
              refinance={sc.refinance}
              scenarioId={sc.id}
              baseline={baseline}
              schedule={schedule}
              dispatch={dispatch}
            />
          )}
        </section>
      </div>

      {outcome.ok ? (
        <Insight outcome={outcome} baseline={baseline} />
      ) : (
        <Alert tone="danger" role="alert" className="mt-4" title="Periksa kembali isian">
          <ul className="list-disc pl-4">
            {outcome.errors.map((e) => (
              <li key={e}>{e.replace(/^Pelunasan (\d+):/, 'Pembayaran $1:')}</li>
            ))}
          </ul>
        </Alert>
      )}
    </div>
  );
}

const updateScenario = (id: number, patch: Extract<Action, { type: 'updateScenario' }>['patch']): Action => ({
  type: 'updateScenario',
  id,
  patch,
});

function PaymentEditor({
  payment: p,
  index,
  scenarioId,
  schedule,
  feePct,
  dispatch,
}: {
  payment: PaymentRow;
  index: number;
  scenarioId: number;
  schedule: Schedule;
  feePct: number;
  dispatch: Dispatch<Action>;
}) {
  const update = (patch: Partial<Omit<PaymentRow, 'id'>>) => dispatch({ type: 'updatePayment', scenarioId, id: p.id, patch });
  const row = schedule.rows[p.month - 1];
  // Balance right before this extra payment (after that month's installment).
  const balanceBefore = row ? row.closingBalance + row.prepayment : undefined;
  const fee = Number.isFinite(p.amountRp) && Number.isFinite(feePct) ? (p.amountRp * feePct) / 100 : NaN;

  return (
    <div className="border-b border-line-soft pb-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-muted">
          Bulan ke-
          <NumberInput aria-label={`Pembayaran ${index + 1}, bulan ke-`} className="w-20" value={p.month} onChange={(month) => update({ month })} />
        </label>
        <label className="flex min-w-32 flex-1 flex-col gap-1 text-xs text-muted">
          Jumlah ekstra
          <NumberInput aria-label={`Pembayaran ${index + 1}, jumlah`} prefix="Rp" grouping value={p.amountRp} onChange={(amountRp) => update({ amountRp })} />
        </label>
        <IconButton
          type="button"
          aria-label={`Hapus pembayaran ${index + 1}`}
          onClick={() => dispatch({ type: 'removePayment', scenarioId, id: p.id })}
        >
          <CloseIcon />
        </IconButton>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted">
        <Checkbox label="Berulang" checked={p.repeat} onChange={(e) => update({ repeat: e.target.checked })} />
        {p.repeat && (
          <>
            <span className="flex items-center gap-1.5">
              setiap
              <NumberInput aria-label={`Pembayaran ${index + 1}, setiap`} className="w-16" value={p.everyMonths} onChange={(everyMonths) => update({ everyMonths })} />
              bln
            </span>
            <span className="flex items-center gap-1.5">
              sampai bln
              <NumberInput aria-label={`Pembayaran ${index + 1}, sampai bulan`} className="w-20" placeholder="lunas" value={p.untilMonth} onChange={(untilMonth) => update({ untilMonth })} />
            </span>
          </>
        )}
      </div>

      <p className="mt-2 text-xs text-muted">
        {balanceBefore !== undefined && <>Sisa pokok saat itu {formatRupiah(balanceBefore)}. </>}
        {Number.isFinite(fee) && fee > 0 && (
          <>
            Uang keluar {formatRupiah(toSen(p.amountRp + fee))} (biaya {formatRupiah(toSen(fee))}){p.repeat ? ' per pembayaran' : ''}.
          </>
        )}
      </p>
    </div>
  );
}

function Insight({ outcome, baseline }: { outcome: Extract<ScenarioOutcome, { ok: true }>; baseline: Schedule }) {
  const r = outcome.result;
  const refiRow = r.schedule.rows.find((row) => row.refinance);
  if (refiRow) {
    const ev = refiRow.refinance!;
    // What the old bank would have charged the month after the take over.
    const without = baseline.rows[refiRow.month]?.installment;
    const base = r.schedule.input.tenorMonths;
    return (
      <Alert tone={r.netSaving >= 0 ? 'success' : 'danger'} role="note" className="mt-4">
        Take over setelah bulan ke-{refiRow.month}: plafon bank baru {formatRupiah(ev.newPrincipal)}, biaya{' '}
        {formatRupiah(ev.totalCosts)}
        {ev.financed ? ' (masuk pinjaman)' : ' (tunai)'}
        {r.installmentAfterRefinance !== undefined && (
          <>
            , angsuran bulan ke-{refiRow.month + 1} <strong>{formatRupiah(r.installmentAfterRefinance)}</strong>
            {without !== undefined && <> (tanpa take over {formatRupiah(without)})</>}
          </>
        )}
        {r.payoffMonth !== base && (
          <>
            , lunas {formatDuration(base)} → <strong>{formatDuration(r.payoffMonth)}</strong>
          </>
        )}
        {r.totalPrepaid > 0 && <>, ekstra {formatRupiah(r.totalPrepaid)}</>}. Bunga dihemat {formatRupiah(r.interestSaved)},{' '}
        {r.netSaving >= 0 ? (
          <>
            hemat bersih <strong>{formatRupiah(r.netSaving)}</strong>.
          </>
        ) : (
          <>
            justru <strong className="text-danger">rugi {formatRupiah(-r.netSaving)}</strong> setelah biaya.
          </>
        )}
      </Alert>
    );
  }
  const base = r.schedule.input.tenorMonths;
  const payments = r.schedule.rows.filter((row) => row.prepayment > 0);
  const what =
    payments.length === 1
      ? `Bayar ekstra ${formatRupiah(r.totalPrepaid)} di bulan ke-${payments[0]!.month}`
      : `Bayar ekstra total ${formatRupiah(r.totalPrepaid)} (${payments.length}×)`;
  return (
    <Alert tone={r.netSaving >= 0 ? 'success' : 'danger'} role="note" className="mt-4">
      {what}
      {r.totalFee > 0 && <> + biaya {formatRupiah(r.totalFee)} = uang keluar {formatRupiah(r.prepayCashOut)}</>}:{' '}
      {r.monthsSaved > 0 ? (
        <>
          tenor {formatDuration(base)} → <strong>{formatDuration(r.payoffMonth)}</strong>,{' '}
        </>
      ) : (
        r.installmentAfterFirstPrepay !== undefined && (
          <>
            angsuran turun ke <strong>{formatRupiah(r.installmentAfterFirstPrepay)}</strong>,{' '}
          </>
        )
      )}
      bunga dihemat {formatRupiah(r.interestSaved)}, hemat bersih <strong>{formatRupiah(r.netSaving)}</strong>.
    </Alert>
  );
}

function SmallButton({ label, onClick, children }: { label: string; onClick: () => void; children: string }) {
  return (
    <Button type="button" variant="ghost" size="sm" aria-label={label} onClick={onClick}>
      {children}
    </Button>
  );
}

function RefinanceEditor({
  refinance: r,
  scenarioId,
  baseline,
  schedule,
  dispatch,
}: {
  refinance: RefinanceRow;
  scenarioId: number;
  baseline: Schedule;
  schedule: Schedule;
  dispatch: Dispatch<Action>;
}) {
  const update = (patch: Partial<Omit<RefinanceRow, 'scheme'>>) => dispatch({ type: 'updateRefinance', scenarioId, patch });
  const schemeDispatch = (action: SchemeAction) => dispatch({ type: 'refinanceScheme', scenarioId, action });
  const oldTenor = baseline.input.tenorMonths;
  const remaining = Number.isInteger(r.month) ? oldTenor - r.month : NaN;
  const ev = schedule.rows.find((row) => row.refinance)?.refinance;
  // Balance at the take over month, from this scenario when valid, else from the plain loan.
  const row = schedule.rows[r.month - 1];
  const balance = ev?.oldBalance ?? (row ? row.closingBalance : undefined);

  return (
    <div className="mt-3 space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-muted">
          Setelah bulan ke-
          <NumberInput aria-label="Take over setelah bulan ke-" className="w-20" value={r.month} onChange={(month) => update({ month })} />
        </label>
        <div className="flex flex-col gap-1 text-xs text-muted">
          Tenor bank baru
          <div className="flex flex-wrap items-center gap-2">
            <DurationInput label="Tenor bank baru" months={r.newTenorMonths} onChange={(newTenorMonths) => update({ newTenorMonths })} />
            {Number.isFinite(remaining) && remaining >= 1 && r.newTenorMonths !== remaining && (
              <Button type="button" variant="ghost" size="sm" onClick={() => update({ newTenorMonths: remaining })}>
                = sisa tenor ({formatDuration(remaining)})
              </Button>
            )}
          </div>
        </div>
      </div>
      {balance !== undefined && (
        <p className="text-xs text-muted">
          Sisa pokok di bank lama saat itu <strong>{formatRupiah(balance)}</strong>
          {Number.isFinite(remaining) && remaining >= 1 && <> · sisa tenor lama {formatDuration(remaining)}</>}.
        </p>
      )}

      <div>
        <h5 className="mb-2 text-sm font-medium text-ink">
          <WithInfo label="Skema bunga bank baru" info={HINTS.schemes} />
        </h5>
        <div className="space-y-3">
          <SchemePicker value={r.scheme.type} dispatch={schemeDispatch} />
          <SegmentEditor scheme={r.scheme} dispatch={schemeDispatch} tenorMonths={Number.isFinite(r.newTenorMonths) ? r.newTenorMonths : 0} />
        </div>
      </div>

      <div>
        <h5 className="mb-2 text-sm font-medium text-ink">Biaya take over</h5>
        <div className="grid grid-cols-1 gap-x-8 gap-y-2 lg:grid-cols-2">
          <CostRow label="Penalti bank lama" info={HINTS.oldPenalty}>
            <NumberInput aria-label="Penalti bank lama" className="w-24 shrink-0" decimals={2} suffix="%" value={r.oldPenaltyPct} onChange={(oldPenaltyPct) => update({ oldPenaltyPct })} />
          </CostRow>
          <CostRow label="Provisi bank baru" info={HINTS.provisi}>
            <NumberInput aria-label="Provisi bank baru" className="w-24 shrink-0" decimals={2} suffix="%" value={r.provisiPct} onChange={(provisiPct) => update({ provisiPct })} />
          </CostRow>
          <CostRow label="Biaya lain" info={HINTS.otherCosts}>
            <NumberInput aria-label="Biaya lain" className="w-40 shrink-0" prefix="Rp" grouping value={r.otherCostsRp} onChange={(otherCostsRp) => update({ otherCostsRp })} />
          </CostRow>
          <CostRow label="Uang tunai saat take over" info={HINTS.cashDown}>
            <NumberInput aria-label="Uang tunai saat take over" className="w-40 shrink-0" prefix="Rp" grouping value={r.cashDownRp} onChange={(cashDownRp) => update({ cashDownRp })} />
          </CostRow>
          <div className="lg:col-span-2">
            <Checkbox
              label="Tambahkan biaya ke pinjaman baru"
              checked={r.financeCosts}
              onChange={(e) => update({ financeCosts: e.target.checked })}
            />
          </div>
        </div>
        {ev && (
          <p className="mt-2 text-xs text-muted">
            Penalti {formatRupiah(ev.penalty)} + provisi {formatRupiah(ev.provisi)} + lain-lain {formatRupiah(ev.otherCosts)} ={' '}
            <strong>{formatRupiah(ev.totalCosts)}</strong>
            {ev.financed ? ' masuk ke pinjaman baru' : ' dibayar tunai'}. Plafon bank baru <strong>{formatRupiah(ev.newPrincipal)}</strong>.
          </p>
        )}
      </div>
    </div>
  );
}

const CostRow = ({ label, info, children }: { label: string; info: string; children: ReactNode }) => (
  <div className="flex items-center justify-between gap-2 text-sm text-ink">
    <WithInfo label={label} info={info} />
    {children}
  </div>
);
