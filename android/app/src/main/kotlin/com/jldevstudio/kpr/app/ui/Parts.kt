package com.jldevstudio.kpr.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.OutputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.insert
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.jldevstudio.kpr.state.cleanNumberText
import kotlinx.coroutines.flow.drop
import com.jldevstudio.kpr.state.numberToText
import com.jldevstudio.kpr.state.parseCleanNumber

/** One flat block per topic. Groups inside it use space and dividers, never another box. */
@Composable
fun Section(
    title: String,
    modifier: Modifier = Modifier,
    info: String? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    Surface(modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.surface) {
        Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 20.dp)) {
            Heading(title, info)
            Spacer(Modifier.height(8.dp))
            content()
        }
    }
}

@Composable
fun Heading(title: String, info: String? = null) {
    Row(Modifier.defaultMinSize(minHeight = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(
            title,
            Modifier.weight(1f, fill = false).semantics { heading() },
            style = MaterialTheme.typography.titleMedium,
        )
        if (info != null) InfoButton(title, info)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun InfoButton(label: String, text: String) {
    var open by rememberSaveable { mutableStateOf(false) }
    IconButton(onClick = { open = true }) {
        Icon(
            KprIcons.Info,
            contentDescription = "Penjelasan: $label",
            Modifier.size(20.dp),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    if (open) {
        ModalBottomSheet(onDismissRequest = { open = false }) {
            Column(Modifier.padding(start = 24.dp, end = 24.dp, bottom = 32.dp).navigationBarsPadding()) {
                Text(label, style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(8.dp))
                Text(text, style = MaterialTheme.typography.bodyLarge)
            }
        }
    }
}

/** Shows 625000000 as 625.000.000. The dots are display only, so the cursor and the stored text stay plain digits. */
private val Thousands = OutputTransformation {
    var at = length - 3
    while (at > 0) {
        insert(at, ".")
        at -= 3
    }
}

/** With large text, amounts need a row of their own or their last digits are cut off. */
val largeText: Boolean @Composable get() = LocalDensity.current.fontScale > 1.3f

/** A number the way Indonesians write it. Empty is NaN. */
@Composable
fun NumberField(
    label: String,
    value: Double,
    onChange: (Double) -> Unit,
    modifier: Modifier = Modifier,
    decimals: Int = 0,
    prefix: String? = null,
    suffix: String? = null,
    grouping: Boolean = false,
    placeholder: String? = null,
    supporting: String? = null,
    isError: Boolean = false,
    last: Boolean = false,
    /** Full name for screen readers when the visible label depends on its surroundings. */
    description: String? = null,
) {
    val field = rememberTextFieldState(numberToText(value, decimals))
    val report by rememberUpdatedState(onChange)
    val clean = remember(decimals) {
        InputTransformation {
            val typed = asCharSequence().toString()
            val cleaned = cleanNumberText(typed, decimals)
            if (cleaned != typed) replace(0, length, cleaned)
        }
    }
    // Text this field wrote itself. It is not reported back, or two linked fields would keep rewriting each other.
    val written = remember { mutableStateOf<String?>(null) }
    // Values reported but not yet received back. While typing fast the field is already ahead of them,
    // so they must not be written into it: "6" would replace "60".
    val echoes = remember { mutableListOf<Double>() }
    // Follows changes made elsewhere, but keeps "6," while the user is still typing "6,5".
    LaunchedEffect(value, decimals) {
        val echo = echoes.indexOf(value)
        if (echo >= 0) {
            echoes.subList(0, echo + 1).clear()
            return@LaunchedEffect
        }
        echoes.clear()
        val stored = numberToText(value, decimals)
        if (!parseCleanNumber(field.text.toString()).equals(parseCleanNumber(stored))) {
            written.value = stored
            field.setTextAndPlaceCursorAtEnd(stored)
        }
    }
    LaunchedEffect(field) {
        snapshotFlow { field.text.toString() }.drop(1).collect { text ->
            val own = text == written.value
            written.value = null
            if (!own) {
                val number = parseCleanNumber(text)
                echoes += number
                report(number)
            }
        }
    }
    OutlinedTextField(
        state = field,
        modifier = modifier.then(
            if (description != null) Modifier.semantics { contentDescription = description } else Modifier,
        ),
        label = { Text(label, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        prefix = prefix?.let { { Text(it) } },
        suffix = suffix?.let { { Text(it) } },
        placeholder = placeholder?.let { { Text(it) } },
        supportingText = supporting?.let { { Text(it) } },
        isError = isError,
        lineLimits = TextFieldLineLimits.SingleLine,
        textStyle = MaterialTheme.typography.bodyLarge,
        shape = MaterialTheme.shapes.small,
        inputTransformation = clean,
        outputTransformation = if (grouping) Thousands else null,
        keyboardOptions = KeyboardOptions(
            keyboardType = if (decimals > 0) KeyboardType.Decimal else KeyboardType.Number,
            imeAction = if (last) ImeAction.Done else ImeAction.Next,
        ),
    )
}

@Composable
fun CheckRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier
            .defaultMinSize(minHeight = 48.dp)
            .toggleable(checked, role = Role.Checkbox, onValueChange = onChange),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Checkbox(checked, onCheckedChange = null, Modifier.padding(end = 12.dp))
        Text(label, style = MaterialTheme.typography.bodyMedium)
    }
}

/** Label on the left, amount on the right. A long amount drops below the label instead of being cut. */
@Composable
fun ValueRow(label: String, value: String, modifier: Modifier = Modifier, strong: Boolean = false, note: String? = null) {
    Row(
        modifier.fillMaxWidth().padding(vertical = 5.dp).semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(
            label,
            Modifier.weight(1f).padding(end = 12.dp),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Column(horizontalAlignment = Alignment.End) {
            Text(
                value,
                style = if (strong) MaterialTheme.typography.titleSmall else MaterialTheme.typography.bodyMedium,
                textAlign = TextAlign.End,
            )
            if (note != null) Muted(note, textAlign = TextAlign.End)
        }
    }
}

@Composable
fun Muted(text: String, modifier: Modifier = Modifier, textAlign: TextAlign? = null) {
    Text(
        text,
        modifier,
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        textAlign = textAlign,
    )
}

@Composable
fun ErrorList(errors: List<String>, modifier: Modifier = Modifier) {
    Surface(
        modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.errorContainer,
        contentColor = MaterialTheme.colorScheme.onErrorContainer,
        shape = MaterialTheme.shapes.small,
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("Periksa kembali isian", style = MaterialTheme.typography.titleSmall)
            errors.forEach { Text(it, style = MaterialTheme.typography.bodyMedium) }
        }
    }
}

/** One rate period in a [JenjangBar]. */
class BarPart(val months: Int, val fill: Fill, val label: String)

/**
 * The loan as one strip, each rate period as wide as its share of the tenor.
 * It is the app's recurring picture of a loan: same strip in the form, results and table.
 */
@Composable
fun JenjangBar(
    parts: List<BarPart>,
    description: String,
    modifier: Modifier = Modifier,
    /** Months the strip stands for, when the periods do not fill it. */
    totalMonths: Int = 0,
    /** Marks a payment month. */
    markMonth: Int? = null,
) {
    val sum = parts.sumOf { it.months }
    val scale = maxOf(sum, totalMonths)
    if (scale <= 0) return
    Column(modifier.fillMaxWidth().semantics(mergeDescendants = true) { contentDescription = description }) {
        Row(
            Modifier
                .fillMaxWidth()
                .height(28.dp)
                .clip(RoundedCornerShape(6.dp))
                .background(MaterialTheme.colorScheme.surfaceVariant),
            horizontalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            parts.forEach { part -> BarSegment(part, showLabel = part.months >= scale * 0.1f) }
            if (scale > sum) Spacer(Modifier.weight((scale - sum).toFloat()))
        }
        if (markMonth != null) MonthMark(markMonth.coerceIn(0, scale), scale)
    }
}

@Composable
private fun RowScope.BarSegment(part: BarPart, showLabel: Boolean) {
    Box(
        Modifier.weight(part.months.toFloat()).fillMaxHeight().background(part.fill.color),
        contentAlignment = Alignment.Center,
    ) {
        if (showLabel) {
            Text(
                part.label,
                style = MaterialTheme.typography.labelMedium,
                color = part.fill.text,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Clip,
            )
        }
    }
}

@Composable
private fun MonthMark(month: Int, scale: Int) {
    Row(Modifier.fillMaxWidth().padding(top = 2.dp)) {
        if (month > 0) Spacer(Modifier.weight(month.toFloat()))
        Box(Modifier.width(3.dp).height(8.dp).background(MaterialTheme.colorScheme.onSurface))
        if (month < scale) Spacer(Modifier.weight((scale - month).toFloat()))
    }
}
