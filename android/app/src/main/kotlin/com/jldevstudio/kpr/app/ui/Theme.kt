package com.jldevstudio.kpr.app.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** A fill and the text color that is readable on it. */
@Immutable
class Fill(val color: Color, val text: Color)

/** Colors with a fixed meaning in this app. Values come from JLDS in web/src/index.css. */
@Immutable
class KprColors(
    val header: Color,
    val headerText: Color,
    val headerMuted: Color,
    /** Fixed periods alternate dark and light green, so neighbours stay distinct without more hues. */
    val tiers: List<Fill>,
    /** Amber only ever means floating: the part of the loan the bank can change. */
    val floating: Fill,
    val warning: Color,
    val baseline: Color,
    val scenarios: List<Color>,
)

private val Ink = Color(0xFF161B18)
private val Brand100 = Color(0xFFC6EBD9)
private val Brand200 = Color(0xFF95DBBC)
private val Brand300 = Color(0xFF5CC49B)
private val Brand400 = Color(0xFF2EA67C)
private val Brand500 = Color(0xFF1B8A64)
private val Brand600 = Color(0xFF157053)
private val Brand700 = Color(0xFF105942)
private val Brand800 = Color(0xFF0D4836)
private val Neutral950 = Color(0xFF0A0D0C)

private val Floating = Fill(Color(0xFFFBBF24), Ink)

// Same scenario colors as the website's chart.
private val ScenarioColors = listOf(Color(0xFF257DE0), Color(0xFFF47230), Color(0xFF00B894), Color(0xFFF2A600))

private val LightKpr = KprColors(
    header = Brand700,
    headerText = Color.White,
    headerMuted = Brand100,
    tiers = listOf(
        Fill(Brand600, Color.White), Fill(Brand200, Ink), Fill(Brand800, Color.White),
        Fill(Brand300, Ink), Fill(Brand700, Color.White), Fill(Brand100, Ink),
    ),
    floating = Floating,
    warning = Color(0xFFB45309),
    baseline = Color(0xFF64748B),
    scenarios = ScenarioColors,
)

private val DarkKpr = KprColors(
    header = Brand800,
    headerText = Color.White,
    headerMuted = Brand100,
    tiers = listOf(Fill(Brand600, Color.White), Fill(Brand200, Ink), Fill(Brand500, Neutral950), Fill(Brand100, Ink)),
    floating = Floating,
    warning = Color(0xFFFCD34D),
    baseline = Color(0xFF94A3B8),
    scenarios = ScenarioColors,
)

private val LightScheme = lightColorScheme(
    primary = Brand600,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFE7F7F0),
    onPrimaryContainer = Brand800,
    secondary = Brand700,
    onSecondary = Color.White,
    secondaryContainer = Brand100,
    onSecondaryContainer = Brand800,
    background = Color(0xFFF3F5F3),
    onBackground = Ink,
    surface = Color.White,
    onSurface = Ink,
    onSurfaceVariant = Color(0xFF5A655F),
    surfaceContainerLow = Color.White,
    surfaceContainer = Color.White,
    surfaceContainerHigh = Color.White,
    surfaceContainerHighest = Color(0xFFECEFEC),
    surfaceVariant = Color(0xFFEEF1EE),
    outline = Color(0xFF7B8681),
    outlineVariant = Color(0xFFD8DDD9),
    error = Color(0xFFB91C1C),
    errorContainer = Color(0xFFFDECEA),
    onErrorContainer = Color(0xFF8F1515),
)

private val DarkScheme = darkColorScheme(
    primary = Brand400,
    onPrimary = Neutral950,
    primaryContainer = Color(0xFF15271F),
    onPrimaryContainer = Brand200,
    secondary = Brand200,
    onSecondary = Neutral950,
    secondaryContainer = Color(0xFF1D3A2D),
    onSecondaryContainer = Brand100,
    background = Neutral950,
    onBackground = Color(0xFFEAF1ED),
    surface = Color(0xFF101412),
    onSurface = Color(0xFFEAF1ED),
    onSurfaceVariant = Color(0xFFA3B0AA),
    surfaceContainerLow = Color(0xFF181D1A),
    surfaceContainer = Color(0xFF101412),
    surfaceContainerHigh = Color(0xFF181D1A),
    surfaceContainerHighest = Color(0xFF222824),
    surfaceVariant = Color(0xFF1C221E),
    outline = Color(0xFF72807A),
    outlineVariant = Color(0xFF2B332E),
    error = Color(0xFFFCA5A5),
    errorContainer = Color(0xFF2D1517),
    onErrorContainer = Color(0xFFFCA5A5),
)

private val LocalKprColors = staticCompositionLocalOf { LightKpr }

val kprColors: KprColors @Composable get() = LocalKprColors.current

/** Digits of equal width, so amounts line up in lists and do not jump while typing. */
private const val TABULAR = "tnum"

// The system font: people read long amounts in it all day, and it adds nothing to the download.
private val KprTypography = Typography(
    displaySmall = TextStyle(fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.5).sp, fontFeatureSettings = TABULAR),
    titleLarge = TextStyle(fontSize = 20.sp, lineHeight = 26.sp, fontWeight = FontWeight.Bold),
    titleMedium = TextStyle(fontSize = 17.sp, lineHeight = 23.sp, fontWeight = FontWeight.SemiBold, fontFeatureSettings = TABULAR),
    titleSmall = TextStyle(fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold, fontFeatureSettings = TABULAR),
    bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 24.sp, fontFeatureSettings = TABULAR),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp, fontFeatureSettings = TABULAR),
    bodySmall = TextStyle(fontSize = 13.sp, lineHeight = 18.sp, fontFeatureSettings = TABULAR),
    labelLarge = TextStyle(fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold),
    labelMedium = TextStyle(fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Medium),
)

private val KprShapes = Shapes(
    extraSmall = RoundedCornerShape(6.dp),
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(16.dp),
)

@Composable
fun KprTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val scheme = if (dark) DarkScheme else LightScheme
    // Text outside a Surface is black by default, which cannot be read in the dark theme.
    CompositionLocalProvider(
        LocalKprColors provides if (dark) DarkKpr else LightKpr,
        LocalContentColor provides scheme.onBackground,
    ) {
        MaterialTheme(
            colorScheme = scheme,
            typography = KprTypography,
            shapes = KprShapes,
            content = content,
        )
    }
}
