package com.jldevstudio.kpr.app.ui

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.jldevstudio.kpr.app.Results
import com.jldevstudio.kpr.engine.PrepaymentMode
import com.jldevstudio.kpr.engine.ScenarioResult
import com.jldevstudio.kpr.engine.Schedule
import com.jldevstudio.kpr.engine.toSen
import com.jldevstudio.kpr.state.AppState
import com.jldevstudio.kpr.state.MAX_SCENARIOS
import com.jldevstudio.kpr.state.Outcome
import com.jldevstudio.kpr.state.PaymentRow
import com.jldevstudio.kpr.state.RefinanceRow
import com.jldevstudio.kpr.state.ScenarioRow
import com.jldevstudio.kpr.state.addPayment
import com.jldevstudio.kpr.state.addScenario
import com.jldevstudio.kpr.state.duplicateScenario
import com.jldevstudio.kpr.state.formatDuration
import com.jldevstudio.kpr.state.formatRupiah
import com.jldevstudio.kpr.state.removeScenario
import com.jldevstudio.kpr.state.setRefinance
import com.jldevstudio.kpr.state.updateScenario

@Composable
fun ScenarioSection(state: AppState, results: Results, onChange: StateChange) {
    val baseline = results.schedule ?: return
    var openId by rememberSaveable { mutableStateOf<Long?>(null) }
    val best = results.outcomes.filterIsInstance<Outcome.Ok>().maxByOrNull { it.result.netSaving }
        ?.takeIf { it.result.netSaving > 0 && results.outcomes.size > 1 }

    Section("Skenario", info = Hints.SCENARIOS) {
        if (state.scenarios.isEmpty()) {
            Muted("Belum ada skenario. Tambahkan satu untuk melihat berapa yang bisa dihemat dengan bayar ekstra atau take over.")
        }
        state.scenarios.forEachIndexed { i, scenario ->
            key(scenario.id) {
                val outcome = results.outcome(scenario.id)
                val open = openId == scenario.id
                if (i > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                // Only size animates, so the eye can follow which scenario opened.
                Column(Modifier.animateContentSize()) {
                    ScenarioHeader(scenario, i, outcome, best?.scenario?.id == scenario.id, open) {
                        openId = if (open) null else scenario.id
                    }
                    if (open) {
                        ScenarioEditor(scenario, outcome, baseline, state.scenarios.size < MAX_SCENARIOS, onChange)
                    }
                }
            }
        }
        if (state.scenarios.size < MAX_SCENARIOS) {
            OutlinedButton(
                onClick = { onChange { it.addScenario() } },
                Modifier.padding(top = 8.dp).defaultMinSize(minHeight = 48.dp),
                shape = MaterialTheme.shapes.small,
            ) { Text("Tambah skenario") }
        }
    }
}

@Composable
private fun ScenarioHeader(
    scenario: ScenarioRow,
    index: Int,
    outcome: Outcome?,
    best: Boolean,
    open: Boolean,
    onToggle: () -> Unit,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 64.dp)
            .clickable(role = Role.Button, onClick = onToggle)
            .semantics { stateDescription = if (open) "Terbuka" else "Tertutup" }
            .padding(vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        LineSample(index)
        val stacked = largeText
        Column(Modifier.weight(1f)) {
            Text(scenario.name.ifBlank { "Tanpa nama" }, style = MaterialTheme.typography.titleSmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Muted(describe(scenario))
            if (stacked) ScenarioSaving(outcome, best)
        }
        if (!stacked) Column(horizontalAlignment = Alignment.End) { ScenarioSaving(outcome, best) }
        Icon(if (open) KprIcons.Up else KprIcons.Down, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun ScenarioSaving(outcome: Outcome?, best: Boolean) {
    val result = (outcome as? Outcome.Ok)?.result
    when {
        outcome == null -> {}
        result == null -> Text("Periksa isian", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
        result.netSaving < 0 -> {
            Text(formatRupiah(-result.netSaving), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.error)
            Muted("rugi setelah biaya")
        }
        else -> {
            Text(
                formatRupiah(result.netSaving),
                style = MaterialTheme.typography.titleSmall,
                color = if (best) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
            )
            Muted(if (best) "paling hemat" else "hemat bersih")
        }
    }
}

private fun describe(scenario: ScenarioRow): String = listOfNotNull(
    scenario.refinance?.let { if (it.month.isFinite()) "Take over bln ${it.month.toInt()}" else "Take over" },
    when {
        scenario.payments.isEmpty() -> null
        scenario.mode == PrepaymentMode.REDUCE_TENOR -> "Percepat tenor"
        else -> "Kurangi angsuran"
    },
).joinToString(" + ").ifEmpty { "Belum diisi" }

@Composable
private fun ScenarioEditor(
    scenario: ScenarioRow,
    outcome: Outcome?,
    baseline: Schedule,
    canDuplicate: Boolean,
    onChange: StateChange,
) {
    fun update(change: (ScenarioRow) -> ScenarioRow) = onChange { it.updateScenario(scenario.id, change) }
    val schedule = (outcome as? Outcome.Ok)?.result?.schedule ?: baseline

    Column(Modifier.padding(bottom = 16.dp)) {
        when (outcome) {
            is Outcome.Ok -> Insight(outcome.result, baseline)
            is Outcome.Invalid -> ErrorList(outcome.errors.map { it.replace(PAYMENT_LABEL, "Pembayaran $1:") })
            null -> {}
        }
        OutlinedTextField(
            value = scenario.name,
            onValueChange = { name -> update { it.copy(name = name.take(80)) } },
            label = { Text("Nama skenario") },
            singleLine = true,
            shape = MaterialTheme.shapes.small,
            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
        )

        SubHeading("Pembayaran ekstra", if (scenario.payments.isEmpty()) null else Hints.MODE)
        if (scenario.payments.isNotEmpty()) {
            Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ChoiceBox("Kurangi angsuran", scenario.mode == PrepaymentMode.REDUCE_INSTALLMENT, {
                    update { it.copy(mode = PrepaymentMode.REDUCE_INSTALLMENT) }
                }, Modifier.weight(1f))
                ChoiceBox("Percepat tenor", scenario.mode == PrepaymentMode.REDUCE_TENOR, {
                    update { it.copy(mode = PrepaymentMode.REDUCE_TENOR) }
                }, Modifier.weight(1f))
            }
            Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                NumberField(
                    label = "Biaya pelunasan",
                    value = scenario.feePct,
                    onChange = { pct -> update { it.copy(feePct = pct) } },
                    modifier = Modifier.width(180.dp),
                    decimals = 2,
                    suffix = "%",
                )
                InfoButton("Biaya pelunasan", Hints.FEE)
            }
        }
        scenario.payments.forEachIndexed { i, payment ->
            key(payment.id) {
                PaymentEditor(
                    payment, i, schedule, scenario.feePct,
                    onChange = { change -> update { sc -> sc.copy(payments = sc.payments.map { if (it.id == payment.id) change(it) else it }) } },
                    onRemove = { update { sc -> sc.copy(payments = sc.payments.filter { it.id != payment.id }) } },
                )
            }
        }
        OutlinedButton(
            onClick = { update { it.addPayment() } },
            Modifier.padding(top = 8.dp).defaultMinSize(minHeight = 48.dp),
            shape = MaterialTheme.shapes.small,
        ) { Text("Tambah pembayaran ekstra") }

        SubHeading("Take over ke bank lain", Hints.TAKE_OVER)
        CheckRow("Pindahkan pinjaman ke bank baru", scenario.refinance != null, { on ->
            onChange { it.setRefinance(scenario.id, on) }
        }, Modifier.fillMaxWidth())
        scenario.refinance?.let { refinance ->
            RefinanceEditor(refinance, baseline, schedule) { change ->
                update { sc -> sc.copy(refinance = sc.refinance?.let(change)) }
            }
        }

        Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (canDuplicate) TextButton({ onChange { it.duplicateScenario(scenario.id) } }) { Text("Salin skenario") }
            TextButton({ onChange { it.removeScenario(scenario.id) } }) {
                Text("Hapus skenario", color = MaterialTheme.colorScheme.error)
            }
        }
    }
}

private val PAYMENT_LABEL = Regex("""^Pelunasan (\d+):""")

@Composable
private fun SubHeading(title: String, info: String?) {
    Row(Modifier.padding(top = 12.dp).defaultMinSize(minHeight = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleSmall)
        if (info != null) InfoButton(title, info)
    }
}

@Composable
private fun PaymentEditor(
    payment: PaymentRow,
    index: Int,
    schedule: Schedule,
    feePct: Double,
    onChange: ((PaymentRow) -> PaymentRow) -> Unit,
    onRemove: () -> Unit,
) {
    val name = "Pembayaran ${index + 1}"
    val stacked = largeText
    val amount = @Composable { modifier: Modifier ->
        NumberField(
            "Jumlah ekstra", payment.amountRp, { v -> onChange { it.copy(amountRp = v) } }, modifier,
            prefix = "Rp", grouping = true, description = "$name, jumlah ekstra",
        )
    }
    Column(Modifier.padding(top = 8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            NumberField("Bulan ke-", payment.month, { v -> onChange { it.copy(month = v) } }, Modifier.weight(2f), description = "$name, bulan ke-")
            if (!stacked) amount(Modifier.weight(4f))
            IconButton(onRemove) { Icon(KprIcons.Close, "Hapus $name") }
        }
        if (stacked) amount(Modifier.fillMaxWidth())
        CheckRow("Berulang", payment.repeat, { on -> onChange { it.copy(repeat = on) } })
        if (payment.repeat) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                NumberField("Setiap", payment.everyMonths, { v -> onChange { it.copy(everyMonths = v) } }, Modifier.weight(1f), suffix = "bln", description = "$name, setiap berapa bulan")
                NumberField("Sampai bulan", payment.untilMonth, { v -> onChange { it.copy(untilMonth = v) } }, Modifier.weight(1f), supporting = "Kosong: sampai lunas", description = "$name, sampai bulan")
            }
        }
        val row = if (payment.month.isFinite()) schedule.rows.getOrNull(payment.month.toInt() - 1) else null
        val fee = payment.amountRp * feePct / 100
        val notes = listOfNotNull(
            row?.let { "Sisa pokok saat itu ${formatRupiah(it.closingBalance + it.prepayment)}." },
            if (fee > 0) "Uang keluar ${rupiah(payment.amountRp + fee)}${if (payment.repeat) " per pembayaran" else ""}, termasuk biaya ${rupiah(fee)}." else null,
        )
        if (notes.isNotEmpty()) Muted(notes.joinToString(" "), Modifier.padding(top = 4.dp))
    }
}

