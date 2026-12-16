package com.jldevstudio.kpr.state

import java.math.BigDecimal

// Enough for Rp9,9 triliun, and amounts stay exact when stored in sen.
private const val MAX_INTEGER_DIGITS = 13
private val THOUSANDS_WITH_COMMAS = Regex("""\d{1,3}(,\d{3})+""")

/** Cleans typed or pasted text. Understands "Rp1.500.000,50", "1,500,000.00" and "6.99%". */
fun cleanNumberText(text: String, decimals: Int): String {
    var t = text.filter { it in '0'..'9' || it == '.' || it == ',' }
    val lastDot = t.lastIndexOf('.')
    val lastComma = t.lastIndexOf(',')
    if (lastDot >= 0 && lastComma >= 0) {
        // The last mark is the decimal one.
        t = if (lastComma > lastDot) t.replace(".", "") else t.replace(",", "").replaceFirst('.', ',')
    } else if (decimals > 0) {
        t = t.replace('.', ',')
    } else {
        t = t.replace(".", "")
        if (THOUSANDS_WITH_COMMAS.matches(t)) t = t.replace(",", "")
    }
    val parts = t.split(',')
    val whole = parts[0].take(MAX_INTEGER_DIGITS)
    return if (decimals > 0 && parts.size > 1) "$whole,${parts.drop(1).joinToString("").take(decimals)}" else whole
}

/** NaN when empty. */
fun parseCleanNumber(text: String): Double =
    if (text.any { it in '0'..'9' }) text.replace(',', '.').toDouble() else Double.NaN

/** What a field shows for a stored value: "", "36" or "6,99". */
fun numberToText(value: Double, decimals: Int): String {
    if (!value.isFinite()) return ""
    val rounded = BigDecimal.valueOf(value).setScale(decimals, java.math.RoundingMode.HALF_UP)
    return (if (rounded.signum() == 0) "0" else rounded.stripTrailingZeros().toPlainString()).replace('.', ',')
}
