import {
  buildSchedule,
  buildSegments,
  LoanValidationError,
  scenarioResult,
  toSen,
  type BuildSegmentsResult,
  type Prepayment,
  type PrepaymentMode,
  type Refinance,
  type Schedule,
  type ScenarioResult,
  type SchemeType,
} from './lib/kpr';

/** UI tier: rates are in percent (4 = 4%), lengths in months. */
export type TierRow = { id: number; months: number; ratePct: number };

/** A rate scheme as edited in the UI (used for the loan and for a refinance's new bank). */
export type SchemeState = {
  type: SchemeType;
  tiers: TierRow[];
  floatingRatePct: number;
  /** Last segment = sisa tenor. */
  autoFillLast: boolean;
  /** Used only when autoFillLast is false. */
  floatingMonths: number;
};

/** One extra payment in a scenario. */
export type PaymentRow = {
  id: number;
  month: number;
  amountRp: number;
  repeat: boolean;
  everyMonths: number;
  /** Last month for a repeating payment; NaN = until the loan is paid off. */
  untilMonth: number;
};

/** Take over to another bank (refinance), as edited in the UI. Percentages are in percent. */
export type RefinanceRow = {
  /** Take over right after this month's installment. */
  month: number;
  newTenorMonths: number;
  scheme: SchemeState;
  oldPenaltyPct: number;
  provisiPct: number;
  otherCostsRp: number;
  /** true: costs are added to the new loan; false: paid in cash. */
  financeCosts: boolean;
  cashDownRp: number;
};

/** A scenario: extra payments (one mode and fee for all) and/or a take over. */
export type ScenarioRow = {
  id: number;
  name: string;
  mode: PrepaymentMode;
  /** Biaya pelunasan in percent (2 = 2%), paid on top. */
  feePct: number;
  payments: PaymentRow[];
  refinance: RefinanceRow | null;
};

export const MAX_SCENARIOS = 4;

export type DownPayment = { mode: 'pct'; pct: number } | { mode: 'rp'; rp: number };

export type AppState = {
  /** Harga properti, whole rupiah. */
  priceRp: number;
  dp: DownPayment;
  tenorYears: number;
  /** First payment month "YYYY-MM", or '' to show month numbers only. */
  startYm: string;
  scheme: SchemeState;
  scenarios: ScenarioRow[];
  /** Scenario shown in Cek bulan and the payment table; null = no extra payment. */
  viewScenarioId: number | null;
};

let nextId = 1;
export const newTier = (months: number, ratePct: number): TierRow => ({ id: nextId++, months, ratePct });
export const newPayment = (month: number, amountRp: number): PaymentRow => ({
  id: nextId++,
  month,
  amountRp,
  repeat: false,
  everyMonths: 12,
  untilMonth: NaN,
});
export const newScenario = (
  name: string,
  mode: PrepaymentMode,
  feePct: number,
  payments: PaymentRow[],
  refinance: RefinanceRow | null = null,
): ScenarioRow => ({ id: nextId++, name, mode, feePct, payments, refinance });

/** Typical take over: new bank fixed 3 th, then floating. */
export const newRefinance = (month: number, newTenorMonths: number): RefinanceRow => ({
  month,
  newTenorMonths,
  scheme: {
    type: 'fixed-floating',
    tiers: [newTier(36, 5)],
    floatingRatePct: 10,
    autoFillLast: true,
    floatingMonths: Math.max(newTenorMonths - 36, 1),
  },
  oldPenaltyPct: 1,
  provisiPct: 1,
  otherCostsRp: 5_000_000,
  financeCosts: false,
  cashDownRp: 0,
});

const cloneScheme = (s: SchemeState): SchemeState => ({ ...s, tiers: s.tiers.map((t) => ({ ...t, id: nextId++ })) });

const SCENARIO_LETTERS = 'ABCDEFGH';

export const initialState: AppState = {
  priceRp: 625_000_000,
  dp: { mode: 'pct', pct: 20 },
  tenorYears: 15,
  startYm: '',
  scheme: {
    type: 'tiered-floating',
    tiers: [newTier(36, 4), newTier(24, 6), newTier(60, 8)],
    floatingRatePct: 11,
    autoFillLast: true,
    floatingMonths: 60,
  },
  scenarios: [
    newScenario('Skenario A', 'reduce-installment', 2, [newPayment(37, 100_000_000)]),
    newScenario('Skenario B', 'reduce-tenor', 2, [newPayment(37, 100_000_000)]),
    newScenario('Skenario C', 'reduce-tenor', 0, [], newRefinance(60, 120)),
  ],
  viewScenarioId: null,
};