private fun rupiah(value: Double) = formatRupiah(toSen(value).toLong())

@Composable
private fun RefinanceEditor(
    refinance: RefinanceRow,
    baseline: Schedule,
    schedule: Schedule,
    onChange: ((RefinanceRow) -> RefinanceRow) -> Unit,
) {
    val event = schedule.rows.firstNotNullOfOrNull { it.refinance }
    val remaining = baseline.payoffMonth - refinance.month
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            NumberField(
                "Setelah bulan ke-", refinance.month, { v -> onChange { it.copy(month = v) } }, Modifier.weight(1f),
                supporting = event?.let { "Sisa ${formatRupiah(it.oldBalance)}" },
                description = "Take over setelah bulan ke-",
            )
            NumberField(
                "Tenor baru", refinance.newTenorMonths, { v -> onChange { it.copy(newTenorMonths = v) } }, Modifier.weight(1f),
                suffix = "bln",
                supporting = if (remaining >= 1) "Sisa tenor lama ${remaining.toInt()} bln" else null,
            )
        }
        Text("Skema bunga bank baru", style = MaterialTheme.typography.labelLarge)
        SchemeEditor(refinance.scheme, refinance.newTenorMonths) { change -> onChange { it.copy(scheme = change(it.scheme)) } }

        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Biaya take over", style = MaterialTheme.typography.labelLarge)
            InfoButton("Biaya take over", Hints.TAKE_OVER_COSTS)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            NumberField("Penalti", refinance.oldPenaltyPct, { v -> onChange { it.copy(oldPenaltyPct = v) } }, Modifier.weight(1f), decimals = 2, suffix = "%", description = "Penalti bank lama dalam persen")
            NumberField("Provisi", refinance.provisiPct, { v -> onChange { it.copy(provisiPct = v) } }, Modifier.weight(1f), decimals = 2, suffix = "%", description = "Provisi bank baru dalam persen")
        }
        NumberField("Biaya lain", refinance.otherCostsRp, { v -> onChange { it.copy(otherCostsRp = v) } }, Modifier.fillMaxWidth(), prefix = "Rp", grouping = true)
        NumberField("Uang tunai saat take over", refinance.cashDownRp, { v -> onChange { it.copy(cashDownRp = v) } }, Modifier.fillMaxWidth(), prefix = "Rp", grouping = true, last = true)
        CheckRow("Masukkan biaya ke pinjaman baru", refinance.financeCosts, { on -> onChange { it.copy(financeCosts = on) } }, Modifier.fillMaxWidth())
    }
}

