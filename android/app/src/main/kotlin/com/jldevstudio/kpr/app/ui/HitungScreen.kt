package com.jldevstudio.kpr.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.jldevstudio.kpr.app.Results
import com.jldevstudio.kpr.engine.RateKind
import com.jldevstudio.kpr.engine.Schedule
import com.jldevstudio.kpr.engine.SchemeType
import com.jldevstudio.kpr.engine.toSen
import com.jldevstudio.kpr.state.AppState
import com.jldevstudio.kpr.state.DownPayment
import com.jldevstudio.kpr.state.MONTH_NAMES
import com.jldevstudio.kpr.state.downPaymentPct
import com.jldevstudio.kpr.state.downPaymentRp
import com.jldevstudio.kpr.state.formatCalendarMonth
import com.jldevstudio.kpr.state.formatDuration
import com.jldevstudio.kpr.state.formatMonthRange
import com.jldevstudio.kpr.state.formatPercent
import com.jldevstudio.kpr.state.formatRupiah
import com.jldevstudio.kpr.state.parseYm
import com.jldevstudio.kpr.state.plafonRp
import com.jldevstudio.kpr.state.tenorMonths
import java.util.Calendar

typealias StateChange = ((AppState) -> AppState) -> Unit

/** Screens two columns wide from here: below it, a tier's two number fields get too narrow. */
val TWO_COLUMNS = 720.dp

@Composable
fun LoanSection(state: AppState, onChange: StateChange) {
    Section("Data pinjaman") {
        NumberField(
            label = "Harga properti",
            value = state.priceRp,
            onChange = { rp -> onChange { it.copy(priceRp = rp) } },
            modifier = Modifier.fillMaxWidth(),
            prefix = "Rp",
            grouping = true,
            isError = !(state.priceRp > 0),
        )
        val stacked = largeText
        val amount = @Composable { modifier: Modifier ->
            NumberField(
                label = "Uang muka",
                value = state.downPaymentRp,
                onChange = { rp -> onChange { it.copy(dp = DownPayment.Rupiah(rp)) } },
                modifier = modifier,
                prefix = "Rp",
                grouping = true,
                description = "Uang muka dalam rupiah",
            )
        }
        Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            NumberField(
                label = "Uang muka",
                value = state.downPaymentPct,
                onChange = { pct -> onChange { it.copy(dp = DownPayment.Percent(pct)) } },
                modifier = Modifier.weight(2f),
                decimals = 2,
                suffix = "%",
                description = "Uang muka dalam persen",
            )
            if (!stacked) amount(Modifier.weight(3f))
        }
        if (stacked) amount(Modifier.fillMaxWidth().padding(top = 8.dp))
        Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            NumberField(
                label = "Tenor",
                value = state.tenorYears,
                onChange = { years -> onChange { it.copy(tenorYears = years) } },
                modifier = Modifier.weight(2f),
                suffix = "tahun",
                isError = !(state.tenorYears >= 1 && state.tenorYears <= 35),
                last = true,
            )
            StartMonthField(state.startYm, { ym -> onChange { it.copy(startYm = ym) } }, Modifier.weight(3f))
        }
        val plafon = state.plafonRp
        ValueRow(
            "Plafon kredit",
            if (plafon > 0) formatRupiah(toSen(plafon).toLong()) else "Belum bisa dihitung",
            Modifier.padding(top = 12.dp),
            strong = true,
        )
    }
}

@Composable
private fun StartMonthField(startYm: String, onPick: (String) -> Unit, modifier: Modifier) {
    var open by rememberSaveable { mutableStateOf(false) }
    val current = formatCalendarMonth(startYm, 1)
    Row(modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        OutlinedButton(
            onClick = { open = true },
            Modifier.weight(1f).defaultMinSize(minHeight = 56.dp),
            shape = MaterialTheme.shapes.small,
            contentPadding = ButtonDefaults.TextButtonContentPadding,
        ) {
            Column(Modifier.fillMaxWidth()) {
                Muted("Angsuran pertama")
                Text(current ?: "Pilih bulan", style = MaterialTheme.typography.bodyLarge)
            }
        }
        InfoButton("Angsuran pertama", Hints.START_MONTH)
    }
    if (open) MonthDialog(startYm, onPick, onClose = { open = false })
}

@Composable
private fun MonthDialog(startYm: String, onPick: (String) -> Unit, onClose: () -> Unit) {
    val chosen = parseYm(startYm)
    var year by rememberSaveable { mutableIntStateOf(chosen?.div(12) ?: Calendar.getInstance().get(Calendar.YEAR)) }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Bulan angsuran pertama", style = MaterialTheme.typography.titleMedium) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                    IconButton({ year-- }, enabled = year > 1990) { Icon(KprIcons.Left, "Tahun sebelumnya") }
                    Text(year.toString(), style = MaterialTheme.typography.titleMedium)
                    IconButton({ year++ }, enabled = year < 2100) { Icon(KprIcons.Right, "Tahun berikutnya") }
                }
                MONTH_NAMES.chunked(3).forEachIndexed { rowIndex, names ->
                    Row(Modifier.height(48.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        names.forEachIndexed { i, name ->
                            val month = rowIndex * 3 + i
                            ChoiceBox(name, chosen == year * 12 + month, {
                                onPick("%04d-%02d".format(java.util.Locale.ROOT, year, month + 1))
                                onClose()
                            }, Modifier.weight(1f))
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClose) { Text("Batal") } },
        dismissButton = if (chosen == null) null else {
            { TextButton({ onPick(""); onClose() }) { Text("Kosongkan") } }
        },
    )
}