/** Actions that edit a rate scheme (the loan's, or a refinance's new bank). */
export type SchemeAction =
  | { type: 'setScheme'; scheme: SchemeType }
  | { type: 'setFloatingRate'; pct: number }
  | { type: 'setAutoFill'; on: boolean }
  | { type: 'setFloatingMonths'; months: number }
  | { type: 'updateTier'; id: number; patch: Partial<Omit<TierRow, 'id'>> }
  | { type: 'addTier' }
  | { type: 'removeTier'; id: number }
  | { type: 'moveTier'; id: number; dir: -1 | 1 };

const SCHEME_ACTIONS = new Set<string>([
  'setScheme',
  'setFloatingRate',
  'setAutoFill',
  'setFloatingMonths',
  'updateTier',
  'addTier',
  'removeTier',
  'moveTier',
]);

export type Action =
  | SchemeAction
  | { type: 'load'; state: AppState }
  | { type: 'setPrice'; priceRp: number }
  | { type: 'setDp'; dp: DownPayment }
  | { type: 'setTenorYears'; years: number }
  | { type: 'setStartYm'; ym: string }
  | { type: 'addScenario' }
  | { type: 'duplicateScenario'; id: number }
  | { type: 'removeScenario'; id: number }
  | { type: 'updateScenario'; id: number; patch: Partial<Omit<ScenarioRow, 'id' | 'payments' | 'refinance'>> }
  | { type: 'addPayment'; scenarioId: number }
  | { type: 'removePayment'; scenarioId: number; id: number }
  | { type: 'updatePayment'; scenarioId: number; id: number; patch: Partial<Omit<PaymentRow, 'id'>> }
  | { type: 'setRefinance'; scenarioId: number; on: boolean }
  | { type: 'updateRefinance'; scenarioId: number; patch: Partial<Omit<RefinanceRow, 'scheme'>> }
  | { type: 'refinanceScheme'; scenarioId: number; action: SchemeAction }
  | { type: 'viewScenario'; id: number | null };

export function schemeReducer(s: SchemeState, action: SchemeAction): SchemeState {
  switch (action.type) {
    case 'setScheme':
      // Make sure every scheme has at least the tiers it needs.
      return { ...s, type: action.scheme, tiers: s.tiers.length > 0 ? s.tiers : [newTier(36, 5)] };
    case 'setFloatingRate':
      return { ...s, floatingRatePct: action.pct };
    case 'setAutoFill':
      return { ...s, autoFillLast: action.on };
    case 'setFloatingMonths':
      return { ...s, floatingMonths: action.months };
    case 'updateTier':
      return { ...s, tiers: s.tiers.map((t) => (t.id === action.id ? { ...t, ...action.patch } : t)) };
    case 'addTier': {
      const last = s.tiers[s.tiers.length - 1];
      return { ...s, tiers: [...s.tiers, newTier(12, last ? last.ratePct + 1 : 5)] };
    }
    case 'removeTier':
      return s.tiers.length <= 1 ? s : { ...s, tiers: s.tiers.filter((t) => t.id !== action.id) };
    case 'moveTier': {
      const i = s.tiers.findIndex((t) => t.id === action.id);
      const j = i + action.dir;
      if (i < 0 || j < 0 || j >= s.tiers.length) return s;
      const tiers = [...s.tiers];
      [tiers[i], tiers[j]] = [tiers[j]!, tiers[i]!];
      return { ...s, tiers };
    }
  }
}

const isSchemeAction = (a: Action): a is SchemeAction => SCHEME_ACTIONS.has(a.type);

