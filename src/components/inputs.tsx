import { useEffect, useId, useState, type ReactNode } from 'react';
import { cleanNumberText, isAllowedChar, parseCleanNumber } from '../lib/numberText';
import { InfoTip } from './InfoTip';
import { Field as JlField } from './ui/field';
import { Input } from './ui/input';

type NumberInputProps = {
  value: number;
  onChange: (n: number) => void;
  /** Max digits after the comma (0 = integers only). */
  decimals?: number;
  /** Show thousands separators (Rp amounts). */
  grouping?: boolean;
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  /** Sets the width. It goes on a wrapper because JLDS styles win over Tailwind classes. */
  className?: string;
  id?: string;
  'aria-label'?: string;
};

function formatValue(n: number, decimals: number, grouping: boolean): string {
  if (!Number.isFinite(n)) return '';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: decimals, useGrouping: grouping }).format(n);
}

/** Text input that only takes numbers, in Indonesian format ("1.500.000", "6,99"). Red when left empty, unless it has a placeholder. */
export function NumberInput({
  value,
  onChange,
  decimals = 0,
  grouping = false,
  prefix,
  suffix,
  className = '',
  ...rest
}: NumberInputProps) {
  const [text, setText] = useState(() => formatValue(value, decimals, grouping));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(formatValue(value, decimals, grouping));
  }, [value, focused, decimals, grouping]);

  return (
    <div className={className}>
      <Input
        {...rest}
        className="gap-1! px-2!"
        prefix={prefix}
        suffix={suffix}
        inputMode={decimals > 0 ? 'decimal' : 'numeric'}
        style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', width: '100%' }}
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        invalid={!focused && text === '' && !rest.placeholder}
        onBeforeInput={(e) => {
          // Stop a wrong key before it lands, so the cursor stays put. Pasted text is cleaned in onChange.
          const typed = (e.nativeEvent as InputEvent).data;
          if (typed?.length === 1 && !isAllowedChar(typed, decimals)) e.preventDefault();
        }}
        onChange={(e) => {
          const clean = cleanNumberText(e.target.value, decimals);
          const n = parseCleanNumber(clean);
          // Integers are re-formatted while typing, so thousands separators appear live.
          setText(decimals === 0 ? formatValue(n, 0, grouping) : clean);
          onChange(n);
        }}
      />
    </div>
  );
}

/** Labelled field; `info` adds an explanation button beside the label. */
export function Field({ label, info, children }: { label: string; info?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <JlField>
      <div className="flex min-h-5 items-center gap-1">
        <label htmlFor={id} className="jl-field__label">
          {label}
        </label>
        {info && <InfoTip label={label}>{info}</InfoTip>}
      </div>
      {children(id)}
    </JlField>
  );
}

/** Months entered as "th" + "bln" (3 th 0 bln → 36). */
export function DurationInput({ months, onChange, label }: { months: number; onChange: (m: number) => void; label: string }) {
  const safe = Number.isFinite(months) ? months : 0;
  const years = Math.floor(safe / 12);
  const rest = safe % 12;
  return (
    <div className="flex items-center gap-1.5">
      <NumberInput
        aria-label={`${label}, tahun`}
        className="w-16"
        value={years}
        suffix="th"
        onChange={(y) => onChange((Number.isFinite(y) ? y : 0) * 12 + rest)}
      />
      <NumberInput
        aria-label={`${label}, bulan`}
        className="w-18"
        value={rest}
        suffix="bln"
        onChange={(m) => onChange(years * 12 + (Number.isFinite(m) ? m : 0))}
      />
    </div>
  );
}
