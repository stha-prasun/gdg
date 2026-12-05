package com.gdg.disasterwatch.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.gdg.disasterwatch.ui.theme.Dw
import com.gdg.disasterwatch.ui.theme.LocalDisasterWatchColors

/**
 * The Disaster Watch crest: accent rounded square, mountain silhouette, red sun.
 *
 * Drawn with Canvas rather than a vector drawable because three of its four fills
 * are theme-dependent — a static drawable could not follow dark mode.
 *
 * Decorative by design: the adjacent wordmark carries the accessible name, so this
 * intentionally exposes no semantics.
 */
@Composable
fun CrestMark(modifier: Modifier = Modifier, size: Dp = 28.dp) {
    val colors = LocalDisasterWatchColors.current
    Canvas(modifier = modifier.size(size)) {
        val side = this.size.width
        val scale = side / 28f
        val radius = 6f * scale

        drawRoundRect(
            color = colors.accent,
            cornerRadius = CornerRadius(radius, radius),
        )

        // Mountain: `M5.5 20.5L11.2 11.2L15.4 17.1L18.4 12.8L22.5 20.5H5.5Z`
        val mountain = Path().apply {
            moveTo(5.5f * scale, 20.5f * scale)
            lineTo(11.2f * scale, 11.2f * scale)
            lineTo(15.4f * scale, 17.1f * scale)
            lineTo(18.4f * scale, 12.8f * scale)
            lineTo(22.5f * scale, 20.5f * scale)
            close()
        }
        drawPath(mountain, color = colors.accentInk)

        drawCircle(
            color = Dw.CrestDot,
            radius = 2.3f * scale,
            center = Offset(20.5f * scale, 7.5f * scale),
        )
    }
}
