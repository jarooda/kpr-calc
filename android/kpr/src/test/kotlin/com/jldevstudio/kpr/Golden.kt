package com.jldevstudio.kpr

import com.jldevstudio.kpr.engine.*
import com.jldevstudio.kpr.state.*
import org.json.JSONArray
import org.json.JSONObject

/** Compares this calculator with the website's results. Also runs on a device, where the math library can differ. */
object Golden {
    private const val P = 1_000_003L

    private fun checksum(s: Schedule): Long = s.rows.fold(0L) { start, r ->
        longArrayOf(
            r.month.toLong(), r.segmentIndex.toLong(), r.openingBalance, r.installment, r.principal, r.interest,
            r.prepayment, r.fee, r.totalOut, r.closingBalance, r.cumPaid, r.cumPrincipal, r.cumInterest, r.cumFee,
        ).fold(start) { h, v -> (h * 31 + v % P) % P }
    }

    private fun JSONArray.objects() = (0 until length()).map { getJSONObject(it) }
    private fun JSONArray.strings() = (0 until length()).map { getString(it) }
    private fun JSONArray.pairs() = (0 until length()).map { getJSONArray(it) }
    private fun JSONObject.longOrNull(key: String) = if (isNull(key)) null else getLong(key)

    private fun segments(a: JSONArray) = a.objects().map {
        RateSegment(it.getDouble("months"), it.getDouble("annualRate"), RateKind.valueOf(it.getString("kind").uppercase()))
    }

    private fun prepayment(p: JSONObject) = Prepayment(
        p.getDouble("month"), p.getDouble("amount"),
        if (p.getString("mode") == "reduce-tenor") PrepaymentMode.REDUCE_TENOR else PrepaymentMode.REDUCE_INSTALLMENT,
        p.optDouble("feePct", 0.0),
        p.optJSONObject("recurring")?.let { r ->
            Recurring(r.getDouble("everyMonths"), if (r.has("until")) r.getDouble("until") else null)
        },
    )

    private fun refinance(r: JSONObject) = Refinance(
        r.getDouble("month"), r.getDouble("newTenorMonths"), segments(r.getJSONArray("segments")),
        r.optDouble("oldPenaltyPct", 0.0), r.optDouble("provisiPct", 0.0), r.optDouble("otherCosts", 0.0),
        r.optBoolean("financeCosts", false), r.optDouble("cashDown", 0.0),
    )

    private class Check {
        val failures = mutableListOf<String>()
        var count = 0

        fun same(what: String, expected: Any?, actual: Any?) {
            count++
            if (expected != actual) failures += "$what: expected $expected, got $actual"
        }
    }

    private fun checkSchedule(c: JSONObject, check: Check) {
        val name = c.getString("name")
        val loan = c.getJSONObject("loan")
        val expected = c.getJSONObject("result")
        val errors = expected.optJSONArray("errors")?.strings()
        val s = try {
            buildSchedule(
                LoanInput(loan.getDouble("principal"), loan.getDouble("tenorMonths"), segments(loan.getJSONArray("segments"))),
                c.optJSONArray("prepayments")?.objects().orEmpty().map(::prepayment),
                c.optJSONObject("refinance")?.let(::refinance),
            )
        } catch (e: LoanValidationException) {
            return check.same("$name errors", errors, e.errors)
        }
        if (errors != null) return check.same("$name errors", errors, null)

        val totals = expected.getJSONObject("totals")
        check.same(
            "$name totals",
            listOf("paid", "principal", "interest", "prepaid", "fee", "prepayFee", "refinanceCosts", "cashDown")
                .map { totals.getLong(it) },
            s.totals.run { listOf(paid, principal, interest, prepaid, fee, prepayFee, refinanceCosts, cashDown) },
        )
        check.same("$name payoff", expected.getInt("payoffMonth"), s.payoffMonth)
        check.same(
            "$name segments",
            expected.getJSONArray("segments").objects().map { g ->
                listOf("startMonth", "endMonth", "installment", "closingBalance", "totalPaid", "totalInterest")
                    .map { g.getLong(it) }
            },
            s.segments.map {
                listOf(it.startMonth.toLong(), it.endMonth.toLong(), it.installment, it.closingBalance, it.totalPaid, it.totalInterest)
            },
        )
        check.same(
            "$name take over",
            expected.optJSONObject("takeOver")?.let { r ->
                listOf("oldBalance", "cashDown", "penalty", "provisi", "otherCosts", "totalCosts", "newPrincipal")
                    .map { r.getLong(it) }
            },
            s.rows.firstNotNullOfOrNull { it.refinance }?.run {
                listOf(oldBalance, cashDown, penalty, provisi, otherCosts, totalCosts, newPrincipal)
            },
        )
        check.same("$name every row", expected.getLong("checksum"), checksum(s))
    }