/** What the scenario does, in one sentence. */
@Composable
private fun Insight(result: ScenarioResult, baseline: Schedule) {
    val saves = result.netSaving >= 0
    Surface(
        Modifier.fillMaxWidth(),
        color = if (saves) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.errorContainer,
        contentColor = if (saves) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onErrorContainer,
        shape = MaterialTheme.shapes.small,
    ) {
        Text(insightText(result, baseline), Modifier.padding(14.dp), style = MaterialTheme.typography.bodyMedium)
    }
}

private fun insightText(result: ScenarioResult, baseline: Schedule): String {
    val rows = result.schedule.rows
    val takeOver = rows.find { it.refinance != null }
    val payments = rows.filter { it.prepayment > 0 }
    val prepaid = formatRupiah(result.schedule.totals.prepaid)
    val payoff = if (result.monthsSaved == 0) {
        "Lunas tetap di bulan ke-${baseline.payoffMonth}."
    } else {
        "Lunas dalam ${formatDuration(result.schedule.payoffMonth)}, " +
            if (result.monthsSaved > 0) "lebih cepat ${formatDuration(result.monthsSaved)}." else "lebih lama ${formatDuration(-result.monthsSaved)}."
    }
    val action = when {
        takeOver != null -> {
            val event = takeOver.refinance!!
            val costs = "biaya ${formatRupiah(event.totalCosts)} ${if (event.financed) "masuk pinjaman" else "dibayar tunai"}"
            "Pinjaman di bank baru ${formatRupiah(event.newPrincipal)}, $costs." +
                result.installmentAfterRefinance?.let { " Angsuran bulan ke-${takeOver.month + 1} menjadi ${formatRupiah(it)}." }.orEmpty() +
                if (payments.isEmpty()) "" else " Ditambah bayar ekstra $prepaid."
        }
        payments.size == 1 -> "Bayar ekstra $prepaid di bulan ke-${payments[0].month}."
        else -> "Bayar ekstra total $prepaid dalam ${payments.size} kali."
    }
    val installment = result.installmentAfterFirstPrepay
        ?.takeIf { takeOver == null && result.monthsSaved == 0 }
        ?.let { " Angsuran berikutnya turun ke ${formatRupiah(it)}." }.orEmpty()
    val saving = "Bunga dihemat ${formatRupiah(result.interestSaved)}, " +
        if (result.netSaving >= 0) "hemat bersih ${formatRupiah(result.netSaving)}." else "tetapi rugi ${formatRupiah(-result.netSaving)} setelah biaya."
    return "$action$installment $payoff $saving"
}

