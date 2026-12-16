import { expect, test } from 'vitest';
import {
  buildSchedule,
  formatCalendarMonth,
  formatDuration,
  formatPercent,
  formatRupiah,
  LoanValidationError,
  type LoanInput,
  type Prepayment,
  type Refinance,
  type RateSegment,
  type Schedule,
} from '../src/lib/kpr';
import { cleanNumberText, parseCleanNumber } from '../src/lib/numberText';
import { deserialize, serialize } from '../src/persist';
import {
  derive,
  deriveScenarios,
  initialState,
  newPayment,
  newRefinance,
  newScenario,
  newTier,
  type AppState,
} from '../src/state';

/**
 * Results shared with the Android calculator, which must match them to the sen.
 * After an intended calculation change, run `npx vitest run tests/golden.test.ts -u`.
 */
const FILE = './fixtures/kpr-golden.json';

const fixed = (months: number, annualRate: number): RateSegment => ({ months, annualRate, kind: 'fixed' });
const floating = (months: number, annualRate: number): RateSegment => ({ months, annualRate, kind: 'floating' });
const jt = (n: number) => n * 1_000_000 * 100;

type Case = { name: string; loan: LoanInput; prepayments?: Prepayment[]; refinance?: Refinance };

const loan = (principal: number, ...segments: RateSegment[]): LoanInput => ({
  principal,
  tenorMonths: segments.reduce((a, s) => a + s.months, 0),
  segments,
});
const tiers = loan(jt(500), fixed(36, 0.04), fixed(24, 0.06), fixed(60, 0.08), floating(60, 0.11));
const tenor: Prepayment = { month: 37, amount: jt(100), mode: 'reduce-tenor', feePct: 0.02 };
const installment: Prepayment = { ...tenor, mode: 'reduce-installment' };
const refinance: Refinance = {
  month: 60,
  newTenorMonths: 120,
  segments: [fixed(36, 0.05), floating(84, 0.1)],
  oldPenaltyPct: 0.01,
  provisiPct: 0.01,
  otherCosts: jt(5),
};