export function reducer(state: AppState, action: Action): AppState {
  if (isSchemeAction(action)) {
    const scheme = schemeReducer(state.scheme, action);
    return scheme === state.scheme ? state : { ...state, scheme };
  }

  const mapScenario = (id: number, f: (sc: ScenarioRow) => ScenarioRow): AppState => ({
    ...state,
    scenarios: state.scenarios.map((sc) => (sc.id === id ? f(sc) : sc)),
  });
  const freeName = () =>
    `Skenario ${[...SCENARIO_LETTERS].find((l) => !state.scenarios.some((sc) => sc.name === `Skenario ${l}`)) ?? state.scenarios.length + 1}`;

  switch (action.type) {
    case 'load':
      return action.state;
    case 'addScenario':
      if (state.scenarios.length >= MAX_SCENARIOS) return state;
      return {
        ...state,
        scenarios: [...state.scenarios, newScenario(freeName(), 'reduce-tenor', 0, [newPayment(12, 50_000_000)])],
      };
    case 'duplicateScenario': {
      const src = state.scenarios.find((sc) => sc.id === action.id);
      if (!src || state.scenarios.length >= MAX_SCENARIOS) return state;
      const copy = newScenario(
        freeName(),
        src.mode,
        src.feePct,
        src.payments.map((p) => ({ ...p, id: nextId++ })),
        src.refinance ? { ...src.refinance, scheme: cloneScheme(src.refinance.scheme) } : null,
      );
      return { ...state, scenarios: [...state.scenarios, copy] };
    }
    case 'removeScenario':
      return {
        ...state,
        scenarios: state.scenarios.filter((sc) => sc.id !== action.id),
        viewScenarioId: state.viewScenarioId === action.id ? null : state.viewScenarioId,
      };
    case 'updateScenario':
      return mapScenario(action.id, (sc) => ({ ...sc, ...action.patch }));
    case 'addPayment':
      return mapScenario(action.scenarioId, (sc) => {
        const last = sc.payments[sc.payments.length - 1];
        const month = last && Number.isFinite(last.month) ? last.month + 12 : 12;
        return { ...sc, payments: [...sc.payments, newPayment(month, last?.amountRp ?? 50_000_000)] };
      });
    case 'removePayment':
      return mapScenario(action.scenarioId, (sc) => ({ ...sc, payments: sc.payments.filter((p) => p.id !== action.id) }));
    case 'updatePayment':
      return mapScenario(action.scenarioId, (sc) => ({
        ...sc,
        payments: sc.payments.map((p) => (p.id === action.id ? { ...p, ...action.patch } : p)),
      }));
    case 'setRefinance':
      return mapScenario(action.scenarioId, (sc) => {
        if (!action.on) return { ...sc, refinance: null };
        if (sc.refinance) return sc;
        // Default: take over at the end of the first fixed phase (or year 3), new tenor = remaining tenor.
        const tenor = Math.round(state.tenorYears * 12);
        const firstFixed = state.scheme.type === 'fixed' ? 36 : (state.scheme.tiers[0]?.months ?? 36);
        const month = Math.min(Math.max(firstFixed, 1), Math.max(tenor - 1, 1));
        return { ...sc, refinance: newRefinance(month, Math.max(tenor - month, 1)) };
      });
    case 'updateRefinance':
      return mapScenario(action.scenarioId, (sc) => (sc.refinance ? { ...sc, refinance: { ...sc.refinance, ...action.patch } } : sc));
    case 'refinanceScheme':
      return mapScenario(action.scenarioId, (sc) =>
        sc.refinance ? { ...sc, refinance: { ...sc.refinance, scheme: schemeReducer(sc.refinance.scheme, action.action) } } : sc,
      );
    case 'viewScenario':
      return { ...state, viewScenarioId: action.id };
    case 'setPrice':
      return { ...state, priceRp: action.priceRp };
    case 'setDp':
      return { ...state, dp: action.dp };
    case 'setTenorYears':
      return { ...state, tenorYears: action.years };
    case 'setStartYm':
      return { ...state, startYm: action.ym };
  }
}

/** Tiers actually used by the chosen scheme. */
export function activeTiers(scheme: SchemeState): TierRow[] {
  const { type, tiers } = scheme;
  return type === 'fixed' || type === 'fixed-floating' ? tiers.slice(0, 1) : tiers;
}

/** UI scheme → engine rate segments over `tenorMonths`. */
export function schemeSegments(scheme: SchemeState, tenorMonths: number): BuildSegmentsResult {
  return buildSegments(
    {
      type: scheme.type,
      tiers: activeTiers(scheme).map((t) => ({ months: t.months, annualRate: t.ratePct / 100 })),
      floatingRate: scheme.floatingRatePct / 100,
      autoFillLast: scheme.autoFillLast,
      floatingMonths: scheme.floatingMonths,
    },
    tenorMonths,
  );
}

export function downPaymentRp(state: AppState): number {
  return state.dp.mode === 'pct' ? Math.round((state.priceRp * state.dp.pct) / 100) : state.dp.rp;
}

export function downPaymentPct(state: AppState): number {
  if (state.dp.mode === 'pct') return state.dp.pct;
  return state.priceRp > 0 ? (state.dp.rp / state.priceRp) * 100 : 0;
}

export type Derived =
  | { ok: true; plafonRp: number; tenorMonths: number; schedule: Schedule }
  | { ok: false; plafonRp: number; tenorMonths: number; errors: string[] };

