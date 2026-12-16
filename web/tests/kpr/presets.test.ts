import { describe, expect, it } from 'vitest';
import { buildSegments } from '../../src/lib/kpr';

describe('buildSegments', () => {
  it('Fixed penuh covers the whole tenor', () => {
    expect(buildSegments({ type: 'fixed', tiers: [{ months: 0, annualRate: 0.085 }] }, 180)).toEqual({
      ok: true,
      segments: [{ months: 180, annualRate: 0.085, kind: 'fixed' }],
    });
  });

  it('Fixed + Floating: floating is the remainder', () => {
    const r = buildSegments({ type: 'fixed-floating', tiers: [{ months: 36, annualRate: 0.05 }], floatingRate: 0.11 }, 180);
    expect(r).toEqual({
      ok: true,
      segments: [
        { months: 36, annualRate: 0.05, kind: 'fixed' },
        { months: 144, annualRate: 0.11, kind: 'floating' },
      ],
    });
  });

  it('Berjenjang + Floating: 36/24/60 then 60 bln floating over 15 th', () => {
    const r = buildSegments(
      {
        type: 'tiered-floating',
        tiers: [
          { months: 36, annualRate: 0.04 },
          { months: 24, annualRate: 0.06 },
          { months: 60, annualRate: 0.08 },
        ],
        floatingRate: 0.11,
      },
      180,
    );
    expect(r.ok && r.segments.map((s) => [s.months, s.annualRate, s.kind])).toEqual([
      [36, 0.04, 'fixed'],
      [24, 0.06, 'fixed'],
      [60, 0.08, 'fixed'],
      [60, 0.11, 'floating'],
    ]);
  });

  it('Fixed berjenjang: last tier auto-fills the rest', () => {
    const r = buildSegments(
      {
        type: 'tiered',
        tiers: [
          { months: 36, annualRate: 0.04 },
          { months: 24, annualRate: 0.06 },
          { months: 999, annualRate: 0.08 }, // ignored, auto-filled
        ],
      },
      180,
    );
    expect(r.ok && r.segments.map((s) => s.months)).toEqual([36, 24, 120]);
  });

  it('Fixed berjenjang with explicit lengths must equal the tenor', () => {
    const tiers = [
      { months: 36, annualRate: 0.04 },
      { months: 24, annualRate: 0.06 },
      { months: 100, annualRate: 0.08 },
    ];
    expect(buildSegments({ type: 'tiered', tiers, autoFillLast: false }, 180).ok).toBe(false);
    expect(buildSegments({ type: 'tiered', tiers, autoFillLast: false }, 160).ok).toBe(true);
  });

  it('Berjenjang + Floating with explicit floating length', () => {
    const scheme = {
      type: 'tiered-floating' as const,
      tiers: [{ months: 36, annualRate: 0.04 }],
      floatingRate: 0.11,
      autoFillLast: false,
      floatingMonths: 144,
    };
    expect(buildSegments(scheme, 180).ok).toBe(true);
    expect(buildSegments(scheme, 200).ok).toBe(false);
  });

  it('errors when tiers do not leave room for floating', () => {
    const r = buildSegments(
      {
        type: 'tiered-floating',
        tiers: [
          { months: 120, annualRate: 0.04 },
          { months: 60, annualRate: 0.06 },
        ],
        floatingRate: 0.11,
      },
      180,
    );
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors[0]).toContain('harus kurang dari tenor');
  });

  it('errors on missing floating rate, bad tier length, or 2 tiers for Fixed + Floating', () => {
    expect(buildSegments({ type: 'tiered-floating', tiers: [{ months: 12, annualRate: 0.04 }] }, 60).ok).toBe(false);
    expect(
      buildSegments({ type: 'tiered-floating', tiers: [{ months: 0, annualRate: 0.04 }], floatingRate: 0.1 }, 60).ok,
    ).toBe(false);
    expect(
      buildSegments(
        {
          type: 'fixed-floating',
          tiers: [
            { months: 12, annualRate: 0.04 },
            { months: 12, annualRate: 0.05 },
          ],
          floatingRate: 0.1,
        },
        60,
      ).ok,
    ).toBe(false);
  });
});
