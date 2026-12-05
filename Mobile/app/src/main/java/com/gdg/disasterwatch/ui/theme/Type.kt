@file:OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)

package com.gdg.disasterwatch.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.gdg.disasterwatch.R

/**
 * Bundled variable fonts (OFL, see `Mobile/licenses/`).
 *
 * Both families ship as a single variable file, so each weight must be requested
 * explicitly through [FontVariation.Settings] — otherwise every weight renders at
 * the file's default instance and Compose only synthesises a faux bold.
 */
val DisplayFont: FontFamily = FontFamily(
    variableWeight(R.font.bricolage_grotesque, FontWeight.Medium),
    variableWeight(R.font.bricolage_grotesque, FontWeight.SemiBold),
    variableWeight(R.font.bricolage_grotesque, FontWeight.Bold),
)

val BodyFont: FontFamily = FontFamily(
    variableWeight(R.font.ibm_plex_sans, FontWeight.Normal),
    variableWeight(R.font.ibm_plex_sans, FontWeight.Medium),
    variableWeight(R.font.ibm_plex_sans, FontWeight.SemiBold),
)

private fun variableWeight(resId: Int, weight: FontWeight): Font =
    Font(
        resId = resId,
        weight = weight,
        style = FontStyle.Normal,
        variationSettings = FontVariation.Settings(weight, FontStyle.Normal),
    )

/**
 * Type scale ported from the web (`font-display` headings, `font-sans` body).
 *
 * Letter spacing is expressed in `em` so it tracks CSS `tracking-*` values exactly
 * regardless of the resolved size.
 */
val DwTypography = Typography(
    // H1 — `text-[2rem] sm:text-[2.6rem] lg:text-[3.1rem]`, leading 1.08, tracking -0.025em
    displayLarge = TextStyle(
        fontFamily = DisplayFont,
        fontWeight = FontWeight.Bold,
        fontSize = 49.sp,
        lineHeight = 53.sp,
        letterSpacing = (-0.025).em,
    ),
    displayMedium = TextStyle(
        fontFamily = DisplayFont,
        fontWeight = FontWeight.Bold,
        fontSize = 42.sp,
        lineHeight = 45.sp,
        letterSpacing = (-0.025).em,
    ),
    displaySmall = TextStyle(
        fontFamily = DisplayFont,
        fontWeight = FontWeight.Bold,
        fontSize = 34.sp,
        lineHeight = 37.sp,
        letterSpacing = (-0.025).em,
    ),
    headlineLarge = TextStyle(
        fontFamily = DisplayFont,
        fontWeight = FontWeight.Bold,
        fontSize = 32.sp,
        lineHeight = 35.sp,
        letterSpacing = (-0.025).em,
    ),
    headlineMedium = TextStyle(
        fontFamily = DisplayFont,
        fontWeight = FontWeight.Bold,
        fontSize = 26.sp,
        lineHeight = 30.sp,
        letterSpacing = (-0.02).em,
    ),
    headlineSmall = TextStyle(
        fontFamily = DisplayFont,
        fontWeight = FontWeight.Bold,
        fontSize = 22.sp,
        lineHeight = 26.sp,
        letterSpacing = (-0.015).em,
    ),
    // Lead story title — `text-2xl`, leading 1.12, tracking -0.02em
    titleLarge = TextStyle(
        fontFamily = DisplayFont,
        fontWeight = FontWeight.Bold,
        fontSize = 24.sp,
        lineHeight = 27.sp,
        letterSpacing = (-0.02).em,
    ),
    // Section heading — `text-2xl`, tracking -0.015em
    titleMedium = TextStyle(
        fontFamily = DisplayFont,
        fontWeight = FontWeight.Bold,
        fontSize = 24.sp,
        lineHeight = 30.sp,
        letterSpacing = (-0.015).em,
    ),
    // Dispatch title — `text-xl`, leading-snug, tracking -0.01em
    titleSmall = TextStyle(
        fontFamily = DisplayFont,
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
        lineHeight = 27.sp,
        letterSpacing = (-0.01).em,
    ),
    // `text-base` / leading-relaxed (1.625)
    bodyLarge = TextStyle(
        fontFamily = BodyFont,
        fontWeight = FontWeight.Normal,
        fontSize = 16.sp,
        lineHeight = 26.sp,
        letterSpacing = 0.sp,
    ),
    // `text-[15px]`
    bodyMedium = TextStyle(
        fontFamily = BodyFont,
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 24.sp,
        letterSpacing = 0.sp,
    ),
    // `text-sm`
    bodySmall = TextStyle(
        fontFamily = BodyFont,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 23.sp,
        letterSpacing = 0.sp,
    ),
    // `text-sm font-medium`
    labelLarge = TextStyle(
        fontFamily = BodyFont,
        fontWeight = FontWeight.Medium,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        letterSpacing = 0.sp,
    ),
    // `text-xs font-medium`
    labelMedium = TextStyle(
        fontFamily = BodyFont,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        letterSpacing = 0.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = BodyFont,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
        lineHeight = 14.sp,
        letterSpacing = 0.sp,
    ),
)
