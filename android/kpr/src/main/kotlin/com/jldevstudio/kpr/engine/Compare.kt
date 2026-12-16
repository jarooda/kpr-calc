package com.jldevstudio.kpr.engine

class ScenarioResult(
    val schedule: Schedule,
    /** All costs, in cash or added to the loan. */
    val totalFee: Sen,
    /** Extra payments, cash at take over, and fees paid in cash. */
    val cashOut: Sen,
    val interestSaved: Sen,
    /** Total paid without the scenario minus total paid with it. */
    val netSaving: Sen,
    val monthsSaved: Int,
    val installmentAfterFirstPrepay: Sen?,
    val installmentAfterRefinance: Sen?,
)

fun scenarioResult(baseline: Schedule, prepayments: List<Prepayment>, refinance: Refinance?): ScenarioResult {
    val schedule = buildSchedule(baseline.input, prepayments, refinance)
    val totals = schedule.totals
    // rows[n] is month n + 1, the installment right after month n.
    fun installmentAfter(row: ScheduleRow?) = row?.let { schedule.rows.getOrNull(it.month)?.installment }
    return ScenarioResult(
        schedule = schedule,
        totalFee = totals.prepayFee + totals.refinanceCosts,
        cashOut = totals.prepaid + totals.cashDown + totals.fee,
        interestSaved = baseline.totals.interest - totals.interest,
        netSaving = baseline.totals.paid - totals.paid,
        monthsSaved = baseline.payoffMonth - schedule.payoffMonth,
        installmentAfterFirstPrepay = installmentAfter(schedule.rows.find { it.prepayment > 0 }),
        installmentAfterRefinance = installmentAfter(schedule.rows.find { it.refinance != null }),
    )
}
