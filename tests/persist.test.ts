import { describe, expect, it } from 'vitest';
import { deserialize, fromHash, serialize, toHash } from '../src/persist';
import { derive, deriveScenarios, initialState, reducer, type AppState } from '../src/state';

/** Ids are recreated on load, so compare without them. */
const noIds = (s: AppState) =>
  JSON.parse(JSON.stringify({ ...s, viewScenarioId: s.scenarios.findIndex((x) => x.id === s.viewScenarioId) }, (k, v) => (k === 'id' ? undefined : v)));

describe('share link and saved state', () => {
  it('round-trips everything, including the take over and the viewed scenario', () => {
    const c = initialState.scenarios[2]!;
    let s = reducer(initialState, { type: 'viewScenario', id: c.id });
    s = reducer(s, { type: 'updateScenario', id: c.id, patch: { name: 'Pindah bank – élan 🏠' } });
    const back = fromHash(toHash(s))!;
    expect(noIds(back)).toEqual(noIds(s));
    expect(back.scenarios.find((x) => x.id === back.viewScenarioId)?.name).toBe('Pindah bank – élan 🏠');
  });

  it('gives the same results after loading', () => {
    const run = (s: AppState) => {
      const d = derive(s);
      if (!d.ok) throw new Error('invalid');
      return deriveScenarios(s, d.schedule).map((o) => (o.ok ? o.result.netSaving : o.errors));
    };
    expect(run(fromHash(toHash(initialState))!)).toEqual(run(initialState));
  });

  it('uses fresh, unique ids', () => {
    const back = deserialize(serialize(initialState))!;
    const ids = [...back.scheme.tiers, ...back.scenarios, ...back.scenarios.flatMap((x) => x.payments)].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(initialState.scheme.tiers[0]!.id);
  });

  it('keeps empty fields empty', () => {
    const s = reducer(initialState, { type: 'setPrice', priceRp: NaN });
    const back = deserialize(serialize(s))!;
    expect(back.priceRp).toBeNaN();
    expect(back.scenarios[0]!.payments[0]!.untilMonth).toBeNaN();
  });

  it('is URL safe', () => expect(toHash(initialState)).toMatch(/^#s=[A-Za-z0-9_-]+$/));

  it('rejects broken input', () => {
    for (const h of ['', '#other', '#s=', '#s=%%%', toHash(initialState).slice(0, 200)]) expect(fromHash(h)).toBeNull();
    for (const j of ['null', '[]', '{}', '{"v":2}', '{"v":1,"dp":{}}']) expect(deserialize(j)).toBeNull();
  });

  it('survives tampered values without crashing the calculator', () => {
    const raw = JSON.parse(serialize(initialState));
    raw.priceRp = 'x';
    raw.scheme.tiers = Array.from({ length: 500 }, () => ({ months: 1e9, ratePct: -5 }));
    raw.scenarios = Array.from({ length: 9 }, () => ({ name: 5, mode: 'evil', payments: [null, { month: 1.5, amountRp: 1 }] }));
    raw.startYm = '2026-99';
    const s = deserialize(JSON.stringify(raw))!;
    expect(s.scheme.tiers).toHaveLength(60);
    expect(s.scenarios).toHaveLength(4);
    expect(s.startYm).toBe('');
    expect(derive(s).ok).toBe(false);
    const good = derive(initialState);
    if (good.ok) expect(deriveScenarios(s, good.schedule).every((o) => !o.ok)).toBe(true);
  });
});
