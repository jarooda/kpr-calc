import { annuityPayment } from './annuity';
import { monthlyInterest, roundHalfUp } from './money';
import { expandPrepayments, validatePrepayments } from './prepayment';
import { validateRefinance } from './refinance';
import type {
  LoanInput,
  LoanSide,
  Prepayment,
  RateSegment,
  Refinance,
  RefinanceEvent,
  Schedule,
  ScheduleRow,
  SegmentSummary,
  Sen,
} from './types';
import { LoanValidationError, validateLoan } from './validate';

/** Start/end month (1-based, inclusive) of each segment, as planned (no prepayments). */
export function segmentRanges(segments: LoanInput['segments']): { startMonth: number; endMonth: number }[] {
  let start = 1;
  return segments.map((s) => {
    const range = { startMonth: start, endMonth: start + s.months - 1 };
    start += s.months;
    return range;
  });
}

/**
 * Smallest whole number of months n (1..maxMonths) such that the annuity on
 * `balance` at `annualRate` over n months is ≤ `installment`. Used by
 * 'reduce-tenor' to find the new, shorter loan end.
 */
export function shortestTenor(balance: Sen, annualRate: number, installment: Sen, maxMonths: number): number {
  // annuityPayment decreases as n grows, so binary search.
  let lo = 1;
  let hi = maxMonths;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (annuityPayment(balance, annualRate, mid) <= installment) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** One phase on the combined timeline (old loan, then the new loan after a refinance). */
type TimelineSegment = RateSegment & { loan: LoanSide; loanSegmentIndex: number; startMonth: number; endMonth: number };

function buildTimeline(input: LoanInput, refinance?: Refinance): TimelineSegment[] {
  const out: TimelineSegment[] = [];
  const cutoff = refinance ? refinance.month : input.tenorMonths;
  segmentRanges(input.segments).forEach((r, i) => {
    if (r.startMonth > cutoff) return;
    out.push({ ...input.segments[i]!, loan: 'old', loanSegmentIndex: i, startMonth: r.startMonth, endMonth: Math.min(r.endMonth, cutoff) });
  });
  if (refinance) {
    segmentRanges(refinance.segments).forEach((r, i) => {
      out.push({
        ...refinance.segments[i]!,
        loan: 'new',
        loanSegmentIndex: i,
        startMonth: refinance.month + r.startMonth,
        endMonth: refinance.month + r.endMonth,
      });
    });
  }
  return out;
}

/**
 * Build the monthly amortization schedule, optionally with extra payments and
 * a refinance (take over) to another bank.
 *
 * Rules (Indonesian bank practice):
 * - Anuitas with monthly rate = annual / 12.
 * - At the start of every segment the installment is re-annuitized from the
 *   remaining balance, the remaining months up to the loan end, and the new rate.
 * - Interest each month = sisa pokok × r, rounded half-up to whole sen.
 * - The final month pays the whole remaining balance, so it ends at exactly 0.
 *
 * Prepayments are applied right after that month's regular installment:
 * - The amount (clamped to the balance) reduces sisa pokok.
 * - The fee (amount × feePct) is paid on top and does not reduce the loan.
 * - 'reduce-installment': same loan end, installment recalculated lower.
 * - 'reduce-tenor': new loan end = shortest tenor whose installment ≤ the
 *   current one; later rate changes re-annuitize toward that new end.
 *
 * Refinance happens after month N's installment and extra payment:
 * - The old bank is paid off; penalty = oldPenaltyPct × that balance.
 * - Cash down lowers the new loan. Provisi = provisiPct × the new loan amount
 *   (before provisi). Costs are paid in cash, or added to the new loan.
 * - The new loan starts in month N + 1 with its own tenor and segments.
 *
 * Throws LoanValidationError on invalid input.
 */
export function buildSchedule(input: LoanInput, prepayments: Prepayment[] = [], refinance?: Refinance): Schedule {
  const errors = validateLoan(input);
  if (errors.length === 0 && refinance) errors.push(...validateRefinance(refinance, input));
  const totalMonths = refinance && errors.length === 0 ? refinance.month + refinance.newTenorMonths : input.tenorMonths;
  if (errors.length === 0) errors.push(...validatePrepayments(prepayments, { tenorMonths: totalMonths }));
  if (errors.length > 0) throw new LoanValidationError(errors);

  const { principal: loan, tenorMonths } = input;
  const timeline = buildTimeline(input, refinance);
  const events = new Map(expandPrepayments(prepayments, totalMonths).map((e) => [e.month, e]));

  // Timeline index for each month (1-based; index 0 unused).
  const segmentOf: number[] = [0];
  timeline.forEach((g, i) => {
    for (let m = g.startMonth; m <= g.endMonth; m++) segmentOf[m] = i;
  });
  const rateAt = (month: number) => timeline[segmentOf[month]!]!.annualRate;

  const rows: ScheduleRow[] = [];
  const summaries: SegmentSummary[] = [];

  let balance = loan;
  let endMonth = tenorMonths;
  let installment = 0;
  let cumPaid = 0;
  let cumPrincipal = 0;
  let cumInterest = 0;
  let cumFee = 0;
  let cumPrepaid = 0;
  let cumPrepayFee = 0;
  let refinanceCosts = 0;
  let cashDownTotal = 0;

  for (let month = 1; month <= endMonth && balance > 0; month++) {
    const segmentIndex = segmentOf[month]!;
    const segment = timeline[segmentIndex]!;

    if (month === segment.startMonth) {
      installment = annuityPayment(balance, segment.annualRate, endMonth - month + 1);
      summaries.push({
        index: segmentIndex,
        loan: segment.loan,
        loanSegmentIndex: segment.loanSegmentIndex,
        startMonth: month,
        endMonth: month,
        months: 0,
        annualRate: segment.annualRate,
        kind: segment.kind,
        installment,
        openingBalance: balance,
        closingBalance: balance,
        totalPaid: 0,
        totalPrincipal: 0,
        totalInterest: 0,
        totalPrepaid: 0,
        totalFee: 0,
      });
    }

    // Regular installment.
    const opening = balance;
    const interest = monthlyInterest(opening, segment.annualRate);
    const principal = month === endMonth ? opening : Math.min(installment - interest, opening);
    const paid = principal + interest;
    balance = opening - principal;

    // Extra payment after the installment.
    let prepayment = 0;
    let prepayFee = 0;
    const event = events.get(month);
    if (event && balance > 0) {
      prepayment = Math.min(event.amount, balance);
      prepayFee = roundHalfUp(prepayment * event.feePct);
      balance -= prepayment;

      if (balance > 0 && month < endMonth) {
        const nextRate = rateAt(month + 1);
        if (event.mode === 'reduce-tenor') {
          endMonth = month + shortestTenor(balance, nextRate, installment, endMonth - month);
        }
        installment = annuityPayment(balance, nextRate, endMonth - month);
      }
    }

    // Refinance after the installment and extra payment.
    let refi: RefinanceEvent | undefined;
    let refiCashFee = 0;
    if (refinance && month === refinance.month && balance > 0) {
      const oldBalance = balance;
      const cashDown = Math.min(refinance.cashDown ?? 0, oldBalance);
      const financed = refinance.financeCosts ?? false;
      const penalty = roundHalfUp(oldBalance * (refinance.oldPenaltyPct ?? 0));
      const otherCosts = refinance.otherCosts ?? 0;
      const base = oldBalance - cashDown + (financed ? penalty + otherCosts : 0);
      const provisi = roundHalfUp(base * (refinance.provisiPct ?? 0));
      const totalCosts = penalty + provisi + otherCosts;
      const newPrincipal = base + (financed ? provisi : 0);
      refi = { oldBalance, cashDown, penalty, provisi, otherCosts, totalCosts, financed, newPrincipal };
      refiCashFee = financed ? 0 : totalCosts;
      refinanceCosts += totalCosts;
      cashDownTotal += cashDown;
      balance = newPrincipal;
      endMonth = refinance.month + refinance.newTenorMonths;
    }

    const fee = prepayFee + refiCashFee;
    const cashDown = refi?.cashDown ?? 0;
    const totalOut = paid + prepayment + fee + cashDown;
    cumPaid += totalOut;
    cumPrincipal += principal + prepayment + cashDown;
    cumInterest += interest;
    cumFee += fee;
    cumPrepaid += prepayment;
    cumPrepayFee += prepayFee;

    rows.push({
      month,
      segmentIndex,
      loan: segment.loan,
      loanSegmentIndex: segment.loanSegmentIndex,
      annualRate: segment.annualRate,
      kind: segment.kind,
      openingBalance: opening,
      installment: paid,
      principal,
      interest,
      prepayment,
      fee,
      ...(refi ? { refinance: refi } : {}),
      totalOut,
      closingBalance: balance,
      cumPaid,
      cumPrincipal,
      cumInterest,
      cumFee,
    });

    const sum = summaries[summaries.length - 1]!;
    sum.endMonth = month;
    sum.months += 1;
    sum.closingBalance = balance;
    sum.totalPaid += totalOut;
    sum.totalPrincipal += principal + prepayment + cashDown;
    sum.totalInterest += interest;
    sum.totalPrepaid += prepayment;
    sum.totalFee += fee;
  }

  return {
    input,
    prepayments,
    ...(refinance ? { refinance } : {}),
    rows,
    segments: summaries,
    totals: {
      paid: cumPaid,
      principal: cumPrincipal,
      interest: cumInterest,
      prepaid: cumPrepaid,
      fee: cumFee,
      prepayFee: cumPrepayFee,
      refinanceCosts,
      cashDown: cashDownTotal,
    },
    payoffMonth: rows.length,
  };
}

export type MonthLookup = {
  /** State after paying month N (sisa pokok, cumulative totals). Undefined for N = 0. */
  after?: ScheduleRow;
  /** The payment due in month N + 1. Undefined when N is the last month. */
  next?: ScheduleRow;
};

/**
 * "Cek bulan": sisa pokok after month N and the breakdown of month N + 1.
 * N = 0 means "before the first payment".
 */
export function lookupMonth(schedule: Schedule, month: number): MonthLookup {
  const last = schedule.rows.length;
  if (!Number.isInteger(month) || month < 0 || month > last) {
    throw new RangeError(`Bulan harus antara 0 dan ${last}.`);
  }
  return {
    after: month >= 1 ? schedule.rows[month - 1] : undefined,
    next: month < last ? schedule.rows[month] : undefined,
  };
}
