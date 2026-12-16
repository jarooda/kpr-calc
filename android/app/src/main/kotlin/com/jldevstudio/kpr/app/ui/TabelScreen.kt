package com.jldevstudio.kpr.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jldevstudio.kpr.app.Results
import com.jldevstudio.kpr.engine.LoanSide
import com.jldevstudio.kpr.engine.Schedule
import com.jldevstudio.kpr.engine.ScheduleRow
import com.jldevstudio.kpr.engine.SchemeType
import com.jldevstudio.kpr.engine.SegmentSummary
import com.jldevstudio.kpr.state.AppState
import com.jldevstudio.kpr.state.Outcome
import com.jldevstudio.kpr.state.formatCalendarMonth
import com.jldevstudio.kpr.state.formatMonthRange
import com.jldevstudio.kpr.state.formatPercent
import com.jldevstudio.kpr.state.formatRupiah
import com.jldevstudio.kpr.state.paymentMonthAt
import java.util.Calendar
import kotlinx.coroutines.launch

private const val NO_SCENARIO = "Tanpa pelunasan"

/** Period names, with the new bank's periods marked as such after a take over. */
private class Names(private val old: SchemeType, private val new: SchemeType?) {
    fun of(period: SegmentSummary): String {
        val name = periodName(if (period.loan == LoanSide.NEW && new != null) new else old, period.loanSegmentIndex, period.kind)
        return if (period.loan == LoanSide.NEW) "Bank baru: $name" else name
    }
}

/** Amount without "Rp", for table rows where every number is rupiah. */
private fun amount(sen: Long) = formatRupiah(sen).replace("Rp", "")

private fun currentMonth(startYm: String, last: Int): Int {
    val today = Calendar.getInstance()
    val month = paymentMonthAt(startYm, today.get(Calendar.YEAR), today.get(Calendar.MONTH) + 1) ?: 1
    return month.coerceIn(1, last)
}

@Composable
fun TabelScreen(state: AppState, results: Results, listState: LazyListState, onChange: StateChange, modifier: Modifier = Modifier) {
    val baseline = results.schedule ?: return
    val viewed = state.viewScenarioId?.let(results::outcome) as? Outcome.Ok
    val schedule = viewed?.result?.schedule ?: baseline
    val names = Names(results.scheme, viewed?.scenario?.refinance?.scheme?.type)
    val last = schedule.payoffMonth

    var month by rememberSaveable(state.startYm) { mutableDoubleStateOf(currentMonth(state.startYm, last).toDouble()) }
    var openMonth by rememberSaveable { mutableStateOf<Int?>(null) }
    val chosen = month.takeIf { it.isFinite() && it % 1.0 == 0.0 && it in 1.0..last.toDouble() }?.toInt()
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    val byPeriod = remember(schedule) { schedule.rows.groupBy { it.segmentIndex } }

    LazyColumn(modifier.fillMaxSize(), listState) {
        item(key = "check") {
            Section("Cek bulan", info = Hints.TABLE) {
                ScenarioPicker(state, results, viewed, onChange)
                MonthCheck(schedule, names, state.startYm, month, { month = it }, chosen) {
                    focus.clearFocus()
                    openMonth = chosen
                    scope.launch { listState.showMonth(chosen!!, schedule.rows[chosen - 1].segmentIndex) }
                }
            }
        }
        schedule.segments.forEach { period ->
            stickyHeader(key = "period ${period.index}") { PeriodHeader(period, names) }
            items(byPeriod.getValue(period.index), key = { it.month }) { row ->
                MonthRow(
                    row, state.startYm, marked = row.month == chosen, open = row.month == openMonth,
                    onToggle = { openMonth = if (openMonth == row.month) null else row.month },
                )
            }
            item(key = "total ${period.index}") { PeriodTotal(period, names) }
        }
    }
}

private suspend fun LazyListState.showMonth(month: Int, period: Int) {
    // Items before the row: the check block, a header and a subtotal per earlier period, and this period's header.
    val index = 1 + period * 2 + month
    scrollToItem(index)
    // The sticky header covers the top of the list, and its height depends on the text size.
    val visible = layoutInfo.visibleItemsInfo
    val header = visible.find { it.key == "period $period" } ?: return
    val row = visible.find { it.index == index } ?: return
    if (row.offset < header.size) scrollBy((row.offset - header.size).toFloat())
}

