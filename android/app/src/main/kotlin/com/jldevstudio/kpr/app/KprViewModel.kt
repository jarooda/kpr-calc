package com.jldevstudio.kpr.app

import android.app.Application
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.jldevstudio.kpr.engine.Schedule
import com.jldevstudio.kpr.engine.SchemeType
import com.jldevstudio.kpr.state.AppState
import com.jldevstudio.kpr.state.Derived
import com.jldevstudio.kpr.state.Outcome
import com.jldevstudio.kpr.state.derive
import com.jldevstudio.kpr.state.deriveScenarios
import com.jldevstudio.kpr.state.deserialize
import com.jldevstudio.kpr.state.exampleState
import com.jldevstudio.kpr.state.serialize
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Everything calculated from one form state. [schedule] is null when the form has [errors]. */
class Results(state: AppState) {
    val schedule: Schedule?
    val errors: List<String>
    val scheme: SchemeType = state.scheme.type
    val outcomes: List<Outcome>

    init {
        when (val derived = derive(state)) {
            is Derived.Ok -> {
                schedule = derived.schedule
                errors = emptyList()
                outcomes = deriveScenarios(state, derived.schedule)
            }
            is Derived.Invalid -> {
                schedule = null
                errors = derived.errors
                outcomes = emptyList()
            }
        }
    }

    fun outcome(scenarioId: Long): Outcome? = outcomes.find { it.scenario.id == scenarioId }
}

class KprViewModel(app: Application) : AndroidViewModel(app) {
    private val prefs = app.getSharedPreferences("simulation", Context.MODE_PRIVATE)
    private var calculation: Job? = null

    var state by mutableStateOf(prefs.getString(KEY, null)?.let(::deserialize) ?: exampleState())
        private set
    var results by mutableStateOf(Results(state))
        private set

    fun update(change: (AppState) -> AppState) {
        val next = change(state)
        if (next == state) return
        state = next
        prefs.edit().putString(KEY, serialize(next)).apply()
        // Recurring payments over 35 years take long enough to drop frames on slow phones.
        calculation?.cancel()
        calculation = viewModelScope.launch {
            results = withContext(Dispatchers.Default) { Results(next) }
        }
    }

    private companion object {
        const val KEY = "state"
    }
}
