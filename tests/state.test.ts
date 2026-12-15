import { describe, expect, it } from 'vitest';
import { toSen } from '../src/lib/kpr';
import {
  derive,
  deriveScenarios,
  displayedLengths,
  downPaymentPct,
  initialState,
  MAX_SCENARIOS,
  reducer,
  toPrepayments,
  toRefinance,
  type Action,
  type AppState,
} from '../src/state';

const run = (...actions: Action[]): AppState => actions.reduce(reducer, initialState);

describe('derive', () => {
  it('default is the 36/24/60/60 example on a Rp500 jt plafon', () => {
    const d = derive(initialState);
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.plafonRp).toBe(500_000_000);
    expect(d.schedule.input.principal).toBe(toSen(500_000_000));
    expect(d.schedule.segments.map((g) => [g.startMonth, g.endMonth, g.kind])).toEqual([
      [1, 36, 'fixed'],
      [37, 60, 'fixed'],
      [61, 120, 'fixed'],
      [121, 180, 'floating'],
    ]);
    expect(d.schedule.segments[1]!.installment).toBe(toSen(4_122_222.91));
  });

  it('works for all 4 schemes', () => {
    for (const scheme of ['fixed', 'fixed-floating', 'tiered', 'tiered-floating'] as const) {
      const d = derive(run({ type: 'setScheme', scheme }));
      expect(d.ok, scheme).toBe(true);
      if (!d.ok) continue;
      expect(d.schedule.payoffMonth).toBe(180);
    }
  });

  it('fixed-floating uses only the first tier', () => {
    const d = derive(run({ type: 'setScheme', scheme: 'fixed-floating' }));
    expect(d.ok && d.schedule.segments.map((g) => [g.startMonth, g.annualRate])).toEqual([
      [1, 0.04],
      [37, 0.11],
    ]);
  });

  it('tiered auto-fills the last tier', () => {
    const d = derive(run({ type: 'setScheme', scheme: 'tiered' }));
    expect(d.ok && d.schedule.segments.map((g) => g.months)).toEqual([36, 24, 120]);
  });

  it('DP in rupiah', () => {
    const s = run({ type: 'setDp', dp: { mode: 'rp', rp: 125_000_000 } });
    expect(downPaymentPct(s)).toBe(20);
    expect(derive(s).plafonRp).toBe(500_000_000);
  });

  it('reports errors instead of throwing', () => {
    const tooLong = derive(run({ type: 'setTenorYears', years: 10 }));
    expect(tooLong.ok).toBe(false);
    expect(!tooLong.ok && tooLong.errors[0]).toContain('harus kurang dari tenor');

    const dp = derive(run({ type: 'setDp', dp: { mode: 'pct', pct: 100 } }));
    expect(!dp.ok && dp.errors).toContain('Uang muka harus lebih kecil dari harga properti.');

    const emptyPrice = derive(run({ type: 'setPrice', priceRp: NaN }));
    expect(emptyPrice.ok).toBe(false);

    const badRate = derive(run({ type: 'setFloatingRate', pct: NaN }));
    expect(badRate.ok).toBe(false);
  });

  it('explicit lengths must match the tenor', () => {
    const s = run({ type: 'setAutoFill', on: false }, { type: 'setFloatingMonths', months: 50 });
    expect(derive(s).ok).toBe(false);
    expect(derive(reducer(s, { type: 'setFloatingMonths', months: 60 })).ok).toBe(true);
  });
});

describe('tier actions', () => {
  it('add, move and remove', () => {
    let s = run({ type: 'addTier' });
    expect(s.scheme.tiers.map((t) => t.ratePct)).toEqual([4, 6, 8, 9]);
    const lastId = s.scheme.tiers[3]!.id;
    s = reducer(s, { type: 'moveTier', id: lastId, dir: -1 });
    expect(s.scheme.tiers.map((t) => t.ratePct)).toEqual([4, 6, 9, 8]);
    s = reducer(s, { type: 'moveTier', id: s.scheme.tiers[0]!.id, dir: -1 }); // no-op at top
    expect(s.scheme.tiers.map((t) => t.ratePct)).toEqual([4, 6, 9, 8]);
    s = reducer(s, { type: 'removeTier', id: lastId });
    expect(s.scheme.tiers.map((t) => t.ratePct)).toEqual([4, 6, 8]);
  });
  it('never removes the last tier', () => {
    let s = initialState;
    for (const t of initialState.scheme.tiers) s = reducer(s, { type: 'removeTier', id: t.id });
    expect(s.scheme.tiers).toHaveLength(1);
  });
});

describe('displayedLengths', () => {
  it('shows remainders', () => {
    expect(displayedLengths(initialState.scheme, 180)).toEqual({ tiers: [36, 24, 60], floating: 60 });
    expect(displayedLengths(run({ type: 'setScheme', scheme: 'tiered' }).scheme, 180)).toEqual({ tiers: [36, 24, 120] });
    expect(displayedLengths(run({ type: 'setScheme', scheme: 'fixed' }).scheme, 180)).toEqual({ tiers: [180] });
    expect(displayedLengths(initialState.scheme, 100).floating).toBe(-20);
  });
});