private class ComparedLoan(val index: Int?, val name: String, val schedule: Schedule, val result: ScenarioResult?)

@Composable
fun ComparisonSection(results: Results) {
    val baseline = results.schedule ?: return
    val columns = listOf(ComparedLoan(null, "Tanpa pelunasan", baseline, null)) + results.outcomes.mapIndexedNotNull { i, o ->
        (o as? Outcome.Ok)?.let { ComparedLoan(i, o.scenario.name.ifBlank { "Tanpa nama" }, o.result.schedule, o.result) }
    }
    if (columns.size < 2) return

    Section("Kapan pinjaman lunas?") {
        BalanceChart(columns.map { ChartLine(it.index, it.name, it.schedule) })
    }
    Section("Perbandingan angka", Modifier.padding(top = 8.dp), Hints.COMPARISON) {
        val scroll = rememberScrollState()
        CompareRow("", columns.map { it.name }, scroll, strong = true)
        fun cells(value: (ScenarioResult) -> String) = columns.map { it.result?.let(value) ?: "-" }
        CompareRow("Hemat bersih", cells { formatRupiah(it.netSaving) }, scroll, strong = true)
        CompareRow("Bunga dihemat", cells { formatRupiah(it.interestSaved) }, scroll)
        CompareRow("Biaya", cells { formatRupiah(it.totalFee) }, scroll)
        CompareRow("Uang keluar tambahan", cells { formatRupiah(it.cashOut) }, scroll)
        CompareRow("Angsuran setelahnya", cells { r -> firstChange(r)?.let(::formatRupiah) ?: "lunas" }, scroll)
        CompareRow("Lunas di bulan ke-", columns.map { "${it.schedule.payoffMonth} (${formatDuration(it.schedule.payoffMonth)})" }, scroll)
        CompareRow("Total bunga", columns.map { formatRupiah(it.schedule.totals.interest) }, scroll)
        CompareRow("Total pembayaran", columns.map { formatRupiah(it.schedule.totals.paid) }, scroll, last = true)
        if (scroll.maxValue in 1 until Int.MAX_VALUE) Muted("Geser angka ke samping untuk melihat semua skenario.", Modifier.padding(top = 8.dp))
    }
}

