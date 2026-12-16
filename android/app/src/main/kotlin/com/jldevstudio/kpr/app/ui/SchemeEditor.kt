package com.jldevstudio.kpr.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.jldevstudio.kpr.engine.RateKind
import com.jldevstudio.kpr.engine.SchemeType
import com.jldevstudio.kpr.state.SchemeState
import com.jldevstudio.kpr.state.activeTiers
import com.jldevstudio.kpr.state.addTier
import com.jldevstudio.kpr.state.displayedLengths
import com.jldevstudio.kpr.state.formatDuration
import com.jldevstudio.kpr.state.formatMonthRange
import com.jldevstudio.kpr.state.formatPercent
import com.jldevstudio.kpr.state.moveTier
import com.jldevstudio.kpr.state.removeTier
import com.jldevstudio.kpr.state.updateTier
import com.jldevstudio.kpr.state.withType

val SchemeType.label: String
    get() = when (this) {
        SchemeType.FIXED -> "Fixed penuh"
        SchemeType.FIXED_FLOATING -> "Fixed + Floating"
        SchemeType.TIERED -> "Fixed berjenjang"
        SchemeType.TIERED_FLOATING -> "Berjenjang + Floating"
    }

fun periodName(type: SchemeType, index: Int, kind: RateKind): String = when {
    kind == RateKind.FLOATING -> "Floating"
    type.singleTier -> "Fixed"
    else -> "Jenjang ${index + 1}"
}

@Composable
fun periodFill(index: Int, kind: RateKind): Fill =
    if (kind == RateKind.FLOATING) kprColors.floating else kprColors.tiers[index % kprColors.tiers.size]

typealias SchemeChange = ((SchemeState) -> SchemeState) -> Unit

private class EditorRow(
    val key: Any,
    val name: String,
    val kind: RateKind,
    val months: Double,
    val onMonths: ((Double) -> Unit)?,
    val ratePct: Double,
    val onRate: (Double) -> Unit,
    val tierId: Long?,
)