describe('scenarios', () => {
  const baseline = () => {
    const d = derive(initialState);
    if (!d.ok) throw new Error('baseline invalid');
    return d.schedule;
  };

  it('default scenarios: Rp100 jt at month 37 with 2% fee, both modes', () => {
    const [a, b] = deriveScenarios(initialState, baseline());
    expect(a!.ok && b!.ok).toBe(true);
    if (!a!.ok || !b!.ok) return;
    expect(a!.result.prepayCashOut).toBe(toSen(102_000_000));
    expect(a!.result.payoffMonth).toBe(180);
    expect(b!.result.payoffMonth).toBe(136);
    expect(b!.result.netSaving).toBe(toSen(125_425_288.94));
  });

  it('converts UI rows to engine prepayments', () => {
    const s = run(
      { type: 'updatePayment', scenarioId: initialState.scenarios[0]!.id, id: initialState.scenarios[0]!.payments[0]!.id, patch: { repeat: true, everyMonths: 12, untilMonth: NaN } },
    );
    expect(toPrepayments(s.scenarios[0]!)).toEqual([
      { month: 37, amount: toSen(100_000_000), mode: 'reduce-installment', feePct: 0.02, recurring: { everyMonths: 12, until: undefined } },
    ]);
  });

  it('a bad scenario reports errors without breaking the others', () => {
    const sc = initialState.scenarios[0]!;
    const s = run({ type: 'updatePayment', scenarioId: sc.id, id: sc.payments[0]!.id, patch: { month: 500 } });
    const [a, b] = deriveScenarios(s, baseline());
    expect(a!.ok).toBe(false);
    expect(!a!.ok && a!.errors[0]).toContain('bulan harus antara 1 dan 180');
    expect(b!.ok).toBe(true);
  });

  it('empty scenario and bad fee are errors', () => {
    const sc = initialState.scenarios[0]!;
    let s = run({ type: 'removePayment', scenarioId: sc.id, id: sc.payments[0]!.id });
    expect(deriveScenarios(s, baseline())[0]!.ok).toBe(false);
    s = run({ type: 'updateScenario', id: sc.id, patch: { feePct: NaN } });
    expect(deriveScenarios(s, baseline())[0]!.ok).toBe(false);
  });

  it('add, duplicate and cap at 4; names stay unique', () => {
    let s = run({ type: 'removeScenario', id: initialState.scenarios[2]!.id });
    s = [{ type: 'addScenario' } as Action, { type: 'duplicateScenario', id: initialState.scenarios[1]!.id } as Action, { type: 'addScenario' } as Action].reduce(reducer, s);
    expect(s.scenarios).toHaveLength(MAX_SCENARIOS);
    expect(s.scenarios.map((x) => x.name)).toEqual(['Skenario A', 'Skenario B', 'Skenario C', 'Skenario D']);
    expect(s.scenarios[3]!.mode).toBe('reduce-tenor');
    expect(s.scenarios[3]!.payments[0]!.id).not.toBe(s.scenarios[1]!.payments[0]!.id);
    s = reducer(s, { type: 'removeScenario', id: s.scenarios[0]!.id });
    s = reducer(s, { type: 'addScenario' });
    expect(s.scenarios.at(-1)!.name).toBe('Skenario A');
  });

  it('removing the viewed scenario resets the view', () => {
    const id = initialState.scenarios[1]!.id;
    const s = run({ type: 'viewScenario', id }, { type: 'removeScenario', id });
    expect(s.viewScenarioId).toBeNull();
  });
});

describe('refinance scenarios', () => {
  const baseline = () => {
    const d = derive(initialState);
    if (!d.ok) throw new Error('baseline invalid');
    return d.schedule;
  };
  const C = initialState.scenarios[2]!;

  it('default Skenario C: take over after month 60 to 5% fixed 3 th, then floating 10%', () => {
    expect(C.refinance).not.toBeNull();
    const r = toRefinance(C.refinance!);
    expect(r.ok && r.refinance).toMatchObject({
      month: 60,
      newTenorMonths: 120,
      segments: [
        { months: 36, annualRate: 0.05, kind: 'fixed' },
        { months: 84, annualRate: 0.1, kind: 'floating' },
      ],
      oldPenaltyPct: 0.01,
      provisiPct: 0.01,
      otherCosts: toSen(5_000_000),
      financeCosts: false,
      cashDown: 0,
    });
    const o = deriveScenarios(initialState, baseline())[2]!;
    expect(o.ok).toBe(true);
    if (o.ok) expect(o.result.netSaving).toBeGreaterThan(0);
  });

  it('turning refinance on picks the end of the first tier and the remaining tenor', () => {
    const A = initialState.scenarios[0]!;
    const s = run({ type: 'setRefinance', scenarioId: A.id, on: true });
    expect(s.scenarios[0]!.refinance).toMatchObject({ month: 36, newTenorMonths: 144 });
    expect(run({ type: 'setRefinance', scenarioId: C.id, on: false }).scenarios[2]!.refinance).toBeNull();
  });

  it('new-bank scheme edits only touch that scenario', () => {
    const s = run({ type: 'refinanceScheme', scenarioId: C.id, action: { type: 'setFloatingRate', pct: 9 } });
    expect(s.scenarios[2]!.refinance!.scheme.floatingRatePct).toBe(9);
    expect(s.scheme.floatingRatePct).toBe(11);
  });

  it('a take over only scenario is valid; empty scenario is not', () => {
    expect(deriveScenarios(initialState, baseline())[2]!.ok).toBe(true);
    const s = run({ type: 'setRefinance', scenarioId: C.id, on: false });
    expect(deriveScenarios(s, baseline())[2]!.ok).toBe(false);
  });

  it('new-bank scheme errors are prefixed', () => {
    const s = run({ type: 'updateRefinance', scenarioId: C.id, patch: { newTenorMonths: 24 } });
    const o = deriveScenarios(s, baseline())[2]!;
    expect(!o.ok && o.errors[0]).toMatch(/^Bank baru:/);
  });

  it('duplicating copies the take over with new tier ids', () => {
    const s = run({ type: 'duplicateScenario', id: C.id });
    const copy = s.scenarios[3]!;
    expect(copy.refinance!.month).toBe(60);
    expect(copy.refinance!.scheme.tiers[0]!.id).not.toBe(C.refinance!.scheme.tiers[0]!.id);
  });
});
