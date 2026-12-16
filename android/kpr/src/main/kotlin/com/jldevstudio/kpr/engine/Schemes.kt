package com.jldevstudio.kpr.engine

enum class SchemeType(val hasFloating: Boolean, val singleTier: Boolean) {
    FIXED(false, true),
    FIXED_FLOATING(true, true),
    TIERED(false, false),
    TIERED_FLOATING(true, false),
}

data class Tier(val months: Double, val annualRate: Double)

sealed interface SegmentsResult {
    data class Ok(val segments: List<RateSegment>) : SegmentsResult
    data class Invalid(val errors: List<String>) : SegmentsResult
}

/** Turns a scheme into rate periods. With [autoFillLast], the last one takes the remaining tenor. */
fun buildSegments(
    type: SchemeType,
    tiers: List<Tier>,
    floatingRate: Double,
    autoFillLast: Boolean,
    floatingMonths: Double,
    tenorMonths: Double,
): SegmentsResult {
    if (!isWhole(tenorMonths) || tenorMonths < 1) return SegmentsResult.Invalid(listOf("Tenor minimal 1 bulan."))
    if (tiers.isEmpty()) return SegmentsResult.Invalid(listOf("Minimal harus ada 1 jenjang bunga."))
    fun fixed(months: Double, rate: Double) = RateSegment(months, rate, RateKind.FIXED)
    if (type == SchemeType.FIXED) return SegmentsResult.Ok(listOf(fixed(tenorMonths, tiers[0].annualRate)))

    val errors = mutableListOf<String>()
    if (type.singleTier && tiers.size != 1) errors += "Fixed + Floating hanya punya 1 periode fixed."
    if (type.hasFloating && !floatingRate.isFinite()) errors += "Isi suku bunga floating."

    val typedTiers = if (!type.hasFloating && autoFillLast) tiers.dropLast(1) else tiers
    typedTiers.forEachIndexed { i, t ->
        if (!isWhole(t.months) || t.months < 1) errors += "Jenjang ${i + 1}: lama periode minimal 1 bulan."
    }
    val typedSum = typedTiers.sumOf { it.months }

    val remainder: Double
    if (autoFillLast) {
        remainder = tenorMonths - typedSum
        if (remainder < 1) {
            val what = if (type.hasFloating) "periode floating" else "jenjang ${tiers.size}"
            errors += "Total jenjang (${plain(typedSum)} bln) harus kurang dari tenor (${plain(tenorMonths)} bln) agar masih ada $what."
        }
    } else {
        remainder = if (type.hasFloating) floatingMonths else 0.0
        if (type.hasFloating && (!isWhole(remainder) || remainder < 1)) errors += "Periode floating minimal 1 bulan."
        val total = typedSum + remainder
        if (total != tenorMonths) {
            errors += "Total periode (${plain(total)} bln) harus sama dengan tenor (${plain(tenorMonths)} bln)."
        }
    }
    if (errors.isNotEmpty()) return SegmentsResult.Invalid(errors)

    val typed = typedTiers.map { fixed(it.months, it.annualRate) }
    return SegmentsResult.Ok(
        when {
            type.hasFloating -> typed + RateSegment(remainder, floatingRate, RateKind.FLOATING)
            autoFillLast -> typed + fixed(remainder, tiers.last().annualRate)
            else -> typed
        },
    )
}