@Composable
private fun ScenarioPicker(state: AppState, results: Results, viewed: Outcome.Ok?, onChange: StateChange) {
    if (state.scenarios.isEmpty()) return
    var open by remember { mutableStateOf(false) }
    Box(Modifier.padding(bottom = 12.dp)) {
        OutlinedButton({ open = true }, Modifier.fillMaxWidth().defaultMinSize(minHeight = 48.dp), shape = MaterialTheme.shapes.small) {
            LineSample(viewed?.let { v -> results.outcomes.indexOfFirst { it.scenario.id == v.scenario.id } })
            Text(viewed?.scenario?.name ?: NO_SCENARIO, Modifier.weight(1f).padding(horizontal = 10.dp), color = MaterialTheme.colorScheme.onSurface)
            Icon(KprIcons.Down, contentDescription = "Ganti skenario")
        }
        DropdownMenu(open, { open = false }) {
            DropdownMenuItem({ Text(NO_SCENARIO) }, { open = false; onChange { it.copy(viewScenarioId = null) } }, leadingIcon = { LineSample(null) })
            results.outcomes.forEachIndexed { i, outcome ->
                val valid = outcome is Outcome.Ok
                DropdownMenuItem(
                    { Text(outcome.scenario.name + if (valid) "" else " (periksa isian)") },
                    { open = false; onChange { it.copy(viewScenarioId = outcome.scenario.id) } },
                    leadingIcon = { LineSample(i) },
                    enabled = valid,
                )
            }
        }
    }
}

@Composable
private fun MonthCheck(
    schedule: Schedule,
    names: Names,
    startYm: String,
    month: Double,
    onMonth: (Double) -> Unit,
    chosen: Int?,
    onShow: () -> Unit,
) {
    val last = schedule.payoffMonth
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        NumberField("Bulan ke-", month, onMonth, Modifier.width(120.dp), isError = chosen == null, last = true)
        IconButton({ onMonth(chosen!! - 1.0) }, enabled = chosen != null && chosen > 1) { Icon(KprIcons.Left, "Bulan sebelumnya") }
        IconButton({ onMonth(chosen!! + 1.0) }, enabled = chosen != null && chosen < last) { Icon(KprIcons.Right, "Bulan berikutnya") }
    }
    if (chosen == null) {
        Text("Isi bulan 1 sampai $last.", Modifier.padding(top = 8.dp), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
        return
    }
    val row = schedule.rows[chosen - 1]
    JenjangBar(
        schedule.segments.map { BarPart(it.endMonth - it.startMonth + 1, periodFill(it.index, it.kind), formatPercent(it.annualRate)) },
        "Bulan ke-$chosen dari $last",
        Modifier.padding(top = 12.dp),
        markMonth = chosen,
    )
    val calendar = formatCalendarMonth(startYm, chosen)
    Muted(
        listOfNotNull(calendar, names.of(schedule.segments[row.segmentIndex]), formatPercent(row.annualRate)).joinToString(" · "),
        Modifier.padding(top = 8.dp),
    )
    Text("Sisa pokok ${formatRupiah(row.closingBalance)}", Modifier.padding(top = 2.dp), style = MaterialTheme.typography.titleLarge)
    ValueRow("Angsuran bulan ini", formatRupiah(row.installment), Modifier.padding(top = 4.dp))
    ValueRow("Total dibayar sampai bulan ini", formatRupiah(row.cumPaid))
    ValueRow("Bunga di dalamnya", formatRupiah(row.cumInterest))
    Button(onShow, Modifier.padding(top = 8.dp).defaultMinSize(minHeight = 48.dp), shape = MaterialTheme.shapes.small) { Text("Lihat di tabel") }
}

@Composable
private fun PeriodHeader(period: SegmentSummary, names: Names) {
    Column(Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.background)) {
        Row(
            Modifier.padding(horizontal = 16.dp, vertical = 10.dp).semantics(mergeDescendants = true) { heading() },
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(Modifier.size(14.dp).background(periodFill(period.index, period.kind).color, RoundedCornerShape(3.dp)))
            Text(names.of(period), Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
            Muted("${formatMonthRange(period.startMonth, period.endMonth)} · ${formatPercent(period.annualRate)}")
        }
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 6.dp)) {
            Muted("Bulan", Modifier.width(MONTH_WIDTH))
            Muted("Angsuran", Modifier.weight(1f), TextAlign.End)
            Muted("Sisa pokok", Modifier.weight(1f), TextAlign.End)
        }
    }
}