const named: Case[] = [
  { name: 'reference 500 jt, 20 th, 10%', loan: loan(jt(500), fixed(240, 0.1)) },
  { name: 'fixed + floating', loan: loan(jt(500), fixed(36, 0.05), floating(144, 0.11)) },
  { name: 'tiered + floating', loan: tiers },
  { name: 'falling rates', loan: loan(jt(750), fixed(12, 0.12), fixed(12, 0.09), fixed(96, 0.0525)) },
  { name: '1-month tiers', loan: loan(jt(90), ...Array.from({ length: 12 }, (_, i) => fixed(1, 0.03 + i / 100))) },
  { name: '0% rate', loan: loan(jt(100), fixed(7, 0)) },
  { name: '0% then floating', loan: loan(jt(100), fixed(12, 0), floating(49, 0.115)) },
  { name: '1 month', loan: loan(jt(1), fixed(1, 0.08)) },
  { name: '35 years', loan: loan(jt(2500), fixed(60, 0.0375), floating(360, 0.1325)) },
  { name: 'very large', loan: loan(999_999_999_999_900, fixed(120, 0.0699), floating(120, 0.12)) },
  { name: 'one sen', loan: loan(1, fixed(12, 0.1)) },
  { name: 'reduce tenor', loan: tiers, prepayments: [tenor] },
  { name: 'reduce installment', loan: tiers, prepayments: [installment] },
  { name: 'recurring', loan: tiers, prepayments: [{ ...tenor, month: 12, amount: jt(10), recurring: { everyMonths: 12 } }] },
  {
    name: 'recurring until',
    loan: tiers,
    prepayments: [{ ...installment, month: 6, amount: 1234567, recurring: { everyMonths: 5, until: 101 } }],
  },
  { name: 'two payments in one month', loan: tiers, prepayments: [tenor, { ...tenor, amount: jt(33), feePct: 0.015 }] },
  { name: 'full payoff', loan: tiers, prepayments: [{ ...tenor, amount: jt(9000) }] },
  { name: 'payment in the last month', loan: tiers, prepayments: [{ ...tenor, month: 180 }] },
  { name: 'payment before a rate change', loan: tiers, prepayments: [{ ...tenor, month: 36 }] },
  { name: 'take over, cash costs', loan: tiers, refinance },
  { name: 'take over, financed costs', loan: tiers, refinance: { ...refinance, financeCosts: true } },
  { name: 'take over, cash down', loan: tiers, refinance: { ...refinance, cashDown: jt(50), financeCosts: true } },
  { name: 'take over, all in cash', loan: tiers, refinance: { ...refinance, cashDown: jt(9000) } },
  {
    name: 'take over with payments before, at and after',
    loan: tiers,
    prepayments: [tenor, { ...tenor, month: 60 }, { ...tenor, month: 72, amount: jt(20) }],
    refinance,
  },
  { name: 'bad: principal', loan: { ...tiers, principal: 0 } },
  { name: 'bad: sum and rate', loan: { ...tiers, tenorMonths: 100, segments: [fixed(0, 1.2), fixed(50, 0.1)] } },
  { name: 'bad: no segments', loan: { ...tiers, segments: [] } },
  {
    name: 'bad: payment',
    loan: tiers,
    prepayments: [
      { ...tenor, month: 181, amount: 0, feePct: 1 },
      { ...tenor, month: 12.5, recurring: { everyMonths: 0, until: 3 } },
    ],
  },
  { name: 'bad: mixed modes', loan: tiers, prepayments: [tenor, installment] },
  {
    name: 'bad: take over',
    loan: tiers,
    refinance: { ...refinance, month: 180, newTenorMonths: 100, oldPenaltyPct: -0.1, provisiPct: 1, otherCosts: -1, cashDown: 0.5 },
  },
];

/** Seeded random numbers, so the generated cases never change. */
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generated(count: number): Case[] {
  const rnd = mulberry32(20261216);
  const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
  const rate = () => int(0, 1500) / 10000;
  const split = (total: number): RateSegment[] => {
    const out: RateSegment[] = [];
    let left = total;
    while (left > 0) {
      const months = out.length === 4 ? left : int(1, left);
      out.push({ months, annualRate: rate(), kind: rnd() < 0.3 ? 'floating' : 'fixed' });
      left -= months;
    }
    return out;
  };
  return Array.from({ length: count }, (_, i) => {
    const tenorMonths = int(2, 420);
    const principal = int(1_000_000, 500_000_000_000);
    const mode = rnd() < 0.5 ? 'reduce-tenor' : 'reduce-installment';
    const refi: Refinance | undefined =
      rnd() < 0.4
        ? (() => {
            const newTenorMonths = int(1, 240);
            return {
              month: int(1, tenorMonths - 1),
              newTenorMonths,
              segments: split(newTenorMonths),
              oldPenaltyPct: int(0, 300) / 10000,
              provisiPct: int(0, 200) / 10000,
              otherCosts: int(0, 2_000_000_000),
              financeCosts: rnd() < 0.5,
              cashDown: rnd() < 0.5 ? 0 : int(0, Math.floor(principal / 4)),
            };
          })()
        : undefined;
    const prepayments = Array.from({ length: int(0, 3) }, (): Prepayment => {
      const month = int(1, tenorMonths);
      return {
        month,
        amount: int(1, Math.floor(principal / 3)),
        mode,
        feePct: int(0, 300) / 10000,
        ...(rnd() < 0.4 ? { recurring: { everyMonths: int(1, 24), ...(rnd() < 0.5 ? { until: month + int(0, 60) } : {}) } } : {}),
      };
    });
    return { name: `generated ${i + 1}`, loan: { principal, tenorMonths, segments: split(tenorMonths) }, prepayments, refinance: refi };
  });
}

