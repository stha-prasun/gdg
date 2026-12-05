package com.gdg.disasterwatch.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.gdg.disasterwatch.data.Severity
import com.gdg.disasterwatch.ui.theme.LocalDisasterWatchColors

private fun Severity.label(): String = when (this) {
    Severity.Moderate -> "Moderate"
    Severity.High -> "High"
    Severity.Critical -> "Critical"
}

/**
 * Three-bar severity meter — ported from `Frontend/src/components/UrgencyScale.tsx`.
 *
 * Colour alone never carries the meaning: the text label is always present, so the
 * meter survives greyscale and screen readers.
 */
@Composable
fun UrgencyBars(level: Severity, modifier: Modifier = Modifier) {
    val colors = LocalDisasterWatchColors.current
    val severityColor = colors.severity(level)
    val label = level.label()

    Row(
        modifier = modifier.semantics { contentDescription = "Severity $label" },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            repeat(3) { index ->
                Box(
                    modifier = Modifier
                        .width(28.dp)
                        .height(8.dp)
                        .clip(RoundedCornerShape(2.dp))
                        .background(if (index <= level.ordinal) severityColor else colors.line),
                )
            }
        }
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.SemiBold,
            color = severityColor,
        )
    }
}