private val MONTH_WIDTH = 72.dp

@Composable
private fun MonthRow(row: ScheduleRow, startYm: String, marked: Boolean, open: Boolean, onToggle: () -> Unit) {
    val extra = row.prepayment > 0 || row.refinance != null
    Column(
        Modifier
            .fillMaxWidth()
            .background(if (marked) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface)
            .clickable(role = Role.Button, onClickLabel = if (open) "Tutup rincian" else "Lihat rincian", onClick = onToggle)
            .semantics { stateDescription = if (open) "Terbuka" else "Tertutup" },
    ) {
        Row(Modifier.defaultMinSize(minHeight = 48.dp).padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.width(MONTH_WIDTH)) {
                Text("${row.month}", style = MaterialTheme.typography.titleSmall)
                formatCalendarMonth(startYm, row.month)?.let { Muted(it) }
            }
            Amount(row.installment)
            Amount(row.closingBalance)
        }
        if (extra && !open) {
            Text(
                listOfNotNull(
                    if (row.prepayment > 0) "Bayar ekstra ${formatRupiah(row.prepayment)}" else null,
                    if (row.refinance != null) "Take over ke bank baru" else null,
                ).joinToString(" + "),
                Modifier.padding(start = 16.dp, end = 16.dp, bottom = 8.dp),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.primary,
            )
        }
        if (open) MonthDetails(row)
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
    }
}

/** Shrinks when large text or a huge loan would otherwise break the number over two lines. */
@Composable
private fun RowScope.Amount(sen: Long) {
    val style = MaterialTheme.typography.bodyMedium
    Text(
        amount(sen),
        Modifier.weight(1f).padding(start = 8.dp),
        style = style,
        textAlign = TextAlign.End,
        maxLines = 1,
        autoSize = TextAutoSize.StepBased(minFontSize = 9.sp, maxFontSize = style.fontSize, stepSize = 1.sp),
    )
}

@Composable
private fun MonthDetails(row: ScheduleRow) {
    Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 12.dp)) {
        SplitBar(row)
        ValueRow("Pokok", formatRupiah(row.principal))
        ValueRow("Bunga", formatRupiah(row.interest), note = "${percent(row.interest.toDouble() / row.installment)} dari angsuran")
        if (row.prepayment > 0) ValueRow("Bayar ekstra", formatRupiah(row.prepayment))
        row.refinance?.let {
            ValueRow("Biaya take over", formatRupiah(it.totalCosts), note = if (it.financed) "masuk pinjaman baru" else "dibayar tunai")
            if (it.cashDown > 0) ValueRow("Uang tunai saat take over", formatRupiah(it.cashDown))
        }
        // A take over paid in cash is already listed above.
        if (row.fee > 0 && row.fee != row.refinance?.totalCosts) ValueRow("Biaya dibayar tunai", formatRupiah(row.fee))
        if (row.totalOut != row.installment) ValueRow("Total keluar bulan ini", formatRupiah(row.totalOut), strong = true)
        ValueRow("Total dibayar sampai bulan ini", formatRupiah(row.cumPaid))
        ValueRow("Total pokok", formatRupiah(row.cumPrincipal))
        ValueRow("Total bunga", formatRupiah(row.cumInterest))
    }
}

/** How much of this installment actually lowers the debt. */
@Composable
private fun SplitBar(row: ScheduleRow) {
    if (row.principal <= 0 || row.interest <= 0) return
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp).height(8.dp).clip(RoundedCornerShape(3.dp)), Arrangement.spacedBy(2.dp)) {
        Box(Modifier.weight(row.principal.toFloat()).fillMaxHeight().background(MaterialTheme.colorScheme.primary))
        Box(Modifier.weight(row.interest.toFloat()).fillMaxHeight().background(MaterialTheme.colorScheme.outline))
    }
}

@Composable
private fun PeriodTotal(period: SegmentSummary, names: Names) {
    Column(Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surface).padding(horizontal = 16.dp, vertical = 10.dp)) {
        Text("Jumlah ${names.of(period)}", style = MaterialTheme.typography.titleSmall)
        ValueRow("Dibayar", formatRupiah(period.totalPaid))
        ValueRow("Pokok", formatRupiah(period.totalPrincipal))
        ValueRow("Bunga", formatRupiah(period.totalInterest))
        if (period.totalFee > 0) ValueRow("Biaya", formatRupiah(period.totalFee))
    }
}
