package com.jldevstudio.kpr.state

import com.jldevstudio.kpr.engine.Sen
import com.jldevstudio.kpr.engine.toPrecision
import java.math.BigDecimal
import java.math.RoundingMode
import kotlin.math.abs

// Written by hand so the output stays Indonesian whatever the phone language or Android version.

fun groupThousands(digits: String): String = digits.reversed().chunked(3).joinToString(".").reversed()

/** 482510823 -> "Rp4.825.108,23" */
fun formatRupiah(sen: Sen): String {
    val value = abs(sen)
    val cents = (value % 100).toString().padStart(2, '0')
    return "${if (sen < 0) "-" else ""}Rp${groupThousands((value / 100).toString())},$cents"
}

/** 0.0699 -> "6,99%" */
fun formatPercent(rate: Double): String =
    BigDecimal.valueOf(toPrecision(rate * 100, 12)).setScale(3, RoundingMode.HALF_UP)
        .stripTrailingZeros().toPlainString().replace('.', ',') + "%"

/** 27 -> "2 th 3 bln" */
fun formatDuration(months: Int): String {
    val years = months / 12
    val rest = months % 12
    return listOfNotNull(
        "$years th".takeIf { years > 0 },
        "$rest bln".takeIf { rest > 0 || years == 0 },
    ).joinToString(" ")
}

fun formatMonthRange(start: Int, end: Int): String = if (start == end) "bln $start" else "bln $start–$end"

val MONTH_NAMES = listOf("Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des")

private val YEAR_MONTH = Regex("""(\d{4})-(0[1-9]|1[0-2])""")

/** "2026-03" -> months since year 0, or null when empty or invalid. */
fun parseYm(ym: String): Int? {
    val (year, month) = YEAR_MONTH.matchEntire(ym)?.destructured ?: return null
    return year.toInt() * 12 + month.toInt() - 1
}

/** Calendar name of payment month [n]: ("2026-01", 39) -> "Mar 2029" */
fun formatCalendarMonth(startYm: String, n: Int): String? {
    val index = (parseYm(startYm) ?: return null) + n - 1
    return "${MONTH_NAMES[index % 12]} ${index / 12}"
}

/** Payment month at the given calendar month. Zero or less when the first payment is still ahead. */
fun paymentMonthAt(startYm: String, year: Int, month: Int): Int? = parseYm(startYm)?.let { year * 12 + month - it }