/** Scheme picker and rate periods. Used for the loan and for the new bank in a take over. */
@Composable
fun SchemeEditor(scheme: SchemeState, tenorMonths: Double, onChange: SchemeChange) {
    val type = scheme.type
    val tiers = scheme.activeTiers
    val lengths = displayedLengths(scheme, tenorMonths)

    val rows = tiers.mapIndexed { i, tier ->
        val automatic = type == SchemeType.FIXED || (type == SchemeType.TIERED && scheme.autoFillLast && i == tiers.lastIndex)
        EditorRow(
            key = tier.id,
            name = periodName(type, i, RateKind.FIXED),
            kind = RateKind.FIXED,
            months = lengths.tiers[i],
            onMonths = if (automatic) null else { m -> onChange { s -> s.updateTier(tier.id) { it.copy(months = m) } } },
            ratePct = tier.ratePct,
            onRate = { pct -> onChange { s -> s.updateTier(tier.id) { it.copy(ratePct = pct) } } },
            tierId = tier.id.takeIf { !type.singleTier },
        )
    } + listOfNotNull(
        lengths.floating?.let { months ->
            EditorRow(
                key = "floating",
                name = "Floating",
                kind = RateKind.FLOATING,
                months = months,
                onMonths = if (scheme.autoFillLast) null else { m -> onChange { it.copy(floatingMonths = m) } },
                ratePct = scheme.floatingRatePct,
                onRate = { pct -> onChange { it.copy(floatingRatePct = pct) } },
                tierId = null,
            )
        },
    )

    Column {
        SchemePicker(type) { picked -> onChange { it.withType(picked) } }

        EditorBar(rows, tenorMonths, Modifier.padding(top = 16.dp, bottom = 4.dp))

        var start = 1
        rows.forEachIndexed { i, row ->
            val valid = row.months.isFinite() && row.months >= 1
            val end = if (valid) start + row.months.toInt() - 1 else start
            key(row.key) {
                if (i > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                PeriodRow(
                    row = row,
                    index = i,
                    range = if (valid) formatMonthRange(start, end) else "",
                    tierCount = tiers.size,
                    wholeTenor = type == SchemeType.FIXED,
                    onChange = onChange,
                )
            }
            if (valid) start = end + 1
        }

        if (!type.singleTier) {
            OutlinedButton(
                onClick = { onChange { it.addTier() } },
                Modifier.padding(top = 4.dp).defaultMinSize(minHeight = 48.dp),
                shape = MaterialTheme.shapes.small,
            ) { Text("Tambah jenjang") }
        }
        if (type != SchemeType.FIXED) {
            CheckRow(
                "Periode terakhir mengisi sisa tenor",
                scheme.autoFillLast,
                { on -> onChange { it.copy(autoFillLast = on) } },
                Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
private fun SchemePicker(selected: SchemeType, onPick: (SchemeType) -> Unit) {
    Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SchemeType.entries.chunked(2).forEach { pair ->
            Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                pair.forEach { type -> ChoiceBox(type.label, type == selected, { onPick(type) }, Modifier.weight(1f)) }
            }
        }
    }
}

/** A radio option as a box, so options with long names keep a large touch area side by side. */
@Composable
fun ChoiceBox(label: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme
    val shape = MaterialTheme.shapes.small
    Box(
        modifier
            .fillMaxHeight()
            .defaultMinSize(minHeight = 48.dp)
            .clip(shape)
            .background(if (selected) colors.primaryContainer else colors.surface)
            .border(if (selected) 2.dp else 1.dp, if (selected) colors.primary else colors.outlineVariant, shape)
            .selectable(selected, role = Role.RadioButton, onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            label,
            style = if (selected) MaterialTheme.typography.labelLarge else MaterialTheme.typography.bodyMedium,
            color = if (selected) colors.onPrimaryContainer else colors.onSurface,
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun EditorBar(rows: List<EditorRow>, tenorMonths: Double, modifier: Modifier) {
    val parts = rows.mapIndexedNotNull { i, row ->
        if (!row.months.isFinite() || row.months < 1) return@mapIndexedNotNull null
        val rate = if (row.ratePct.isFinite()) formatPercent(row.ratePct / 100) else "?"
        BarPart(row.months.toInt(), periodFill(i, row.kind), rate)
    }
    val total = parts.sumOf { it.months }
    val tenor = if (tenorMonths.isFinite()) tenorMonths.toInt().coerceIn(0, 600) else 0
    val fits = total == tenor
    Column(modifier) {
        JenjangBar(
            parts,
            "Periode bunga: " + rows.joinToString { "${it.name} ${if (it.months >= 1) formatDuration(it.months.toInt()) else "kosong"}" },
            totalMonths = tenor,
        )
        Row(Modifier.fillMaxWidth().padding(top = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            Muted("bln 1")
            if (fits) {
                Muted("bln $tenor (${formatDuration(tenor)})")
            } else {
                Text("$total dari $tenor bln", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
            }
        }
    }
}

@Composable
private fun PeriodRow(
    row: EditorRow,
    index: Int,
    range: String,
    tierCount: Int,
    wholeTenor: Boolean,
    onChange: SchemeChange,
) {
    val enough = row.months.isFinite() && row.months >= 1
    Column(Modifier.padding(top = 4.dp, bottom = 12.dp)) {
        Row(Modifier.defaultMinSize(minHeight = 48.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(14.dp).background(periodFill(index, row.kind).color, RoundedCornerShape(3.dp)))
            Column(Modifier.weight(1f).padding(start = 10.dp)) {
                Text(row.name, style = MaterialTheme.typography.titleSmall)
                if (range.isNotEmpty()) Muted(range)
            }
            row.tierId?.let { id ->
                TierButton(KprIcons.Up, "Naikkan ${row.name}", index > 0) { onChange { it.moveTier(id, -1) } }
                TierButton(KprIcons.Down, "Turunkan ${row.name}", index < tierCount - 1) { onChange { it.moveTier(id, 1) } }
                TierButton(KprIcons.Close, "Hapus ${row.name}", tierCount > 1) { onChange { it.removeTier(id) } }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
            if (row.onMonths != null) {
                NumberField(
                    label = "Lama",
                    value = row.months,
                    onChange = row.onMonths,
                    modifier = Modifier.weight(1f),
                    suffix = "bln",
                    supporting = if (enough) formatDuration(row.months.toInt()) else "Minimal 1 bulan",
                    isError = !enough,
                    description = "Lama ${row.name} dalam bulan",
                )
            } else {
                Column(Modifier.weight(1f).padding(top = 14.dp)) {
                    Text(
                        if (enough) formatDuration(row.months.toInt()) else "Tidak cukup",
                        style = MaterialTheme.typography.bodyLarge,
                        color = if (enough) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.error,
                    )
                    Muted(if (wholeTenor) "seluruh tenor" else "sisa tenor")
                }
            }
            NumberField(
                label = "Bunga per tahun",
                value = row.ratePct,
                onChange = row.onRate,
                modifier = Modifier.weight(1f),
                decimals = 3,
                suffix = "%",
                supporting = if (row.ratePct.isFinite()) null else "Isi bunga",
                isError = !row.ratePct.isFinite(),
                description = "Bunga ${row.name} per tahun dalam persen",
            )
        }
    }
}

@Composable
private fun TierButton(icon: ImageVector, label: String, enabled: Boolean, onClick: () -> Unit) {
    IconButton(onClick, enabled = enabled) { Icon(icon, contentDescription = label) }
}