    private fun checkState(c: JSONObject, check: Check) {
        val name = c.getString("name")
        val expected = c.getJSONObject("result")
        val errors = expected.optJSONArray("errors")?.strings()
        val loaded = deserialize(c.getJSONObject("state").toString()) ?: return check.same("$name loads", true, false)
        val state = deserialize(serialize(loaded)) ?: return check.same("$name saves", true, false)
        val schedule = when (val d = derive(state)) {
            is Derived.Invalid -> return check.same("$name errors", errors, d.errors)
            is Derived.Ok -> d.schedule
        }
        if (errors != null) return check.same("$name errors", errors, null)

        check.same("$name plafon", expected.getDouble("plafonRp"), state.plafonRp)
        check.same("$name every row", expected.getLong("checksum"), checksum(schedule))
        val outcomes = deriveScenarios(state, schedule)
        expected.getJSONArray("scenarios").objects().forEachIndexed { i, e ->
            when (val o = outcomes[i]) {
                is Outcome.Invalid -> check.same("$name scenario $i", e.optJSONArray("errors")?.strings(), o.errors)
                is Outcome.Ok -> check.same(
                    "$name scenario $i",
                    listOf(
                        "checksum", "interestSaved", "netSaving", "totalFee", "cashOut", "monthsSaved",
                        "installmentAfterFirstPrepay", "installmentAfterRefinance",
                    ).map { e.longOrNull(it) },
                    o.result.run {
                        listOf(
                            checksum(this.schedule), interestSaved, netSaving, totalFee, cashOut, monthsSaved.toLong(),
                            installmentAfterFirstPrepay, installmentAfterRefinance,
                        )
                    },
                )
            }
        }
    }

    /** Returns the number of comparisons and the ones that failed. */
    fun run(text: String): Pair<Int, List<String>> {
        val golden = JSONObject(text)
        val check = Check()
        golden.getJSONArray("schedules").objects().forEach { checkSchedule(it, check) }
        golden.getJSONArray("states").objects().forEach { checkState(it, check) }
        val format = golden.getJSONObject("format")
        format.getJSONArray("rupiah").pairs().forEach { check.same("rupiah", it.getString(1), formatRupiah(it.getLong(0))) }
        format.getJSONArray("percent").pairs().forEach { check.same("percent", it.getString(1), formatPercent(it.getDouble(0))) }
        format.getJSONArray("duration").pairs().forEach { check.same("duration", it.getString(1), formatDuration(it.getInt(0))) }
        format.getJSONArray("calendar").pairs().forEach {
            check.same("calendar", it.getString(1), formatCalendarMonth("2026-01", it.getInt(0)))
        }
        golden.getJSONArray("numberText").objects().forEach {
            val clean = cleanNumberText(it.getString("text"), it.getInt("decimals"))
            check.same("number text '${it.getString("text")}'", it.getString("clean"), clean)
            val value = parseCleanNumber(clean).takeIf { v -> v.isFinite() }
            check.same("number '$clean'", if (it.isNull("value")) null else it.getDouble("value"), value)
        }
        return check.count to check.failures
    }
}