const P = 1_000_003;
/** One number that changes when any amount in any row changes. */
function checksum(s: Schedule): number {
  let h = 0;
  for (const r of s.rows) {
    const values = [
      r.month, r.segmentIndex, r.openingBalance, r.installment, r.principal, r.interest, r.prepayment, r.fee,
      r.totalOut, r.closingBalance, r.cumPaid, r.cumPrincipal, r.cumInterest, r.cumFee,
    ];
    for (const v of values) h = (h * 31 + (v % P)) % P;
  }
  return h;
}

function result(c: Case) {
  try {
    const s = buildSchedule(c.loan, c.prepayments, c.refinance);
    return {
      payoffMonth: s.payoffMonth,
      checksum: checksum(s),
      totals: s.totals,
      segments: s.segments.map((g) => ({
        startMonth: g.startMonth,
        endMonth: g.endMonth,
        installment: g.installment,
        closingBalance: g.closingBalance,
        totalPaid: g.totalPaid,
        totalInterest: g.totalInterest,
      })),
      takeOver: s.rows.find((r) => r.refinance)?.refinance ?? null,
    };
  } catch (e) {
    if (e instanceof LoanValidationError) return { errors: e.errors };
    throw e;
  }
}

/** Form states as saved by the app, including ones a person leaves half filled in. */
function stateCases(): { name: string; state: AppState }[] {
  const base = initialState;
  const scheme = base.scheme;
  const withScenario = (sc: AppState['scenarios'][number]): AppState => ({ ...base, scenarios: [sc] });
  return [
    { name: 'example', state: base },
    { name: 'down payment in rupiah', state: { ...base, dp: { mode: 'rp', rp: 125_500_000 }, startYm: '2026-01' } },
    { name: 'uneven percentage', state: { ...base, priceRp: 777_777_777, dp: { mode: 'pct', pct: 12.35 } } },
    { name: 'fixed', state: { ...base, scheme: { ...scheme, type: 'fixed' } } },
    { name: 'fixed + floating', state: { ...base, scheme: { ...scheme, type: 'fixed-floating' } } },
    { name: 'tiered, auto last', state: { ...base, scheme: { ...scheme, type: 'tiered' } } },
    { name: 'tiered, manual and wrong', state: { ...base, scheme: { ...scheme, type: 'tiered', autoFillLast: false } } },
    { name: 'floating, manual', state: { ...base, scheme: { ...scheme, autoFillLast: false } } },
    { name: 'floating, manual and empty', state: { ...base, scheme: { ...scheme, autoFillLast: false, floatingMonths: NaN } } },
    { name: 'empty price', state: { ...base, priceRp: NaN } },
    { name: 'empty down payment', state: { ...base, dp: { mode: 'pct', pct: NaN } } },
    { name: 'down payment too large', state: { ...base, dp: { mode: 'rp', rp: 700_000_000 } } },
    { name: 'empty tenor', state: { ...base, tenorYears: NaN } },
    { name: 'tenor with decimals', state: { ...base, tenorYears: 10.5 } },
    { name: 'tiers longer than tenor', state: { ...base, tenorYears: 5 } },
    { name: 'tier with decimals', state: { ...base, scheme: { ...scheme, tiers: [newTier(12.5, 4), newTier(NaN, 6)] } } },
    { name: 'empty tier rate', state: { ...base, scheme: { ...scheme, tiers: [newTier(36, NaN)] } } },
    { name: 'empty floating rate', state: { ...base, scheme: { ...scheme, floatingRatePct: NaN } } },
    { name: 'scenario without payments', state: withScenario(newScenario('Kosong', 'reduce-tenor', 0, [])) },
    { name: 'empty payment', state: withScenario(newScenario('A', 'reduce-tenor', 0, [newPayment(NaN, NaN)])) },
    { name: 'fee of 100%', state: withScenario(newScenario('A', 'reduce-tenor', 100, [newPayment(12, 1_000_000)])) },
    {
      name: 'repeating payment',
      state: withScenario(
        newScenario('A', 'reduce-tenor', 1.5, [{ ...newPayment(12, 7_500_000), repeat: true, everyMonths: 6, untilMonth: 60 }]),
      ),
    },
    {
      name: 'repeating payment with empty interval',
      state: withScenario(newScenario('A', 'reduce-tenor', 0, [{ ...newPayment(12, 7_500_000), repeat: true, everyMonths: NaN }])),
    },
    {
      name: 'take over with empty fields',
      state: withScenario(
        newScenario('A', 'reduce-tenor', 0, [], {
          ...newRefinance(60, 120),
          month: NaN,
          oldPenaltyPct: NaN,
          otherCostsRp: NaN,
          cashDownRp: NaN,
        }),
      ),
    },
    {
      name: 'take over with short tenor',
      state: withScenario(newScenario('A', 'reduce-tenor', 0, [], newRefinance(60, 24))),
    },
    {
      name: 'take over, costs in the loan',
      state: withScenario(
        newScenario('A', 'reduce-installment', 2, [newPayment(24, 25_000_000)], {
          ...newRefinance(48, 144),
          financeCosts: true,
          cashDownRp: 10_000_000,
        }),
      ),
    },
  ];
}

