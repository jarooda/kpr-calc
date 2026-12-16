import type { PrepaymentMode, SchemeType } from './lib/kpr';
import {
  initialState,
  MAX_SCENARIOS,
  newPayment,
  newScenario,
  newTier,
  type AppState,
  type DownPayment,
  type PaymentRow,
  type RefinanceRow,
  type ScenarioRow,
  type SchemeState,
} from './state';

const STORAGE_KEY = 'kpr-calc:v1';
const HASH_PREFIX = '#s=';
const VERSION = 1;
/** Limits for data from links or storage, which may be edited or broken. */
const MAX_ROWS = 60;
const MAX_LINK_LENGTH = 100_000;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Empty inputs are NaN, which JSON stores as null. Anything that is not a finite number reads back as empty. */
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj).slice(0, MAX_ROWS) : []);

const SCHEMES: SchemeType[] = ['fixed', 'fixed-floating', 'tiered', 'tiered-floating'];
const MODES: PrepaymentMode[] = ['reduce-tenor', 'reduce-installment'];

/** viewScenarioId is saved as a position, because ids are recreated on load. */
export function serialize(state: AppState): string {
  const view = state.scenarios.findIndex((s) => s.id === state.viewScenarioId);
  return JSON.stringify({ v: VERSION, ...state, viewScenarioId: undefined, view });
}

function readScheme(v: unknown): SchemeState | null {
  if (!isObj(v) || !SCHEMES.includes(v.type as SchemeType)) return null;
  const tiers = list(v.tiers).map((t) => newTier(num(t.months), num(t.ratePct)));
  if (tiers.length === 0) return null;
  return {
    type: v.type as SchemeType,
    tiers,
    floatingRatePct: num(v.floatingRatePct),
    autoFillLast: v.autoFillLast !== false,
    floatingMonths: num(v.floatingMonths),
  };
}

function readPayment(p: Obj): PaymentRow {
  return {
    ...newPayment(num(p.month), num(p.amountRp)),
    repeat: p.repeat === true,
    everyMonths: num(p.everyMonths),
    untilMonth: num(p.untilMonth),
  };
}

function readRefinance(v: unknown): RefinanceRow | null {
  if (!isObj(v)) return null;
  const scheme = readScheme(v.scheme);
  if (!scheme) return null;
  return {
    month: num(v.month),
    newTenorMonths: num(v.newTenorMonths),
    scheme,
    oldPenaltyPct: num(v.oldPenaltyPct),
    provisiPct: num(v.provisiPct),
    otherCostsRp: num(v.otherCostsRp),
    financeCosts: v.financeCosts === true,
    cashDownRp: num(v.cashDownRp),
  };
}

function readScenario(s: Obj): ScenarioRow {
  return newScenario(
    typeof s.name === 'string' ? s.name.slice(0, 80) : 'Skenario',
    MODES.includes(s.mode as PrepaymentMode) ? (s.mode as PrepaymentMode) : 'reduce-tenor',
    num(s.feePct),
    list(s.payments).map(readPayment),
    readRefinance(s.refinance),
  );
}

/** Rebuild a state from saved JSON with fresh ids; null if it is not a usable simulation. */
export function deserialize(json: string): AppState | null {
  let v: unknown;
  try {
    v = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isObj(v) || v.v !== VERSION || !isObj(v.dp)) return null;
  const scheme = readScheme(v.scheme);
  if (!scheme) return null;
  const dp: DownPayment = v.dp.mode === 'rp' ? { mode: 'rp', rp: num(v.dp.rp) } : { mode: 'pct', pct: num(v.dp.pct) };
  const scenarios = list(v.scenarios).slice(0, MAX_SCENARIOS).map(readScenario);
  return {
    priceRp: num(v.priceRp),
    dp,
    tenorYears: num(v.tenorYears),
    startYm: typeof v.startYm === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v.startYm) ? v.startYm : '',
    scheme,
    scenarios,
    viewScenarioId: scenarios[num(v.view)]?.id ?? null,
  };
}

/** The simulation sits after '#', so browsers never send it to the server. */
export function toHash(state: AppState): string {
  const bytes = new TextEncoder().encode(serialize(state));
  const b64 = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
  return HASH_PREFIX + b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const isShareHash = (hash: string) => hash.startsWith(HASH_PREFIX);

export function fromHash(hash: string): AppState | null {
  if (!isShareHash(hash) || hash.length > MAX_LINK_LENGTH) return null;
  try {
    const bin = atob(hash.slice(HASH_PREFIX.length).replace(/-/g, '+').replace(/_/g, '/'));
    return deserialize(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
}

/** Storage can be blocked (private mode, full quota); the app then just works without saving. */
export function save(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, serialize(state));
  } catch {
    // not saved
  }
}

export function loadSaved(): AppState | null {
  try {
    const json = localStorage.getItem(STORAGE_KEY);
    return json ? deserialize(json) : null;
  } catch {
    return null;
  }
}

/** A shared link wins over the saved simulation, which wins over the example. */
export function loadInitial(): AppState {
  return fromHash(window.location.hash) ?? loadSaved() ?? initialState;
}
