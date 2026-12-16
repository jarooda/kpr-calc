package com.jldevstudio.kpr.app.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import com.jldevstudio.kpr.engine.Schedule
import com.jldevstudio.kpr.state.formatDuration
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.pow

/** [index] is the scenario's position, or null for the loan without extra payments. */
class ChartLine(val index: Int?, val name: String, val schedule: Schedule)

@Composable
private fun lineColor(index: Int?): Color = if (index == null) kprColors.baseline else kprColors.scenarios[index % 4]

/** Each line has its own dash, so the chart can be read without telling the colors apart. */
private fun DrawScope.dash(index: Int?): PathEffect? = when (index) {
    0 -> null
    1 -> floatArrayOf(10f, 4f)
    2 -> floatArrayOf(3f, 3f)
    3 -> floatArrayOf(10f, 3f, 3f, 3f)
    else -> floatArrayOf(6f, 6f)
}?.let { steps -> PathEffect.dashPathEffect(FloatArray(steps.size) { steps[it].dp.toPx() }) }

@Composable
fun LineSample(index: Int?, modifier: Modifier = Modifier) {
    val color = lineColor(index)
    Canvas(modifier.size(24.dp, 12.dp)) {
        drawLine(color, Offset(0f, center.y), Offset(size.width, center.y), 3.dp.toPx(), pathEffect = dash(index))
    }
}

/** 1, 2 or 5 times a power of ten, giving at most four steps up to [max]. */
private fun niceStep(max: Double): Double {
    val raw = max / 4
    val power = 10.0.pow(floor(log10(raw)))
    return listOf(1.0, 2.0, 5.0, 10.0).first { it * power >= raw } * power
}

private fun axisLabel(rupiah: Double): String {
    fun short(value: Double) = if (value % 1.0 == 0.0) value.toLong().toString() else value.toString().replace('.', ',')
    return when {
        rupiah == 0.0 -> "0"
        rupiah >= 1e12 -> "${short(rupiah / 1e12)} T"
        rupiah >= 1e9 -> "${short(rupiah / 1e9)} M"
        rupiah >= 1e6 -> "${short(rupiah / 1e6)} jt"
        else -> "${short(rupiah / 1e3)} rb"
    }
}

/** Remaining balance per month, one line per scenario. A line that reaches zero is a loan paid off. */
@Composable
fun BalanceChart(lines: List<ChartLine>) {
    val measurer = rememberTextMeasurer()
    val labelStyle = MaterialTheme.typography.labelMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)
    val grid = MaterialTheme.colorScheme.outlineVariant
    val colors = lines.map { lineColor(it.index) }
    val months = lines.maxOf { it.schedule.payoffMonth }
    val highest = lines.maxOf { line ->
        maxOf(line.schedule.input.principal, line.schedule.rows.maxOf { it.closingBalance }.toDouble())
    } / 100
    val step = niceStep(highest)
    val steps = ceil(highest / step).toInt()
    val summary = "Grafik sisa pokok. " + lines.joinToString(". ") { "${it.name} lunas dalam ${formatDuration(it.schedule.payoffMonth)}" }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Muted("Sisa pokok (Rp) menurut tahun pinjaman")
        Canvas(Modifier.fillMaxWidth().height(220.dp).semantics { contentDescription = summary }) {
            val labels = (0..steps).map { measurer.measure(axisLabel(it * step), labelStyle) }
            val left = labels.maxOf { it.size.width } + 8.dp.toPx()
            val bottom = size.height - labels[0].size.height - 6.dp.toPx()
            val top = labels[0].size.height / 2f
            val width = size.width - left - 4.dp.toPx()
            fun x(month: Int) = left + width * month / months
            fun y(sen: Double) = bottom - (bottom - top) * (sen / 100 / (steps * step)).toFloat()

            labels.forEachIndexed { i, label ->
                val lineY = y(i * step * 100)
                drawLine(grid, Offset(left, lineY), Offset(left + width, lineY), 1.dp.toPx())
                drawText(label, topLeft = Offset(left - 8.dp.toPx() - label.size.width, lineY - label.size.height / 2f))
            }
            val years = months / 12
            val yearStep = listOf(1, 2, 5, 10).first { years / it <= 6 }
            for (year in 0..years step yearStep) {
                val label = measurer.measure("$year", labelStyle)
                val labelX = (x(year * 12) - label.size.width / 2f).coerceIn(left - label.size.width / 2f, size.width - label.size.width)
                drawText(label, topLeft = Offset(labelX, bottom + 6.dp.toPx()))
            }
            lines.forEachIndexed { i, line ->
                val path = Path().apply {
                    moveTo(x(0), y(line.schedule.input.principal))
                    line.schedule.rows.forEach { lineTo(x(it.month), y(it.closingBalance.toDouble())) }
                }
                drawPath(path, colors[i], style = Stroke(2.5.dp.toPx(), pathEffect = dash(line.index)))
            }
        }
        ChartLegend(lines)
    }
}
