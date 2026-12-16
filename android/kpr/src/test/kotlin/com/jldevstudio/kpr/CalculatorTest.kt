package com.jldevstudio.kpr

import com.jldevstudio.kpr.engine.SchemeType
import com.jldevstudio.kpr.state.*
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CalculatorTest {
    private val state = exampleState()

    @Test
    fun matchesTheWebsite() {
        val (count, failures) = Golden.run(File(System.getProperty("golden")).readText())
        assertEquals("", failures.take(20).joinToString("\n"))
        assertTrue("only $count comparisons ran", count > 1500)
    }

    @Test
    fun savedTextThatIsNotASimulationIsRejected() {
        val good = serialize(state)
        assertNotNull(deserialize(good))
        val bad = listOf(
            "", "[]", "{}", "{\"v\":1}", good.dropLast(5),
            good.replace("\"v\":1", "\"v\":2"), good.replace("tiered-floating", "x"),
        )
        for (text in bad) assertNull(text, deserialize(text))
    }

    @Test
    fun viewedScenarioSurvivesSaving() {
        val loaded = deserialize(serialize(state.copy(viewScenarioId = state.scenarios[1].id)))!!
        assertEquals(loaded.scenarios[1].id, loaded.viewScenarioId)
        assertNull(deserialize(serialize(state))!!.viewScenarioId)
    }

    @Test
    fun tiersMoveWithinTheList() {
        val ids = state.scheme.tiers.map { it.id }
        assertEquals(listOf(ids[1], ids[0], ids[2]), state.scheme.moveTier(ids[0], 1).tiers.map { it.id })
        assertEquals(state.scheme, state.scheme.moveTier(ids[0], -1))
        assertEquals(state.scheme, state.scheme.moveTier(ids[2], 1))
    }

    @Test
    fun theLastTierStays() {
        val empty = state.scheme.tiers.fold(state.scheme) { scheme, tier -> scheme.removeTier(tier.id) }
        assertEquals(1, empty.tiers.size)
    }

    @Test
    fun scenariosStopAtFourAndReuseFreeNames() {
        val full = state.addScenario()
        assertEquals(listOf("Skenario A", "Skenario B", "Skenario C", "Skenario D"), full.scenarios.map { it.name })
        assertEquals(full, full.addScenario())
        val again = full.removeScenario(full.scenarios[1].id).duplicateScenario(full.scenarios[2].id)
        assertEquals("Skenario B", again.scenarios.last().name)
        assertEquals(4, again.scenarios.map { it.id }.toSet().size)
    }

    @Test
    fun removingTheViewedScenarioShowsTheLoanAgain() {
        val id = state.scenarios[0].id
        assertNull(state.copy(viewScenarioId = id).removeScenario(id).viewScenarioId)
    }

    @Test
    fun takeOverDefaultsFitTheLoan() {
        val id = state.scenarios[0].id
        fun defaults(s: AppState) = s.setRefinance(id, true).scenarios[0].refinance!!.let { it.month to it.newTenorMonths }
        assertEquals(36.0 to 144.0, defaults(state))
        assertEquals(11.0 to 1.0, defaults(state.copy(tenorYears = 1.0)))
        assertEquals(36.0 to 144.0, defaults(state.copy(scheme = state.scheme.withType(SchemeType.FIXED))))
        assertEquals(36.0 to 144.0, defaults(state.copy(tenorYears = Double.NaN)))
    }

    @Test
    fun paymentMonthFollowsTheCalendar() {
        assertEquals(12, paymentMonthAt("2026-01", 2026, 12))
        assertEquals(0, paymentMonthAt("2027-01", 2026, 12))
        assertNull(paymentMonthAt("", 2026, 12))
    }

    @Test
    fun fieldTextKeepsTheStoredValue() {
        assertEquals(listOf("", "0", "36", "6,99", "625000000"), listOf(Double.NaN, 0.0, 36.0, 6.99, 625e6).map { numberToText(it, 3) })
    }
}
