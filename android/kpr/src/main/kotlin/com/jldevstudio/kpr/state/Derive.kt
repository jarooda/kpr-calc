package com.jldevstudio.kpr.state

import com.jldevstudio.kpr.engine.LoanInput
import com.jldevstudio.kpr.engine.LoanValidationException
import com.jldevstudio.kpr.engine.Prepayment
import com.jldevstudio.kpr.engine.Recurring
import com.jldevstudio.kpr.engine.Refinance
import com.jldevstudio.kpr.engine.ScenarioResult
import com.jldevstudio.kpr.engine.Schedule
import com.jldevstudio.kpr.engine.SchemeType
import com.jldevstudio.kpr.engine.SegmentsResult
import com.jldevstudio.kpr.engine.Tier
import com.jldevstudio.kpr.engine.buildSchedule
import com.jldevstudio.kpr.engine.buildSegments
import com.jldevstudio.kpr.engine.isWhole
import com.jldevstudio.kpr.engine.scenarioResult
import com.jldevstudio.kpr.engine.toSen
import kotlin.math.floor

/** JavaScript's Math.round. Kotlin's round() sends halves to the even number instead. */
private fun jsRound(x: Double) = floor(x + 0.5)

val AppState.tenorMonths: Double get() = jsRound(tenorYears * 12)

val AppState.downPaymentRp: Double
    get() = when (dp) {
        is DownPayment.Percent -> jsRound(priceRp * dp.pct / 100)
        is DownPayment.Rupiah -> dp.rp
    }

val AppState.downPaymentPct: Double
    get() = when (dp) {
        is DownPayment.Percent -> dp.pct
        is DownPayment.Rupiah -> if (priceRp > 0) dp.rp / priceRp * 100 else 0.0
    }

val AppState.plafonRp: Double get() = priceRp - downPaymentRp

sealed interface Derived {
    data class Ok(val schedule: Schedule) : Derived
    data class Invalid(val errors: List<String>) : Derived
}

private fun schemeSegments(scheme: SchemeState, tenorMonths: Double) = buildSegments(
    type = scheme.type,
    tiers = scheme.activeTiers.map { Tier(it.months, it.ratePct / 100) },
    floatingRate = scheme.floatingRatePct / 100,
    autoFillLast = scheme.autoFillLast,
    floatingMonths = scheme.floatingMonths,
    tenorMonths = tenorMonths,
)

fun derive(state: AppState): Derived {
    val errors = buildList {
        if (!(state.priceRp > 0)) add("Isi harga properti.")
        if (state.downPaymentRp < 0) add("Uang muka tidak boleh negatif.")
        if (state.plafonRp <= 0) add("Uang muka harus lebih kecil dari harga properti.")
        if (!isWhole(state.tenorYears) || state.tenorYears < 1 || state.tenorYears > 35) add("Tenor harus 1–35 tahun.")
    }
    if (errors.isNotEmpty()) return Derived.Invalid(errors)

    return when (val built = schemeSegments(state.scheme, state.tenorMonths)) {
        is SegmentsResult.Invalid -> Derived.Invalid(built.errors)
        is SegmentsResult.Ok -> try {
            Derived.Ok(buildSchedule(LoanInput(toSen(state.plafonRp), state.tenorMonths, built.segments)))
        } catch (e: LoanValidationException) {
            Derived.Invalid(e.errors)
        }
    }
}

/** Length of each active tier and of the floating period. The automatic one can be 0 or less when tiers do not fit. */
class Lengths(val tiers: List<Double>, val floating: Double?)

fun displayedLengths(scheme: SchemeState, tenorMonths: Double): Lengths {
    val tiers = scheme.activeTiers.map { it.months }
    return when {
        scheme.type == SchemeType.FIXED -> Lengths(listOf(tenorMonths), null)
        !scheme.autoFillLast -> Lengths(tiers, scheme.floatingMonths.takeIf { scheme.type.hasFloating })
        scheme.type.hasFloating -> Lengths(tiers, tenorMonths - tiers.sum())
        else -> Lengths(tiers.dropLast(1) + (tenorMonths - tiers.dropLast(1).sum()), null)
    }
}

private fun ScenarioRow.toPrepayments() = payments.map { p ->
    Prepayment(
        month = p.month,
        amount = toSen(p.amountRp),
        mode = mode,
        feePct = feePct / 100,
        recurring = if (p.repeat) Recurring(p.everyMonths, p.untilMonth.takeIf { it.isFinite() }) else null,
    )
}

private fun Double.orZero() = if (isFinite()) this else 0.0

sealed interface Outcome {
    val scenario: ScenarioRow

    class Ok(override val scenario: ScenarioRow, val result: ScenarioResult) : Outcome
    class Invalid(override val scenario: ScenarioRow, val errors: List<String>) : Outcome
}

/** A scenario with mistakes reports them without affecting the others. */
fun deriveScenarios(state: AppState, baseline: Schedule): List<Outcome> = state.scenarios.map { deriveScenario(it, baseline) }

private fun deriveScenario(sc: ScenarioRow, baseline: Schedule): Outcome {
    if (sc.payments.isEmpty() && sc.refinance == null) {
        return Outcome.Invalid(sc, listOf("Tambahkan minimal 1 pembayaran ekstra atau take over."))
    }
    if (sc.payments.isNotEmpty() && (!sc.feePct.isFinite() || sc.feePct < 0 || sc.feePct >= 100)) {
        return Outcome.Invalid(sc, listOf("Biaya harus antara 0% dan 100%."))
    }
    val refinance = sc.refinance?.let { r ->
        when (val built = schemeSegments(r.scheme, r.newTenorMonths)) {
            is SegmentsResult.Invalid -> return Outcome.Invalid(sc, built.errors.map { "Bank baru: $it" })
            is SegmentsResult.Ok -> Refinance(
                month = r.month,
                newTenorMonths = r.newTenorMonths,
                segments = built.segments,
                oldPenaltyPct = r.oldPenaltyPct / 100,
                provisiPct = r.provisiPct / 100,
                otherCosts = toSen(r.otherCostsRp.orZero()),
                financeCosts = r.financeCosts,
                cashDown = toSen(r.cashDownRp.orZero()),
            )
        }
    }
    return try {
        Outcome.Ok(sc, scenarioResult(baseline, sc.toPrepayments(), refinance))
    } catch (e: LoanValidationException) {
        Outcome.Invalid(sc, e.errors)
    }
}
