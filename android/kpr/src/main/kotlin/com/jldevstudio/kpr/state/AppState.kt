package com.jldevstudio.kpr.state

import com.jldevstudio.kpr.engine.PrepaymentMode
import com.jldevstudio.kpr.engine.SchemeType
import java.util.concurrent.atomic.AtomicLong

const val MAX_SCENARIOS = 4

private val ids = AtomicLong()
private fun nextId() = ids.incrementAndGet()

// Empty fields are NaN. Rates are in percent (4.0 is 4%) and amounts in rupiah.

data class TierRow(val months: Double, val ratePct: Double, val id: Long = nextId())

data class SchemeState(
    val type: SchemeType,
    val tiers: List<TierRow>,
    val floatingRatePct: Double,
    val autoFillLast: Boolean,
    /** Used only when [autoFillLast] is off. */
    val floatingMonths: Double,
)

data class PaymentRow(
    val month: Double,
    val amountRp: Double,
    val repeat: Boolean = false,
    val everyMonths: Double = 12.0,
    /** Empty means until the loan is paid off. */
    val untilMonth: Double = Double.NaN,
    val id: Long = nextId(),
)

data class RefinanceRow(
    val month: Double,
    val newTenorMonths: Double,
    val scheme: SchemeState,
    val oldPenaltyPct: Double,
    val provisiPct: Double,
    val otherCostsRp: Double,
    val financeCosts: Boolean,
    val cashDownRp: Double,
)

data class ScenarioRow(
    val name: String,
    val mode: PrepaymentMode,
    val feePct: Double,
    val payments: List<PaymentRow>,
    val refinance: RefinanceRow? = null,
    val id: Long = nextId(),
)

sealed interface DownPayment {
    data class Percent(val pct: Double) : DownPayment
    data class Rupiah(val rp: Double) : DownPayment
}

data class AppState(
    val priceRp: Double,
    val dp: DownPayment,
    val tenorYears: Double,
    /** First payment month as "YYYY-MM", or "". */
    val startYm: String,
    val scheme: SchemeState,
    val scenarios: List<ScenarioRow>,
    /** Scenario shown in the table; null for the loan without extra payments. */
    val viewScenarioId: Long?,
)

fun exampleState() = AppState(
    priceRp = 625_000_000.0,
    dp = DownPayment.Percent(20.0),
    tenorYears = 15.0,
    startYm = "",
    scheme = SchemeState(
        type = SchemeType.TIERED_FLOATING,
        tiers = listOf(TierRow(36.0, 4.0), TierRow(24.0, 6.0), TierRow(60.0, 8.0)),
        floatingRatePct = 11.0,
        autoFillLast = true,
        floatingMonths = 60.0,
    ),
    scenarios = listOf(
        ScenarioRow("Skenario A", PrepaymentMode.REDUCE_INSTALLMENT, 2.0, listOf(PaymentRow(37.0, 100_000_000.0))),
        ScenarioRow("Skenario B", PrepaymentMode.REDUCE_TENOR, 2.0, listOf(PaymentRow(37.0, 100_000_000.0))),
        ScenarioRow("Skenario C", PrepaymentMode.REDUCE_TENOR, 0.0, emptyList(), newRefinance(60.0, 120.0)),
    ),
    viewScenarioId = null,
)

/** A common offer: 3 years fixed, then floating. */
fun newRefinance(month: Double, newTenorMonths: Double) = RefinanceRow(
    month = month,
    newTenorMonths = newTenorMonths,
    scheme = SchemeState(
        type = SchemeType.FIXED_FLOATING,
        tiers = listOf(TierRow(36.0, 5.0)),
        floatingRatePct = 10.0,
        autoFillLast = true,
        floatingMonths = maxOf(newTenorMonths - 36, 1.0),
    ),
    oldPenaltyPct = 1.0,
    provisiPct = 1.0,
    otherCostsRp = 5_000_000.0,
    financeCosts = false,
    cashDownRp = 0.0,
)

fun SchemeState.withType(type: SchemeType) =
    copy(type = type, tiers = tiers.ifEmpty { listOf(TierRow(36.0, 5.0)) })

fun SchemeState.updateTier(id: Long, change: (TierRow) -> TierRow) =
    copy(tiers = tiers.map { if (it.id == id) change(it) else it })

fun SchemeState.addTier() =
    copy(tiers = tiers + TierRow(12.0, tiers.lastOrNull()?.let { it.ratePct + 1 } ?: 5.0))

fun SchemeState.removeTier(id: Long) = if (tiers.size <= 1) this else copy(tiers = tiers.filter { it.id != id })

fun SchemeState.moveTier(id: Long, by: Int): SchemeState {
    val from = tiers.indexOfFirst { it.id == id }
    val to = from + by
    if (from < 0 || to !in tiers.indices) return this
    return copy(tiers = tiers.toMutableList().apply { add(to, removeAt(from)) })
}

/** Tiers the chosen scheme uses. The others stay stored, so switching back restores them. */
val SchemeState.activeTiers: List<TierRow> get() = if (type.singleTier) tiers.take(1) else tiers

private fun AppState.freeName(): String {
    val letter = ('A'..'H').firstOrNull { l -> scenarios.none { it.name == "Skenario $l" } }
    return "Skenario ${letter ?: (scenarios.size + 1)}"
}

fun AppState.updateScenario(id: Long, change: (ScenarioRow) -> ScenarioRow) =
    copy(scenarios = scenarios.map { if (it.id == id) change(it) else it })

fun AppState.addScenario(): AppState {
    if (scenarios.size >= MAX_SCENARIOS) return this
    val payment = PaymentRow(12.0, 50_000_000.0)
    return copy(scenarios = scenarios + ScenarioRow(freeName(), PrepaymentMode.REDUCE_TENOR, 0.0, listOf(payment)))
}

fun AppState.duplicateScenario(id: Long): AppState {
    val source = scenarios.find { it.id == id }
    if (source == null || scenarios.size >= MAX_SCENARIOS) return this
    val duplicate = source.copy(
        id = nextId(),
        name = freeName(),
        payments = source.payments.map { it.copy(id = nextId()) },
        refinance = source.refinance?.let { r ->
            r.copy(scheme = r.scheme.copy(tiers = r.scheme.tiers.map { it.copy(id = nextId()) }))
        },
    )
    return copy(scenarios = scenarios + duplicate)
}

fun AppState.removeScenario(id: Long) = copy(
    scenarios = scenarios.filter { it.id != id },
    viewScenarioId = viewScenarioId.takeIf { it != id },
)

fun ScenarioRow.addPayment(): ScenarioRow {
    val last = payments.lastOrNull()
    val month = if (last != null && last.month.isFinite()) last.month + 12 else 12.0
    return copy(payments = payments + PaymentRow(month, last?.amountRp ?: 50_000_000.0))
}

/** Starts at the end of the first fixed period, with the remaining tenor. */
fun AppState.setRefinance(scenarioId: Long, on: Boolean) = updateScenario(scenarioId) { sc ->
    if (!on) return@updateScenario sc.copy(refinance = null)
    if (sc.refinance != null) return@updateScenario sc
    val tenor = tenorMonths.takeIf { it.isFinite() } ?: 180.0
    val firstFixed = scheme.tiers.firstOrNull()?.months?.takeIf { it.isFinite() && scheme.type != SchemeType.FIXED } ?: 36.0
    val month = firstFixed.coerceAtLeast(1.0).coerceAtMost(maxOf(tenor - 1, 1.0))
    sc.copy(refinance = newRefinance(month, maxOf(tenor - month, 1.0)))
}
