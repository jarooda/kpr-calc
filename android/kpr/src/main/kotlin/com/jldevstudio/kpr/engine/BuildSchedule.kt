package com.jldevstudio.kpr.engine

import kotlin.math.min

private class TimelineSegment(
    val rate: Double,
    val kind: RateKind,
    val loan: LoanSide,
    val loanSegmentIndex: Int,
    val startMonth: Int,
    val endMonth: Int,
)

/** Old loan up to the take over, then the new loan. */
private fun buildTimeline(input: LoanInput, refinance: Refinance?): List<TimelineSegment> = buildList {
    fun addLoan(segments: List<RateSegment>, loan: LoanSide, offset: Int, cutoff: Int) {
        var start = offset + 1
        segments.forEachIndexed { i, s ->
            val end = start + s.months.toInt() - 1
            if (start <= cutoff) add(TimelineSegment(s.annualRate, s.kind, loan, i, start, min(end, cutoff)))
            start = end + 1
        }
    }
    addLoan(input.segments, LoanSide.OLD, 0, (refinance?.month ?: input.tenorMonths).toInt())
    if (refinance != null) addLoan(refinance.segments, LoanSide.NEW, refinance.month.toInt(), Int.MAX_VALUE)
}

/** Fewest months in 1..[maxMonths] whose installment is at most [installment]. */
internal fun shortestTenor(balance: Sen, annualRate: Double, installment: Sen, maxMonths: Int): Int {
    var lo = 1
    var hi = maxMonths
    while (lo < hi) {
        val mid = (lo + hi) / 2
        if (annuityPayment(balance, annualRate, mid) <= installment) hi = mid else lo = mid + 1
    }
    return lo
}

/**
 * Monthly schedule with optional extra payments and take over. The rules are in web/PLAN.md,
 * and results must match web/src/lib/kpr/schedule.ts to the sen.
 *
 * @throws LoanValidationException on invalid input
 */
fun buildSchedule(
    input: LoanInput,
    prepayments: List<Prepayment> = emptyList(),
    refinance: Refinance? = null,
): Schedule {
    var errors = validateLoan(input)
    if (errors.isEmpty() && refinance != null) errors = validateRefinance(refinance, input.tenorMonths)
    if (errors.isNotEmpty()) throw LoanValidationException(errors)

    val tenorMonths = input.tenorMonths.toInt()
    val takeOverMonth = refinance?.month?.toInt()
    val totalMonths = if (refinance != null) takeOverMonth!! + refinance.newTenorMonths.toInt() else tenorMonths
    errors = validatePrepayments(prepayments, totalMonths)
    if (errors.isNotEmpty()) throw LoanValidationException(errors)

    val timeline = buildTimeline(input, refinance)
    val events = expandPrepayments(prepayments, totalMonths)
    val segmentOf = IntArray(totalMonths + 1)
    timeline.forEachIndexed { i, g -> for (m in g.startMonth..g.endMonth) segmentOf[m] = i }

    val rows = ArrayList<ScheduleRow>(totalMonths)
    val summaries = ArrayList<SegmentSummary>(timeline.size)
    var balance: Sen = input.principal.toLong()
    var endMonth = tenorMonths
    var installment: Sen = 0
    var cumPaid: Sen = 0
    var cumPrincipal: Sen = 0
    var cumInterest: Sen = 0
    var cumFee: Sen = 0
    var cumPrepaid: Sen = 0
    var cumPrepayFee: Sen = 0
    var refinanceCosts: Sen = 0
    var cashDownTotal: Sen = 0

    var month = 1
    while (month <= endMonth && balance > 0) {
        val segmentIndex = segmentOf[month]
        val segment = timeline[segmentIndex]

        if (month == segment.startMonth) {
            installment = annuityPayment(balance, segment.rate, endMonth - month + 1)
            summaries += SegmentSummary(
                segmentIndex, segment.loan, segment.loanSegmentIndex, month, month, segment.rate, segment.kind,
                installment, balance, balance, 0, 0, 0, 0, 0,
            )
        }

        val opening = balance
        val interest = monthlyInterest(opening, segment.rate)
        val principal = if (month == endMonth) opening else min(installment - interest, opening)
        val paid = principal + interest
        balance = opening - principal

        var prepayment: Sen = 0
        var prepayFee: Sen = 0
        val event = events[month]
        if (event != null && balance > 0) {
            prepayment = min(event.amount, balance)
            prepayFee = roundHalfUp(prepayment * event.feePct).toLong()
            balance -= prepayment
            if (balance > 0 && month < endMonth) {
                val nextRate = timeline[segmentOf[month + 1]].rate
                if (event.mode == PrepaymentMode.REDUCE_TENOR) {
                    endMonth = month + shortestTenor(balance, nextRate, installment, endMonth - month)
                }
                installment = annuityPayment(balance, nextRate, endMonth - month)
            }
        }

        var takeOver: RefinanceEvent? = null
        if (refinance != null && month == takeOverMonth && balance > 0) {
            val oldBalance = balance
            val cashDown = min(refinance.cashDown.toLong(), oldBalance)
            val financed = refinance.financeCosts
            val penalty = roundHalfUp(oldBalance * refinance.oldPenaltyPct).toLong()
            val otherCosts = refinance.otherCosts.toLong()
            val base = oldBalance - cashDown + if (financed) penalty + otherCosts else 0
            val provisi = roundHalfUp(base * refinance.provisiPct).toLong()
            val totalCosts = penalty + provisi + otherCosts
            balance = base + if (financed) provisi else 0
            takeOver = RefinanceEvent(oldBalance, cashDown, penalty, provisi, otherCosts, totalCosts, financed, balance)
            refinanceCosts += totalCosts
            cashDownTotal += cashDown
            endMonth = totalMonths
        }

        val fee = prepayFee + if (takeOver != null && !takeOver.financed) takeOver.totalCosts else 0
        val cashDown = takeOver?.cashDown ?: 0
        val totalOut = paid + prepayment + fee + cashDown
        cumPaid += totalOut
        cumPrincipal += principal + prepayment + cashDown
        cumInterest += interest
        cumFee += fee
        cumPrepaid += prepayment
        cumPrepayFee += prepayFee

        rows += ScheduleRow(
            month, segmentIndex, segment.loan, segment.loanSegmentIndex, segment.rate, segment.kind,
            opening, paid, principal, interest, prepayment, fee, takeOver, totalOut, balance,
            cumPaid, cumPrincipal, cumInterest, cumFee,
        )
        val sum = summaries.last()
        summaries[summaries.lastIndex] = sum.copy(
            endMonth = month,
            closingBalance = balance,
            totalPaid = sum.totalPaid + totalOut,
            totalPrincipal = sum.totalPrincipal + principal + prepayment + cashDown,
            totalInterest = sum.totalInterest + interest,
            totalPrepaid = sum.totalPrepaid + prepayment,
            totalFee = sum.totalFee + fee,
        )
        month++
    }

    return Schedule(
        input, rows, summaries,
        ScheduleTotals(cumPaid, cumPrincipal, cumInterest, cumPrepaid, cumFee, cumPrepayFee, refinanceCosts, cashDownTotal),
    )
}
