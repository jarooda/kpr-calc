package com.jldevstudio.kpr.engine

import java.math.BigDecimal
import java.math.MathContext
import java.math.RoundingMode
import kotlin.math.floor
import kotlin.math.pow

/** Same as JavaScript's `toPrecision`, which rounds the exact binary value. */
internal fun toPrecision(x: Double, digits: Int): Double =
    BigDecimal(x).round(MathContext(digits, RoundingMode.HALF_UP)).toDouble()

/** Half up, away from zero. The 15-digit step drops noise such as 2.4999999999997. */
fun roundHalfUp(x: Double): Double {
    if (!x.isFinite()) return x
    val clean = toPrecision(x, 15)
    return if (clean >= 0) floor(clean + 0.5) else -floor(-clean + 0.5)
}

fun toSen(rupiah: Double): Double = roundHalfUp(rupiah * 100)

internal fun isWhole(x: Double): Boolean = x.isFinite() && floor(x) == x

/** Numbers inside messages, written the way the website writes them. */
internal fun plain(x: Double): String = if (isWhole(x)) x.toLong().toString() else x.toString()

fun monthlyInterest(balance: Sen, annualRate: Double): Sen = roundHalfUp(balance * (annualRate / 12)).toLong()

/** Installment that pays off [balance] in [months]: balance x r / (1 - (1 + r)^-n). */
fun annuityPayment(balance: Sen, annualRate: Double, months: Int): Sen {
    require(months >= 1) { "months must be at least 1, got $months" }
    if (balance <= 0) return 0
    val r = annualRate / 12
    if (r == 0.0) return roundHalfUp(balance.toDouble() / months).toLong()
    return roundHalfUp((balance * r) / (1 - (1 + r).pow(-months.toDouble()))).toLong()
}
