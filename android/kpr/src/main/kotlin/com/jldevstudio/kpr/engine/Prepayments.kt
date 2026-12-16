package com.jldevstudio.kpr.engine

import java.util.TreeMap
import kotlin.math.min

internal class PrepaymentEvent(val amount: Sen, val feePct: Double, val mode: PrepaymentMode)

/** Months a payment falls on, within the tenor. Assumes valid input. */
internal fun prepaymentMonths(p: Prepayment, tenorMonths: Int): IntProgression {
    val first = p.month.toInt()
    val repeat = p.recurring ?: return first..first
    val last = min(repeat.until ?: tenorMonths.toDouble(), tenorMonths.toDouble()).toInt()
    return first..last step repeat.everyMonths.toInt()
}

/** Payments in the same month are merged, with a fee rate weighted by amount. */
internal fun expandPrepayments(prepayments: List<Prepayment>, tenorMonths: Int): Map<Int, PrepaymentEvent> {
    class Sum(var amount: Double = 0.0, var fee: Double = 0.0, var mode: PrepaymentMode)

    val byMonth = TreeMap<Int, Sum>()
    for (p in prepayments) for (month in prepaymentMonths(p, tenorMonths)) {
        val sum = byMonth.getOrPut(month) { Sum(mode = p.mode) }
        sum.amount += p.amount
        sum.fee += p.amount * p.feePct
        sum.mode = p.mode
    }
    return byMonth.mapValues { (_, s) -> PrepaymentEvent(s.amount.toLong(), s.fee / s.amount, s.mode) }
}
