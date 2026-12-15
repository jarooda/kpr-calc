import { buildSchedule } from './schedule';
import type { LoanInput, Prepayment, Refinance, Schedule, Sen } from './types';

export type PrepaymentScenario = {
  name: string;
  prepayments: Prepayment[];
  /** Optional take over to another bank. */
  refinance?: Refinance;
};

export type ScenarioResult = {
  name: string;
  schedule: Schedule;
  /** Money that went to sisa pokok through prepayments. */
  totalPrepaid: Sen;
  /** All costs: biaya pelunasan + refinance costs (cash or added to the loan). */
  totalFee: Sen;
  /** Extra cash out for this scenario = prepayments + refinance cash down + fees paid in cash. */
  prepayCashOut: Sen;
  totalInterest: Sen;
  /** Baseline interest − this scenario's interest. */
  interestSaved: Sen;
  /** Penghematan bersih = baseline total paid − this total paid (= interestSaved − totalFee). */
  netSaving: Sen;
  /** Lunas di bulan ke-. */
  payoffMonth: number;
  /** Lebih cepat (bulan) vs baseline. */
  monthsSaved: number;
  /** Installment due in the month right after the first prepayment (undefined if none or loan already paid off). */
  installmentAfterFirstPrepay?: Sen;
  /** Installment of the new loan's first month (refinance only). */
  installmentAfterRefinance?: Sen;
};

export type Comparison = {
  baseline: Schedule;
  scenarios: ScenarioResult[];
};

/** Run one scenario and compare it with an already-built baseline. Throws LoanValidationError on bad input. */
export function scenarioResult(baseline: Schedule, scenario: PrepaymentScenario): ScenarioResult {
  const schedule = buildSchedule(baseline.input, scenario.prepayments, scenario.refinance);
  const { totals } = schedule;
  const firstPrepayRow = schedule.rows.find((r) => r.prepayment > 0);
  const after = firstPrepayRow ? schedule.rows[firstPrepayRow.month] : undefined;
  const refiRow = schedule.rows.find((r) => r.refinance);
  const afterRefi = refiRow ? schedule.rows[refiRow.month] : undefined;
  const interestSaved = baseline.totals.interest - totals.interest;
  return {
    name: scenario.name,
    schedule,
    totalPrepaid: totals.prepaid,
    totalFee: totals.prepayFee + totals.refinanceCosts,
    prepayCashOut: totals.prepaid + totals.cashDown + totals.fee,
    totalInterest: totals.interest,
    interestSaved,
    netSaving: baseline.totals.paid - totals.paid,
    payoffMonth: schedule.payoffMonth,
    monthsSaved: baseline.payoffMonth - schedule.payoffMonth,
    installmentAfterFirstPrepay: after?.installment,
    installmentAfterRefinance: afterRefi?.installment,
  };
}

/** Run each scenario and compare it with the loan without prepayments. */
export function comparePrepayments(input: LoanInput, scenarios: PrepaymentScenario[]): Comparison {
  const baseline = buildSchedule(input);
  return { baseline, scenarios: scenarios.map((sc) => scenarioResult(baseline, sc)) };
}
