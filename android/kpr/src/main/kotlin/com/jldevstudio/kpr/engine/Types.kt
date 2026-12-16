package com.jldevstudio.kpr.engine

/** Whole sen (Rp x 100), so Rp4.825.108,23 is 482510823. */
typealias Sen = Long

enum class RateKind { FIXED, FLOATING }

/*
 * Inputs use Double because form fields can be empty (NaN) or have decimals.
 * Validation rejects those before anything is calculated.
 */

/** [annualRate] is a decimal: 0.0525 for 5,25%. */
data class RateSegment(val months: Double, val annualRate: Double, val kind: RateKind)

data class LoanInput(val principal: Double, val tenorMonths: Double, val segments: List<RateSegment>)

enum class PrepaymentMode { REDUCE_TENOR, REDUCE_INSTALLMENT }

/** Repeats up to and including month [until], or to the end of the loan when null. */
data class Recurring(val everyMonths: Double, val until: Double? = null)

/** Applied right after the installment of [month]. The fee is paid on top of [amount]. */
data class Prepayment(
    val month: Double,
    val amount: Double,
    val mode: PrepaymentMode,
    val feePct: Double = 0.0,
    val recurring: Recurring? = null,
)

/** Take over by another bank, right after the installment and extra payment of [month]. */
data class Refinance(
    val month: Double,
    val newTenorMonths: Double,
    val segments: List<RateSegment>,
    val oldPenaltyPct: Double = 0.0,
    val provisiPct: Double = 0.0,
    val otherCosts: Double = 0.0,
    val financeCosts: Boolean = false,
    val cashDown: Double = 0.0,
)

data class RefinanceEvent(
    val oldBalance: Sen,
    val cashDown: Sen,
    val penalty: Sen,
    val provisi: Sen,
    val otherCosts: Sen,
    val totalCosts: Sen,
    val financed: Boolean,
    val newPrincipal: Sen,
)

enum class LoanSide { OLD, NEW }

data class ScheduleRow(
    val month: Int,
    val segmentIndex: Int,
    val loan: LoanSide,
    /** Position of the period within its own loan. */
    val loanSegmentIndex: Int,
    val annualRate: Double,
    val kind: RateKind,
    val openingBalance: Sen,
    /** Regular payment only: [principal] + [interest]. */
    val installment: Sen,
    val principal: Sen,
    val interest: Sen,
    val prepayment: Sen,
    /** Fees paid in cash this month. */
    val fee: Sen,
    val refinance: RefinanceEvent?,
    val totalOut: Sen,
    /** After a take over this is the new loan. */
    val closingBalance: Sen,
    val cumPaid: Sen,
    val cumPrincipal: Sen,
    val cumInterest: Sen,
    val cumFee: Sen,
)

data class SegmentSummary(
    val index: Int,
    val loan: LoanSide,
    val loanSegmentIndex: Int,
    val startMonth: Int,
    /** Last month actually paid, which can be earlier than planned. */
    val endMonth: Int,
    val annualRate: Double,
    val kind: RateKind,
    val installment: Sen,
    val openingBalance: Sen,
    val closingBalance: Sen,
    val totalPaid: Sen,
    val totalPrincipal: Sen,
    val totalInterest: Sen,
    val totalPrepaid: Sen,
    val totalFee: Sen,
)

data class ScheduleTotals(
    val paid: Sen,
    val principal: Sen,
    val interest: Sen,
    val prepaid: Sen,
    /** Fees paid in cash. */
    val fee: Sen,
    val prepayFee: Sen,
    /** All take over costs, in cash or added to the loan. */
    val refinanceCosts: Sen,
    val cashDown: Sen,
)

data class Schedule(
    val input: LoanInput,
    val rows: List<ScheduleRow>,
    /** Only periods the loan actually reached. */
    val segments: List<SegmentSummary>,
    val totals: ScheduleTotals,
) {
    val payoffMonth: Int get() = rows.size
}

class LoanValidationException(val errors: List<String>) : Exception(errors.joinToString(" "))