@Composable
fun SchemeSection(state: AppState, onChange: StateChange) {
    Section("Skema bunga", info = Hints.SCHEMES) {
        SchemeEditor(state.scheme, state.tenorMonths) { change -> onChange { it.copy(scheme = change(it.scheme)) } }
    }
}

@Composable
fun ResultSection(results: Results) {
    Section("Angsuran per periode") {
        val schedule = results.schedule
        if (schedule == null) {
            ErrorList(results.errors)
            return@Section
        }
        schedule.segments.forEachIndexed { i, _ ->
            if (i > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            PeriodResult(schedule, results.scheme, i)
        }
        HorizontalDivider(Modifier.padding(vertical = 8.dp), thickness = 2.dp, color = MaterialTheme.colorScheme.outlineVariant)
        val totals = schedule.totals
        val share = totals.interest.toDouble() / schedule.input.principal
        ValueRow("Total bunga", formatRupiah(totals.interest), strong = true, note = "${percent(share)} dari plafon")
        ValueRow("Total pembayaran", formatRupiah(totals.paid), strong = true, note = "selama ${formatDuration(schedule.payoffMonth)}")
    }
}

/** A share with two decimals, such as "65,8%". */
fun percent(share: Double): String = formatPercent(Math.round(share * 10_000) / 10_000.0)

@Composable
private fun PeriodResult(schedule: Schedule, scheme: SchemeType, i: Int) {
    val period = schedule.segments[i]
    val previous = schedule.segments.getOrNull(i - 1)
    Row(
        Modifier.fillMaxWidth().padding(vertical = 10.dp).semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(Modifier.padding(top = 3.dp).size(14.dp).background(periodFill(period.index, period.kind).color, RoundedCornerShape(3.dp)))
        Column(Modifier.weight(1f)) {
            Text(periodName(scheme, period.index, period.kind), style = MaterialTheme.typography.titleSmall)
            Muted("${formatMonthRange(period.startMonth, period.endMonth)} · ${formatPercent(period.annualRate)}")
        }
        Column(horizontalAlignment = Alignment.End) {
            Text(formatRupiah(period.installment), style = MaterialTheme.typography.titleSmall)
            val change = if (previous == null) 0 else period.installment - previous.installment
            if (previous != null && change != 0L) {
                val share = percent(change.toDouble() / previous.installment)
                Text(
                    if (change > 0) "naik ${formatRupiah(change)} ($share)" else "turun ${formatRupiah(-change)} ($share)",
                    style = MaterialTheme.typography.bodySmall,
                    color = if (change > 0) kprColors.warning else MaterialTheme.colorScheme.primary,
                    textAlign = TextAlign.End,
                )
            }
        }
    }
}

/** The answer people came for, kept in view while they edit the form below it. */
@Composable
fun ResultHeader(results: Results, onReset: () -> Unit, modifier: Modifier = Modifier) {
    val colors = kprColors
    val schedule = results.schedule
    Column(modifier.fillMaxWidth().background(colors.header).padding(start = 16.dp, end = 8.dp, top = 4.dp, bottom = 14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                "Angsuran pertama per bulan",
                Modifier.weight(1f),
                style = MaterialTheme.typography.bodyMedium,
                color = colors.headerMuted,
            )
            TextButton(onReset, colors = ButtonDefaults.textButtonColors(contentColor = colors.headerText)) { Text("Reset") }
        }
        if (schedule == null) {
            Text("Isian belum lengkap", style = MaterialTheme.typography.titleLarge, color = colors.headerText)
            Text(
                results.errors.first(),
                Modifier.padding(top = 4.dp, end = 8.dp),
                style = MaterialTheme.typography.bodyMedium,
                color = colors.headerMuted,
            )
            return@Column
        }
        Text(formatRupiah(schedule.segments[0].installment), style = MaterialTheme.typography.displaySmall, color = colors.headerText)
        Spacer(Modifier.height(10.dp))
        val highest = schedule.segments.maxBy { it.installment }
        JenjangBar(
            schedule.segments.map { BarPart(it.endMonth - it.startMonth + 1, periodFill(it.index, it.kind), formatPercent(it.annualRate)) },
            "Bunga per periode: " + schedule.segments.joinToString {
                "${periodName(results.scheme, it.index, it.kind)} ${formatPercent(it.annualRate)}"
            },
            Modifier.padding(end = 8.dp),
        )
        val facts = listOfNotNull(
            if (schedule.segments.size > 1) {
                "Tertinggi ${formatRupiah(highest.installment)} mulai bln ${highest.startMonth}" +
                    if (highest.kind == RateKind.FLOATING) " (floating)" else ""
            } else {
                null
            },
            "Total bunga ${formatRupiah(schedule.totals.interest)}",
        )
        Text(
            facts.joinToString("\n"),
            Modifier.padding(top = 6.dp, end = 8.dp),
            style = MaterialTheme.typography.bodyMedium,
            color = colors.headerMuted,
        )
    }
}

@Composable
fun Disclaimer() {
    Muted(
        "Hasil hitungan adalah estimasi. Angka akhir mengikuti perhitungan bank Anda. Isian tersimpan di HP ini saja.",
        Modifier.padding(horizontal = 16.dp, vertical = 16.dp),
    )
}