/** Turn the form into a schedule, or a list of errors to show. */
export function derive(state: AppState): Derived {
  const plafonRp = state.priceRp - downPaymentRp(state);
  const tenorMonths = Math.round(state.tenorYears * 12);
  const errors: string[] = [];

  if (!(state.priceRp > 0)) errors.push('Isi harga properti.');
  if (downPaymentRp(state) < 0) errors.push('Uang muka tidak boleh negatif.');
  if (plafonRp <= 0) errors.push('Uang muka harus lebih kecil dari harga properti.');
  if (!Number.isInteger(state.tenorYears) || state.tenorYears < 1 || state.tenorYears > 35) {
    errors.push('Tenor harus 1–35 tahun.');
  }
  if (errors.length > 0) return { ok: false, plafonRp, tenorMonths, errors };

  const built = schemeSegments(state.scheme, tenorMonths);
  if (!built.ok) return { ok: false, plafonRp, tenorMonths, errors: built.errors };

  try {
    const schedule = buildSchedule({ principal: toSen(plafonRp), tenorMonths, segments: built.segments });
    return { ok: true, plafonRp, tenorMonths, schedule };
  } catch (e) {
    if (e instanceof LoanValidationError) return { ok: false, plafonRp, tenorMonths, errors: e.errors };
    throw e;
  }
}

/**
 * Month length shown for each active tier, plus the floating row.
 * Auto-filled segments show the remainder (may be ≤ 0 when tiers do not fit).
 */
export function displayedLengths(scheme: SchemeState, tenorMonths: number): { tiers: number[]; floating?: number } {
  const { type, autoFillLast, floatingMonths } = scheme;
  const tiers = activeTiers(scheme).map((t) => t.months);
  if (type === 'fixed') return { tiers: [tenorMonths] };
  const hasFloating = type !== 'tiered';
  if (!autoFillLast) return { tiers, floating: hasFloating ? floatingMonths : undefined };
  if (hasFloating) {
    return { tiers, floating: tenorMonths - tiers.reduce((a, b) => a + b, 0) };
  }
  const rest = tenorMonths - tiers.slice(0, -1).reduce((a, b) => a + b, 0);
  return { tiers: [...tiers.slice(0, -1), rest] };
}

/** UI scenario → engine prepayments (rupiah → sen, % → decimal). */
export function toPrepayments(sc: ScenarioRow): Prepayment[] {
  return sc.payments.map((p) => ({
    month: p.month,
    amount: toSen(p.amountRp),
    mode: sc.mode,
    feePct: sc.feePct / 100,
    recurring: p.repeat
      ? { everyMonths: p.everyMonths, until: Number.isFinite(p.untilMonth) ? p.untilMonth : undefined }
      : undefined,
  }));
}

/** UI refinance → engine refinance, or errors (Bahasa Indonesia). */
export function toRefinance(r: RefinanceRow): { ok: true; refinance: Refinance } | { ok: false; errors: string[] } {
  const built = schemeSegments(r.scheme, r.newTenorMonths);
  if (!built.ok) return { ok: false, errors: built.errors.map((e) => `Bank baru: ${e}`) };
  const num = (v: number) => (Number.isFinite(v) ? v : NaN);
  return {
    ok: true,
    refinance: {
      month: r.month,
      newTenorMonths: r.newTenorMonths,
      segments: built.segments,
      oldPenaltyPct: num(r.oldPenaltyPct) / 100,
      provisiPct: num(r.provisiPct) / 100,
      otherCosts: toSen(Number.isFinite(r.otherCostsRp) ? r.otherCostsRp : 0),
      financeCosts: r.financeCosts,
      cashDown: toSen(Number.isFinite(r.cashDownRp) ? r.cashDownRp : 0),
    },
  };
}

export type ScenarioOutcome = { scenario: ScenarioRow } & ({ ok: true; result: ScenarioResult } | { ok: false; errors: string[] });

/** Compare every scenario with the baseline; a bad scenario reports errors without breaking the others. */
export function deriveScenarios(state: AppState, baseline: Schedule): ScenarioOutcome[] {
  return state.scenarios.map((scenario) => {
    if (scenario.payments.length === 0 && !scenario.refinance) {
      return { scenario, ok: false, errors: ['Tambahkan minimal 1 pembayaran ekstra atau take over.'] };
    }
    const fee = scenario.feePct;
    if (scenario.payments.length > 0 && (!Number.isFinite(fee) || fee < 0 || fee >= 100)) {
      return { scenario, ok: false, errors: ['Biaya harus antara 0% dan 100%.'] };
    }
    let refinance: Refinance | undefined;
    if (scenario.refinance) {
      const r = toRefinance(scenario.refinance);
      if (!r.ok) return { scenario, ok: false, errors: r.errors };
      refinance = r.refinance;
    }
    try {
      return {
        scenario,
        ok: true,
        result: scenarioResult(baseline, { name: scenario.name, prepayments: toPrepayments(scenario), refinance }),
      };
    } catch (e) {
      if (e instanceof LoanValidationError) return { scenario, ok: false, errors: e.errors };
      throw e;
    }
  });
}
