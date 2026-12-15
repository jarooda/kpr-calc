/**
 * All money values in the engine are integer **sen** (Rp × 100), so
 * Rp4.825.108,23 is stored as 482510823. Convert with `toSen` / `fromSen`
 * from ./money and format for display with ./format.
 */
export type Sen = number;

export type RateKind = 'fixed' | 'floating';

export type RateSegment = {
  /** Segment length in months (integer ≥ 1). */
  months: number;
  /** Annual rate as a decimal, e.g. 0.0525 for 5,25%. */
  annualRate: number;
  kind: RateKind;
};

export type LoanInput = {
  /** Plafon kredit (harga rumah − DP), in sen. */
  principal: Sen;
  /** Must equal the sum of segment months. */
  tenorMonths: number;
  segments: RateSegment[];
};

/**
 * What an extra payment does to the rest of the loan:
 * - 'reduce-installment' (kurangi angsuran): same end month, lower installment.
 * - 'reduce-tenor' (percepat tenor): about the same installment, loan ends earlier.
 */
export type PrepaymentMode = 'reduce-tenor' | 'reduce-installment';

export type Prepayment = {
  /** Bulan ke-N; applied right after that month's regular installment. */
  month: number;
  /** Amount that goes to sisa pokok, in sen. Clamped to the balance (pelunasan penuh). */
  amount: Sen;
  /** Repeat every `everyMonths`, up to and including month `until` (default: end of loan). */
  recurring?: { everyMonths: number; until?: number };
  mode: PrepaymentMode;
  /** Biaya pelunasan as a decimal (0.02 = 2%), charged on top of `amount`. Default 0. */
  feePct?: number;
};

/**
 * Refinance / take over KPR to another bank, right after month `month`'s
 * installment (and any extra payment that month). The new bank pays off the
 * old balance; the new loan has its own tenor and rate segments.
 */
export type Refinance = {
  /** Bulan ke-N of the old loan when the take over happens. */
  month: number;
  /** Tenor of the new loan in months; sum of `segments` months. */
  newTenorMonths: number;
  /** Rate segments of the new loan. */
  segments: RateSegment[];
  /** Penalti pelunasan at the old bank, decimal of the balance paid off. Default 0. */
  oldPenaltyPct?: number;
  /** Provisi at the new bank, decimal of the new loan amount. Default 0. */
  provisiPct?: number;
  /** Other new-bank costs (admin, appraisal, notaris/APHT, asuransi…), in sen. Default 0. */
  otherCosts?: Sen;
  /** true: costs are added to the new loan; false (default): paid in cash. */
  financeCosts?: boolean;
  /** Cash paid at take over to lower the new loan, in sen. Default 0. */
  cashDown?: Sen;
};

/** What happened at the take over month. */
export type RefinanceEvent = {
  /** Sisa pokok paid off at the old bank (before cash down). */
  oldBalance: Sen;
  /** Cash down actually applied (clamped to the balance). */
  cashDown: Sen;
  penalty: Sen;
  provisi: Sen;
  otherCosts: Sen;
  /** penalty + provisi + otherCosts. */
  totalCosts: Sen;
  financed: boolean;
  /** Plafon of the new loan. */
  newPrincipal: Sen;
};

export type LoanSide = 'old' | 'new';

export type ScheduleRow = {
  /** 1-based month number (bulan ke-). */
  month: number;
  /** Index into Schedule.segments (all phases, old loan then new loan). */
  segmentIndex: number;
  /** Which loan this month belongs to ('new' only after a refinance). */
  loan: LoanSide;
  /** Index of the phase within its own loan (jenjang number − 1). */
  loanSegmentIndex: number;
  annualRate: number;
  kind: RateKind;
  /** Sisa pokok before this month's payment. */
  openingBalance: Sen;
  /** Angsuran = principal + interest (regular payment only). */
  installment: Sen;
  principal: Sen;
  interest: Sen;
  /** Extra payment to sisa pokok this month (0 if none). */
  prepayment: Sen;
  /** Fees paid in cash this month: biaya pelunasan + refinance costs not added to the new loan. */
  fee: Sen;
  /** Take over details, only on the refinance month. */
  refinance?: RefinanceEvent;
  /** All cash out this month = installment + prepayment + fee + refinance cash down. */
  totalOut: Sen;
  /** Sisa pokok after this month (after a refinance: the new loan's plafon). */
  closingBalance: Sen;
  /** Cumulative from month 1 up to and including this month. cumPaid = cumPrincipal + cumInterest + cumFee. */
  cumPaid: Sen;
  /** Principal you paid: installments' principal + prepayments + refinance cash down. */
  cumPrincipal: Sen;
  cumInterest: Sen;
  cumFee: Sen;
};

export type SegmentSummary = {
  index: number;
  loan: LoanSide;
  /** Index of the phase within its own loan (jenjang number − 1). */
  loanSegmentIndex: number;
  startMonth: number;
  /** Last month actually paid in this segment (earlier than planned if the loan was paid off early). */
  endMonth: number;
  months: number;
  annualRate: number;
  kind: RateKind;
  /** Installment set at the start of this segment (a prepayment or the last month may change it). */
  installment: Sen;
  openingBalance: Sen;
  closingBalance: Sen;
  /** All money out in this segment, including prepayments and fees. */
  totalPaid: Sen;
  /** Includes prepayments. */
  totalPrincipal: Sen;
  totalInterest: Sen;
  totalPrepaid: Sen;
  totalFee: Sen;
};

export type ScheduleTotals = {
  /** All cash out = principal + interest + fee. */
  paid: Sen;
  /** Principal you paid (incl. prepayments and cash down); = loan principal + refinance costs added to the new loan. */
  principal: Sen;
  interest: Sen;
  prepaid: Sen;
  /** Fees paid in cash (biaya pelunasan + refinance costs paid in cash). */
  fee: Sen;
  /** Biaya pelunasan on extra payments only. */
  prepayFee: Sen;
  /** All refinance costs (penalty + provisi + other), cash or added to the loan. */
  refinanceCosts: Sen;
  /** Refinance cash down. */
  cashDown: Sen;
};

export type Schedule = {
  input: LoanInput;
  prepayments: Prepayment[];
  refinance?: Refinance;
  rows: ScheduleRow[];
  /** Only segments the loan actually reached. */
  segments: SegmentSummary[];
  totals: ScheduleTotals;
  /** Month of the last payment (lunas di bulan ke-). */
  payoffMonth: number;
};
