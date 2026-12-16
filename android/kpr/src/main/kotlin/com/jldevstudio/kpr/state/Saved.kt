package com.jldevstudio.kpr.state

import com.jldevstudio.kpr.engine.PrepaymentMode
import com.jldevstudio.kpr.engine.SchemeType
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

// Same JSON as web/src/persist.ts, so share links can use it later.

private const val VERSION = 1
private const val MAX_ROWS = 60

private val SCHEME_KEYS = mapOf(
    SchemeType.FIXED to "fixed",
    SchemeType.FIXED_FLOATING to "fixed-floating",
    SchemeType.TIERED to "tiered",
    SchemeType.TIERED_FLOATING to "tiered-floating",
)
private val MODE_KEYS = mapOf(
    PrepaymentMode.REDUCE_TENOR to "reduce-tenor",
    PrepaymentMode.REDUCE_INSTALLMENT to "reduce-installment",
)

private fun <K> Map<K, String>.keyOf(value: Any?): K? = entries.find { it.value == value }?.key

/** JSON has no NaN, so empty fields are stored as null. */
private fun JSONObject.putNumber(key: String, value: Double): JSONObject =
    put(key, if (value.isFinite()) value else JSONObject.NULL)

private fun <T> List<T>.toJson(write: (T) -> JSONObject) = JSONArray().also { array -> forEach { array.put(write(it)) } }

private fun SchemeState.toJson(): JSONObject = JSONObject()
    .put("type", SCHEME_KEYS.getValue(type))
    .put("tiers", tiers.toJson { JSONObject().putNumber("months", it.months).putNumber("ratePct", it.ratePct) })
    .putNumber("floatingRatePct", floatingRatePct)
    .put("autoFillLast", autoFillLast)
    .putNumber("floatingMonths", floatingMonths)

private fun PaymentRow.toJson(): JSONObject = JSONObject()
    .putNumber("month", month)
    .putNumber("amountRp", amountRp)
    .put("repeat", repeat)
    .putNumber("everyMonths", everyMonths)
    .putNumber("untilMonth", untilMonth)

private fun RefinanceRow.toJson(): JSONObject = JSONObject()
    .putNumber("month", month)
    .putNumber("newTenorMonths", newTenorMonths)
    .put("scheme", scheme.toJson())
    .putNumber("oldPenaltyPct", oldPenaltyPct)
    .putNumber("provisiPct", provisiPct)
    .putNumber("otherCostsRp", otherCostsRp)
    .put("financeCosts", financeCosts)
    .putNumber("cashDownRp", cashDownRp)

private fun ScenarioRow.toJson(): JSONObject = JSONObject()
    .put("name", name)
    .put("mode", MODE_KEYS.getValue(mode))
    .putNumber("feePct", feePct)
    .put("payments", payments.toJson { it.toJson() })
    .put("refinance", refinance?.toJson() ?: JSONObject.NULL)

private fun DownPayment.toJson(): JSONObject = when (this) {
    is DownPayment.Percent -> JSONObject().put("mode", "pct").putNumber("pct", pct)
    is DownPayment.Rupiah -> JSONObject().put("mode", "rp").putNumber("rp", rp)
}

fun serialize(state: AppState): String = JSONObject()
    .put("v", VERSION)
    .putNumber("priceRp", state.priceRp)
    .put("dp", state.dp.toJson())
    .putNumber("tenorYears", state.tenorYears)
    .put("startYm", state.startYm)
    .put("scheme", state.scheme.toJson())
    .put("scenarios", state.scenarios.toJson { it.toJson() })
    // A position, because ids are new on every load.
    .put("view", state.scenarios.indexOfFirst { it.id == state.viewScenarioId })
    .toString()

private fun JSONObject.number(key: String): Double =
    (opt(key) as? Number)?.toDouble()?.takeIf { it.isFinite() } ?: Double.NaN

private fun JSONObject.objects(key: String): List<JSONObject> {
    val array = optJSONArray(key) ?: return emptyList()
    return (0 until array.length()).mapNotNull { array.optJSONObject(it) }.take(MAX_ROWS)
}

private fun readScheme(json: JSONObject?): SchemeState? {
    if (json == null) return null
    val type = SCHEME_KEYS.keyOf(json.opt("type")) ?: return null
    val tiers = json.objects("tiers").map { TierRow(it.number("months"), it.number("ratePct")) }
    if (tiers.isEmpty()) return null
    return SchemeState(
        type = type,
        tiers = tiers,
        floatingRatePct = json.number("floatingRatePct"),
        autoFillLast = json.opt("autoFillLast") != false,
        floatingMonths = json.number("floatingMonths"),
    )
}

private fun readRefinance(json: JSONObject?): RefinanceRow? {
    if (json == null) return null
    val scheme = readScheme(json.optJSONObject("scheme")) ?: return null
    return RefinanceRow(
        month = json.number("month"),
        newTenorMonths = json.number("newTenorMonths"),
        scheme = scheme,
        oldPenaltyPct = json.number("oldPenaltyPct"),
        provisiPct = json.number("provisiPct"),
        otherCostsRp = json.number("otherCostsRp"),
        financeCosts = json.opt("financeCosts") == true,
        cashDownRp = json.number("cashDownRp"),
    )
}

private fun readPayment(json: JSONObject) = PaymentRow(
    month = json.number("month"),
    amountRp = json.number("amountRp"),
    repeat = json.opt("repeat") == true,
    everyMonths = json.number("everyMonths"),
    untilMonth = json.number("untilMonth"),
)

private fun readScenario(json: JSONObject) = ScenarioRow(
    name = (json.opt("name") as? String)?.take(80) ?: "Skenario",
    mode = MODE_KEYS.keyOf(json.opt("mode")) ?: PrepaymentMode.REDUCE_TENOR,
    feePct = json.number("feePct"),
    payments = json.objects("payments").map(::readPayment),
    refinance = readRefinance(json.optJSONObject("refinance")),
)

/** Null when the text is not a usable simulation. */
fun deserialize(text: String): AppState? {
    val json = try {
        JSONObject(text)
    } catch (_: JSONException) {
        return null
    }
    if (json.number("v") != VERSION.toDouble()) return null
    val dp = json.optJSONObject("dp") ?: return null
    val scheme = readScheme(json.optJSONObject("scheme")) ?: return null
    val scenarios = json.objects("scenarios").take(MAX_SCENARIOS).map(::readScenario)
    val view = json.number("view")
    return AppState(
        priceRp = json.number("priceRp"),
        dp = if (dp.opt("mode") == "rp") DownPayment.Rupiah(dp.number("rp")) else DownPayment.Percent(dp.number("pct")),
        tenorYears = json.number("tenorYears"),
        startYm = (json.opt("startYm") as? String)?.takeIf { parseYm(it) != null } ?: "",
        scheme = scheme,
        scenarios = scenarios,
        viewScenarioId = if (view.isFinite()) scenarios.getOrNull(view.toInt())?.id else null,
    )
}