function stateResult(state: AppState) {
  const d = derive(state);
  if (!d.ok) return { errors: d.errors };
  return {
    plafonRp: d.plafonRp,
    checksum: checksum(d.schedule),
    scenarios: deriveScenarios(state, d.schedule).map((o) =>
      o.ok
        ? {
            checksum: checksum(o.result.schedule),
            interestSaved: o.result.interestSaved,
            netSaving: o.result.netSaving,
            totalFee: o.result.totalFee,
            cashOut: o.result.prepayCashOut,
            monthsSaved: o.result.monthsSaved,
            installmentAfterFirstPrepay: o.result.installmentAfterFirstPrepay ?? null,
            installmentAfterRefinance: o.result.installmentAfterRefinance ?? null,
          }
        : { errors: o.errors },
    ),
  };
}

const numberTexts = [
  '', '0', '007', '1500000', 'Rp1.500.000', 'Rp1.500.000,50', '1,500,000.00', '1,500', '6.99%', '6,99', ',5', '1,2,3',
  'abc', '99999999999999999',
];

test('matches the results shared with the Android app', async () => {
  const golden = {
    schedules: [...named, ...generated(300)].map((c) => ({ ...c, result: result(c) })),
    states: stateCases().map(({ name, state }) => ({ name, state: JSON.parse(serialize(state)), result: stateResult(state) })),
    format: {
      rupiah: [0, 1, 99, 100, 482510823, -5, 999_999_999_999_900].map((v) => [v, formatRupiah(v)]),
      percent: [0, 0.04, 0.0525, 0.0699, 0.11, 0.12345, 0.123456].map((v) => [v, formatPercent(v)]),
      duration: [0, 1, 5, 12, 24, 27, 420].map((v) => [v, formatDuration(v)]),
      calendar: Array.from({ length: 13 }, (_, i) => [i + 1, formatCalendarMonth('2026-01', i + 1)]),
    },
    numberText: numberTexts.flatMap((t) =>
      [0, 2].map((decimals) => {
        const clean = cleanNumberText(t, decimals);
        return { text: t, decimals, clean, value: parseCleanNumber(clean) };
      }),
    ),
  };

  const lines = (items: unknown[]) => items.map((i) => JSON.stringify(i)).join(',\n');
  const json = `{"schedules":[\n${lines(golden.schedules)}\n],\n"states":[\n${lines(golden.states)}\n],\n"format":${JSON.stringify(golden.format)},\n"numberText":[\n${lines(golden.numberText)}\n]}\n`;
  await expect(json).toMatchFileSnapshot(FILE);

  for (const s of golden.states) expect(deserialize(JSON.stringify(s.state))).not.toBeNull();
});
