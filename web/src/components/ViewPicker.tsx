import type { Dispatch } from 'react';
import type { Action, ScenarioOutcome } from '../state';
import { BASELINE_COLOR, scenarioColor } from './ScenarioPanel';
import { Select } from './ui/select';

/** Choose which schedule Cek bulan and the payment table show. */
export function ViewPicker({
  outcomes,
  value,
  dispatch,
}: {
  outcomes: ScenarioOutcome[];
  value: number | null;
  dispatch: Dispatch<Action>;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      <span className="hidden sm:inline">Tampilkan:</span>
      <span
        className="size-2.5 shrink-0 rounded-full"
        style={{ background: value === null ? BASELINE_COLOR : scenarioColor(outcomes.findIndex((o) => o.scenario.id === value)) }}
      />
      <Select
        size="sm"
        value={value ?? ''}
        onChange={(e) => dispatch({ type: 'viewScenario', id: e.target.value === '' ? null : Number(e.target.value) })}
      >
        <option value="">Tanpa pelunasan</option>
        {outcomes.map((o) => (
          <option key={o.scenario.id} value={o.scenario.id} disabled={!o.ok}>
            {o.scenario.name}
            {o.ok ? '' : ' (ada kesalahan)'}
          </option>
        ))}
      </Select>
    </label>
  );
}
