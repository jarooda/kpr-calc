import type { RateSegment } from './types';

export type SchemeType = 'fixed' | 'fixed-floating' | 'tiered' | 'tiered-floating';

export const SCHEME_LABELS: Record<SchemeType, string> = {
  fixed: 'Fixed penuh',
  'fixed-floating': 'Fixed + Floating',
  tiered: 'Fixed berjenjang',
  'tiered-floating': 'Berjenjang + Floating',
};

export type Tier = {
  /** Length in months. Ignored for the auto-filled last tier. */
  months: number;
  annualRate: number;
};

export type SchemeInput = {
  type: SchemeType;
  /**
   * Fixed tiers in order.
   * - 'fixed': only tiers[0].annualRate is used; it covers the whole tenor.
   * - 'fixed-floating': exactly 1 tier (the fixed period).
   * - 'tiered' / 'tiered-floating': 1 or more tiers of any length and rate.
   */
  tiers: Tier[];
  /** Assumed floating rate, required for the *-floating types. */
  floatingRate?: number;
  /**
   * Default true: the last segment is "sisa tenor" (auto-filled) — the floating
   * period for *-floating types, or the last tier for 'tiered'.
   * When false every length is explicit and must add up to the tenor.
   */
  autoFillLast?: boolean;
  /** Explicit floating length, used only when autoFillLast is false. */
  floatingMonths?: number;
};

export type BuildSegmentsResult =
  | { ok: true; segments: RateSegment[] }
  | { ok: false; errors: string[] };

const fixed = (months: number, annualRate: number): RateSegment => ({ months, annualRate, kind: 'fixed' });
const floating = (months: number, annualRate: number): RateSegment => ({ months, annualRate, kind: 'floating' });

/** Turn a scheme (what the user picks in the UI) into engine rate segments. */
export function buildSegments(scheme: SchemeInput, tenorMonths: number): BuildSegmentsResult {
  const errors: string[] = [];
  const autoFill = scheme.autoFillLast ?? true;
  const { type, tiers } = scheme;

  if (!Number.isInteger(tenorMonths) || tenorMonths < 1) {
    return { ok: false, errors: ['Tenor minimal 1 bulan.'] };
  }
  if (tiers.length === 0) {
    return { ok: false, errors: ['Minimal harus ada 1 jenjang bunga.'] };
  }
  if (type === 'fixed') {
    return { ok: true, segments: [fixed(tenorMonths, tiers[0]!.annualRate)] };
  }
  if (type === 'fixed-floating' && tiers.length !== 1) {
    errors.push('Fixed + Floating hanya punya 1 periode fixed.');
  }

  const hasFloating = type === 'fixed-floating' || type === 'tiered-floating';
  if (hasFloating && (scheme.floatingRate === undefined || !Number.isFinite(scheme.floatingRate))) {
    errors.push('Isi suku bunga floating.');
  }

  // Tiers whose length the user typed (all of them, except the auto-filled last tier of 'tiered').
  const explicitTiers = !hasFloating && autoFill ? tiers.slice(0, -1) : tiers;
  explicitTiers.forEach((t, i) => {
    if (!Number.isInteger(t.months) || t.months < 1) {
      errors.push(`Jenjang ${i + 1}: lama periode minimal 1 bulan.`);
    }
  });
  const explicitSum = explicitTiers.reduce((acc, t) => acc + t.months, 0);

  let remainder = 0;
  if (autoFill) {
    remainder = tenorMonths - explicitSum;
    if (remainder < 1) {
      const what = hasFloating ? 'periode floating' : `jenjang ${tiers.length}`;
      errors.push(
        `Total jenjang (${explicitSum} bln) harus kurang dari tenor (${tenorMonths} bln) agar masih ada ${what}.`,
      );
    }
  } else {
    const floatingMonths = hasFloating ? (scheme.floatingMonths ?? 0) : 0;
    if (hasFloating && (!Number.isInteger(floatingMonths) || floatingMonths < 1)) {
      errors.push('Periode floating minimal 1 bulan.');
    }
    const total = explicitSum + floatingMonths;
    if (total !== tenorMonths) {
      errors.push(`Total periode (${total} bln) harus sama dengan tenor (${tenorMonths} bln).`);
    }
    remainder = floatingMonths;
  }

  if (errors.length > 0) return { ok: false, errors };

  if (hasFloating) {
    return {
      ok: true,
      segments: [...tiers.map((t) => fixed(t.months, t.annualRate)), floating(remainder, scheme.floatingRate!)],
    };
  }
  // 'tiered'
  const lastTier = tiers[tiers.length - 1]!;
  return {
    ok: true,
    segments: autoFill
      ? [...explicitTiers.map((t) => fixed(t.months, t.annualRate)), fixed(remainder, lastTier.annualRate)]
      : tiers.map((t) => fixed(t.months, t.annualRate)),
  };
}
