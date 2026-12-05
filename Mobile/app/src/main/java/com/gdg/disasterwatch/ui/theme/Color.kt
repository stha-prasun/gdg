package com.gdg.disasterwatch.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import com.gdg.disasterwatch.data.Severity

/**
 * Design tokens mirrored 1:1 from `Frontend/src/index.css`.
 *
 * The web is the source of truth for these values. If the CSS variables change,
 * update them here — including both polarities, which must stay in sync.
 */
object Dw {
    // Light polarity (:root)
    val PaperLight = Color(0xFFF1F3F0)
    val SurfaceLight = Color(0xFFFFFFFF)
    val InkLight = Color(0xFF14222B)
    val MutedLight = Color(0xFF56666E)
    val LineLight = Color(0xFFD7DDD9)
    val AccentLight = Color(0xFF0E5C63)
    val AccentInkLight = Color(0xFFFFFFFF)

    // Dark polarity (prefers-color-scheme / [data-theme="dark"])
    val PaperDark = Color(0xFF0E1519)
    val SurfaceDark = Color(0xFF162027)
    val InkDark = Color(0xFFE6ECEA)
    val MutedDark = Color(0xFF93A3A9)
    val LineDark = Color(0xFF263540)
    val AccentDark = Color(0xFF4FB3BA)
    val AccentInkDark = Color(0xFF06262A)

    // Severity scale — polarity-aware, resolved through [DisasterWatchColors]
    val ModerateLight = Color(0xFF8F6200)
    val HighLight = Color(0xFFBF4A14)
    val CriticalLight = Color(0xFFA8132D)
    val ModerateDark = Color(0xFFE3B341)
    val HighDark = Color(0xFFF08A55)
    val CriticalDark = Color(0xFFF0687F)

    // Fixed, polarity-independent
    val CrestDot = Color(0xFFE6533C)
}

/** Severity is not an M3 color role, so it rides on its own local. */
@Immutable
data class DisasterWatchColors(
    val paper: Color,
    val surface: Color,
    val ink: Color,
    val muted: Color,
    val line: Color,
    val accent: Color,
    val accentInk: Color,
    val moderate: Color,
    val high: Color,
    val critical: Color,
) {
    fun severity(level: Severity): Color = when (level) {
        Severity.Moderate -> moderate
        Severity.High -> high
        Severity.Critical -> critical
    }
}

val LocalDisasterWatchColors = staticCompositionLocalOf { LightColors }

private val LightColors = DisasterWatchColors(
    paper = Dw.PaperLight,
    surface = Dw.SurfaceLight,
    ink = Dw.InkLight,
    muted = Dw.MutedLight,
    line = Dw.LineLight,
    accent = Dw.AccentLight,
    accentInk = Dw.AccentInkLight,
    moderate = Dw.ModerateLight,
    high = Dw.HighLight,
    critical = Dw.CriticalLight,
)

private val DarkColors = DisasterWatchColors(
    paper = Dw.PaperDark,
    surface = Dw.SurfaceDark,
    ink = Dw.InkDark,
    muted = Dw.MutedDark,
    line = Dw.LineDark,
    accent = Dw.AccentDark,
    accentInk = Dw.AccentInkDark,
    moderate = Dw.ModerateDark,
    high = Dw.HighDark,
    critical = Dw.CriticalDark,
)

/**
 * Provides [LocalDisasterWatchColors] alongside [androidx.compose.material3.MaterialTheme].
 *
 * M3 roles are mapped onto the web tokens so stock components (Ripple, TextField,
 * TopAppBar) inherit the brand instead of Material defaults.
 */
@Composable
fun ProvideDisasterWatchColors(darkTheme: Boolean, content: @Composable () -> Unit) {
    val colors = remember(darkTheme) { if (darkTheme) DarkColors else LightColors }
    CompositionLocalProvider(LocalDisasterWatchColors provides colors, content = content)
}
