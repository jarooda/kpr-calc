import { SCHEME_LABELS, type SchemeType } from '../lib/kpr';
import type { SchemeAction } from '../state';

const TYPES: SchemeType[] = ['fixed', 'fixed-floating', 'tiered', 'tiered-floating'];

export function SchemePicker({ value, dispatch }: { value: SchemeType; dispatch: (action: SchemeAction) => void }) {
  return (
    <div role="radiogroup" aria-label="Skema bunga" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {TYPES.map((t) => {
        const active = t === value;
        return (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => dispatch({ type: 'setScheme', scheme: t })}
            className={`min-h-11 cursor-pointer rounded-lg border px-3 py-2 text-left text-sm transition ${
              active
                ? 'border-accent bg-brand-soft font-semibold text-brand'
                : 'border-line bg-card font-medium text-ink hover:border-accent hover:bg-sunken'
            }`}
          >
            {SCHEME_LABELS[t]}
          </button>
        );
      })}
    </div>
  );
}
