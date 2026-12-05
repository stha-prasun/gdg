package com.gdg.disasterwatch.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.gdg.disasterwatch.R
import com.gdg.disasterwatch.data.Source
import com.gdg.disasterwatch.ui.theme.LocalDisasterWatchColors

@Composable
fun SourceRow(
    source: Source,
    onOpenUrl: (String) -> Unit,
    modifier: Modifier = Modifier,
    showSnippet: Boolean = false,
) {
    val colors = LocalDisasterWatchColors.current

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clickable(role = Role.Button) { onOpenUrl(source.url) }
            .heightIn(min = 48.dp)
            .padding(vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = source.title?.takeIf { it.isNotBlank() } ?: source.domain,
                style = MaterialTheme.typography.bodySmall.copy(
                    fontWeight = androidx.compose.ui.text.font.FontWeight.Medium,
                ),
                color = colors.ink,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier
                    .weight(1f)
                    .padding(end = 12.dp),
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    text = source.domain,
                    style = MaterialTheme.typography.labelMedium,
                    color = colors.muted,
                    maxLines = 1,
                )
                Icon(
                    painter = painterResource(R.drawable.ic_arrow_up_right),
                    contentDescription = "Open ${source.domain}",
                    tint = colors.accent,
                    modifier = Modifier.size(14.dp),
                )
            }
        }
        if (showSnippet && !source.snippet.isNullOrBlank()) {
            Text(
                text = source.snippet,
                style = MaterialTheme.typography.bodySmall,
                color = colors.muted,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}