/** Installment in the month after the first extra payment or take over; null when that paid off the loan. */
private fun firstChange(result: ScenarioResult): Long? {
    val rows = result.schedule.rows
    val first = rows.find { it.prepayment > 0 || it.refinance != null } ?: return null
    return rows.getOrNull(first.month)?.installment
}

/** Labels stay in place while the amounts of all scenarios scroll together. */
@Composable
private fun CompareRow(label: String, values: List<String>, scroll: ScrollState, strong: Boolean = false, last: Boolean = false) {
    Row(Modifier.defaultMinSize(minHeight = 44.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(
            label,
            Modifier.width(112.dp).padding(end = 8.dp),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Row(Modifier.weight(1f).horizontalScroll(scroll), verticalAlignment = Alignment.CenterVertically) {
            values.forEach {
                Text(
                    it,
                    Modifier.width(148.dp).padding(start = 8.dp, top = 6.dp, bottom = 6.dp),
                    style = if (strong) MaterialTheme.typography.labelLarge else MaterialTheme.typography.bodySmall,
                    textAlign = TextAlign.End,
                )
            }
        }
    }
    if (!last) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
}

/** Names the chart's lines with the same color and dash as the line itself. */
@Composable
fun ChartLegend(lines: List<ChartLine>) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        lines.forEach { line ->
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                LineSample(line.index)
                Text("${line.name}: ${formatDuration(line.schedule.payoffMonth)}", style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}
