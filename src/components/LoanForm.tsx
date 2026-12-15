import type { Dispatch } from 'react';
import { HINTS } from '../hints';
import { formatRupiah, toSen } from '../lib/kpr';
import { downPaymentPct, downPaymentRp, type Action, type AppState } from '../state';
import { Card } from './Card';
import { WithInfo } from './InfoTip';
import { Field, NumberInput } from './inputs';
import { Input } from './ui/input';

export function LoanForm({ state, dispatch, plafonRp }: { state: AppState; dispatch: Dispatch<Action>; plafonRp: number }) {
  return (
    <Card title="Data Pinjaman" step={1}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Harga properti">
          {(id) => (
            <NumberInput
              id={id}
              prefix="Rp"
              grouping
              value={state.priceRp}
              onChange={(n) => dispatch({ type: 'setPrice', priceRp: n })}
            />
          )}
        </Field>

        <Field label="Tenor">
          {(id) => (
            <NumberInput
              id={id}
              suffix="tahun"
              value={state.tenorYears}
              onChange={(n) => dispatch({ type: 'setTenorYears', years: n })}
            />
          )}
        </Field>

        <Field label="Uang muka (DP)">
          {(id) => (
            <div className="flex gap-2">
              <NumberInput
                id={id}
                className="w-24 shrink-0"
                suffix="%"
                decimals={2}
                value={Number(downPaymentPct(state).toFixed(2))}
                onChange={(pct) => dispatch({ type: 'setDp', dp: { mode: 'pct', pct } })}
              />
              <NumberInput
                aria-label="Uang muka dalam rupiah"
                className="flex-1"
                prefix="Rp"
                grouping
                value={downPaymentRp(state)}
                onChange={(rp) => dispatch({ type: 'setDp', dp: { mode: 'rp', rp } })}
              />
            </div>
          )}
        </Field>

        <Field label="Bulan angsuran pertama (opsional)" info={HINTS.startYm}>
          {(id) => (
            <Input
              id={id}
              type="month"
              value={state.startYm}
              onChange={(e) => dispatch({ type: 'setStartYm', ym: e.target.value })}
            />
          )}
        </Field>

        <div className="flex items-center justify-between gap-3 border-t border-line-soft pt-4 sm:col-span-2">
          <span className="text-base font-medium">
            <WithInfo label="Plafon kredit" info={HINTS.plafon} />
          </span>
          <output className="text-xl font-semibold tabular-nums text-brand">
            {Number.isFinite(plafonRp) ? formatRupiah(toSen(plafonRp)) : '–'}
          </output>
        </div>
      </div>
    </Card>
  );
}
