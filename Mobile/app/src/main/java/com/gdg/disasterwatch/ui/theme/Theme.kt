package com.gdg.disasterwatch.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

/**
 * Maps the web's CSS variables onto Material 3 roles so stock components
 * (Ripple, TextField, TopAppBar) inherit the brand rather than Material defaults.
 *
 * Dynamic colour is deliberately unavailable: it would replace the brand palette
 * on Android 12+, which is the opposite of a faithful port.
 */
private fun lightScheme() = lightColorScheme(
    primary = Dw.AccentLight,
    onPrimary = Dw.AccentInkLight,
    primaryContainer = Dw.AccentLight,
    onPrimaryContainer = Dw.AccentInkLight,
    secondary = Dw.AccentLight,
    onSecondary = Dw.AccentInkLight,
    secondaryContainer = Dw.SurfaceLight,
    onSecondaryContainer = Dw.InkLight,
    tertiary = Dw.AccentLight,
    onTertiary = Dw.AccentInkLight,
    error = Dw.CriticalLight,
    onError = Dw.AccentInkLight,
    errorContainer = Dw.CriticalLight,
    onErrorContainer = Dw.AccentInkLight,
    background = Dw.PaperLight,
    onBackground = Dw.InkLight,
    surface = Dw.SurfaceLight,
    onSurface = Dw.InkLight,
    surfaceVariant = Dw.SurfaceLight,
    onSurfaceVariant = Dw.MutedLight,
    outline = Dw.LineLight,
    outlineVariant = Dw.LineLight,
    inverseSurface = Dw.InkLight,
    inverseOnSurface = Dw.PaperLight,
    inversePrimary = Dw.AccentLight,
    scrim = Color.Black,
    surfaceBright = Dw.SurfaceLight,
    surfaceDim = Dw.PaperLight,
    surfaceContainerLowest = Dw.SurfaceLight,
    surfaceContainerLow = Dw.SurfaceLight,
    surfaceContainer = Dw.SurfaceLight,
    surfaceContainerHigh = Dw.SurfaceLight,
    surfaceContainerHighest = Dw.SurfaceLight,
)

private fun darkScheme() = darkColorScheme(
    primary = Dw.AccentDark,
    onPrimary = Dw.AccentInkDark,
    primaryContainer = Dw.AccentDark,
    onPrimaryContainer = Dw.AccentInkDark,
    secondary = Dw.AccentDark,
    onSecondary = Dw.AccentInkDark,
    secondaryContainer = Dw.SurfaceDark,
    onSecondaryContainer = Dw.InkDark,
    tertiary = Dw.AccentDark,
    onTertiary = Dw.AccentInkDark,
    error = Dw.CriticalDark,
    onError = Dw.AccentInkDark,
    errorContainer = Dw.CriticalDark,
    onErrorContainer = Dw.AccentInkDark,
    background = Dw.PaperDark,
    onBackground = Dw.InkDark,
    surface = Dw.SurfaceDark,
    onSurface = Dw.InkDark,
    surfaceVariant = Dw.SurfaceDark,
    onSurfaceVariant = Dw.MutedDark,
    outline = Dw.LineDark,
    outlineVariant = Dw.LineDark,
    inverseSurface = Dw.InkDark,
    inverseOnSurface = Dw.PaperDark,
    inversePrimary = Dw.AccentDark,
    scrim = Color.Black,
    surfaceBright = Dw.SurfaceDark,
    surfaceDim = Dw.PaperDark,
    surfaceContainerLowest = Dw.SurfaceDark,
    surfaceContainerLow = Dw.SurfaceDark,
    surfaceContainer = Dw.SurfaceDark,
    surfaceContainerHigh = Dw.SurfaceDark,
    surfaceContainerHighest = Dw.SurfaceDark,
)

@Composable
fun DisasterWatchTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    ProvideDisasterWatchColors(darkTheme = darkTheme) {
        MaterialTheme(
            colorScheme = if (darkTheme) darkScheme() else lightScheme(),
            typography = DwTypography,
            content = content,
        )
    }
}
