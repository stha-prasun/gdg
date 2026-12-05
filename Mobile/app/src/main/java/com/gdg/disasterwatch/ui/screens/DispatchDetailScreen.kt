package com.gdg.disasterwatch.ui.screens

import android.content.ActivityNotFoundException
import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.gdg.disasterwatch.R
import com.gdg.disasterwatch.data.Disaster
import com.gdg.disasterwatch.data.longDate
import com.gdg.disasterwatch.data.relativeDayLabel
import com.gdg.disasterwatch.data.typeLabel
import com.gdg.disasterwatch.ui.components.SourceRow
import com.gdg.disasterwatch.ui.components.UrgencyBars
import com.gdg.disasterwatch.ui.theme.DisplayFont
import com.gdg.disasterwatch.ui.theme.LocalDisasterWatchColors
import kotlin.math.roundToInt

@Composable
fun DispatchDetailScreen(
    disaster: Disaster,
    onBack: () -> Unit,
    onOpenUrl: (String) -> Unit,
    onError: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalDisasterWatchColors.current
    val context = LocalContext.current

    BackHandler(onBack = onBack)

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(colors.paper),
    ) {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            color = colors.surface,
        ) {
            Column {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    TextButton(
                        onClick = onBack,
                        modifier = Modifier.padding(end = 8.dp),
                    ) {
                        Icon(
                            painter = painterResource(R.drawable.ic_arrow_left),
                            contentDescription = null,
                            tint = colors.accent,
                            modifier = Modifier.size(18.dp),
                        )
                        Text(
                            text = "Back to feed",
                            style = MaterialTheme.typography.labelLarge,
                            color = colors.ink,
                            modifier = Modifier.padding(start = 6.dp),
                        )
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        UrgencyBars(level = disaster.urgency.level)
                        IconButton(
                            onClick = {
                                val firstLink = disaster.sources.firstOrNull()?.url
                                val body = buildString {
                                    append(disaster.title)
                                    append("\n")
                                    append("${disaster.location}, ${disaster.country.apiValue}")
                                    append("\n\n")
                                    append(disaster.summary)
                                    if (!firstLink.isNullOrBlank()) {
                                        append("\n\nSource: ")
                                        append(firstLink)
                                    }
                                }
                                val intent = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_SUBJECT, disaster.title)
                                    putExtra(Intent.EXTRA_TEXT, body)
                                }
                                // A device with no share target throws here; surface it
                                // rather than crashing the dispatch the reader is on.
                                try {
                                    context.startActivity(
                                        Intent.createChooser(intent, "Share verified dispatch"),
                                    )
                                } catch (_: ActivityNotFoundException) {
                                    onError("No app available to share this dispatch.")
                                } catch (_: Exception) {
                                    onError("Could not share this dispatch.")
                                }
                            },
                            modifier = Modifier.size(48.dp),
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_share),
                                contentDescription = "Share dispatch",
                                tint = colors.ink,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                    }
                }
                HorizontalDivider(thickness = 1.dp, color = colors.line)
            }
        }

        Box(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.TopCenter,
        ) {
            Column(
                modifier = Modifier
                    .widthIn(max = 720.dp)
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp, vertical = 24.dp)
                    .navigationBarsPadding(),
            ) {
                val rel = relativeDayLabel(disaster.eventDate)?.lowercase()
                val typeLine = buildString {
                    append(typeLabel(disaster.type))
                    if (rel != null) {
                        append(" · ")
                        append(rel)
                    }
                }
                Text(
                    text = typeLine,
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.muted,
                )

                Text(
                    text = disaster.title,
                    style = MaterialTheme.typography.headlineMedium,
                    color = colors.ink,
                    modifier = Modifier
                        .padding(top = 8.dp)
                        .semantics { heading() },
                )

                HorizontalDivider(
                    thickness = 1.dp,
                    color = colors.line,
                    modifier = Modifier.padding(top = 18.dp),
                )

                Column(
                    modifier = Modifier.padding(vertical = 14.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    MetadataRow(
                        label = "Where",
                        value = "${disaster.location}, ${disaster.country.apiValue}",
                        leadingIconRes = R.drawable.ic_map_pin,
                    )
                    MetadataRow(
                        label = "Happened",
                        value = longDate(disaster.eventDate) ?: "Date unconfirmed",
                    )
                    val confidence = disaster.verification?.confidence
                    if (confidence != null) {
                        MetadataRow(
                            label = "Verified",
                            value = "${(confidence * 100).roundToInt()}% confidence",
                        )
                    }
                }

                HorizontalDivider(thickness = 1.dp, color = colors.line)

                Text(
                    text = disaster.summary,
                    style = MaterialTheme.typography.bodyLarge,
                    color = colors.ink,
                    modifier = Modifier.padding(top = 20.dp),
                )

                Spacer(modifier = Modifier.height(26.dp))

                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    color = colors.surface,
                    border = BorderStroke(1.dp, colors.line),
                ) {
                    Column(modifier = Modifier.padding(20.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_shield_check),
                                contentDescription = null,
                                tint = colors.accent,
                                modifier = Modifier.size(18.dp),
                            )
                            Text(
                                text = "Verification & sources",
                                fontFamily = DisplayFont,
                                fontWeight = FontWeight.Bold,
                                style = MaterialTheme.typography.titleSmall,
                                color = colors.ink,
                                modifier = Modifier.semantics { heading() },
                            )
                        }

                        val reasoning = disaster.verification?.reasoning?.takeIf { it.isNotBlank() }
                            ?: "Checked against ${disaster.sources.size} independent news ${
                                if (disaster.sources.size == 1) "source" else "sources"
                            }."
                        Text(
                            text = reasoning,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.muted,
                            modifier = Modifier.padding(top = 8.dp),
                        )

                        if (disaster.sources.isNotEmpty()) {
                            Spacer(modifier = Modifier.height(14.dp))
                            HorizontalDivider(thickness = 1.dp, color = colors.line)
                            disaster.sources.forEach { source ->
                                SourceRow(
                                    source = source,
                                    onOpenUrl = onOpenUrl,
                                    showSnippet = true,
                                )
                                HorizontalDivider(thickness = 1.dp, color = colors.line)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MetadataRow(
    label: String,
    value: String,
    leadingIconRes: Int? = null,
) {
    val colors = LocalDisasterWatchColors.current

    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            color = colors.muted,
            modifier = Modifier.padding(end = 16.dp),
        )
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            if (leadingIconRes != null) {
                Icon(
                    painter = painterResource(leadingIconRes),
                    contentDescription = null,
                    tint = colors.accent,
                    modifier = Modifier.size(15.dp),
                )
            }
            Text(
                text = value,
                style = MaterialTheme.typography.bodySmall.copy(
                    fontWeight = FontWeight.Medium,
                    fontFeatureSettings = "tnum",
                ),
                color = colors.ink,
            )
        }
    }
}
