package com.gdg.disasterwatch.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.gdg.disasterwatch.R
import com.gdg.disasterwatch.data.CountryFilter
import com.gdg.disasterwatch.data.Disaster
import com.gdg.disasterwatch.data.FeedStatus
import com.gdg.disasterwatch.data.longDate
import com.gdg.disasterwatch.data.relativeDayLabel
import com.gdg.disasterwatch.data.typeLabel
import com.gdg.disasterwatch.ui.CitizenUiState
import com.gdg.disasterwatch.ui.SubscribeUiState
import com.gdg.disasterwatch.ui.components.DwTopBar
import com.gdg.disasterwatch.ui.components.SourceRow
import com.gdg.disasterwatch.ui.components.UrgencyBars
import com.gdg.disasterwatch.ui.theme.DisplayFont
import com.gdg.disasterwatch.ui.theme.LocalDisasterWatchColors
import kotlin.math.roundToInt
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CitizenFeedScreen(
    uiState: CitizenUiState,
    darkTheme: Boolean,
    onToggleTheme: () -> Unit,
    onSelectCountry: (CountryFilter) -> Unit,
    onOpenDetail: (String) -> Unit,
    onOpenUrl: (String) -> Unit,
    onRefresh: () -> Unit,
    onEmailChange: (String) -> Unit,
    onSubscribeSubmit: () -> Unit,
    modifier: Modifier = Modifier,
    listState: LazyListState = rememberLazyListState(),
) {
    val colors = LocalDisasterWatchColors.current
    val scope = rememberCoroutineScope()

    val subscribeSectionIndex = buildSubscribeItemIndex(uiState)

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(colors.paper),
    ) {
        DwTopBar(
            darkTheme = darkTheme,
            onToggleTheme = onToggleTheme,
            onEmailAlertsClick = {
                scope.launch {
                    listState.animateScrollToItem(subscribeSectionIndex)
                }
            },
        )

        PullToRefreshBox(
            isRefreshing = uiState.isRefreshing,
            onRefresh = onRefresh,
            modifier = Modifier
                .fillMaxSize()
                .imePadding(),
        ) {
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.TopCenter,
            ) {
                LazyColumn(
                    state = listState,
                    modifier = Modifier
                        .widthIn(max = 720.dp)
                        .fillMaxSize(),
                    contentPadding = PaddingValues(
                        start = 20.dp,
                        end = 20.dp,
                        top = 24.dp,
                        bottom = 36.dp,
                    ),
                ) {
                    item(key = "hero") {
                        FeedHeroSection(
                            countryFilter = uiState.countryFilter,
                            counts = uiState.counts,
                            onSelectCountry = onSelectCountry,
                        )
                    }

                    if (uiState.feedStatus is FeedStatus.SampleFallback ||
                        uiState.feedStatus is FeedStatus.RefreshError
                    ) {
                        item(key = "status-banner") {
                            FeedStatusBanner(
                                status = uiState.feedStatus,
                                onRetry = onRefresh,
                                modifier = Modifier.padding(top = 16.dp),
                            )
                        }
                    }

                    when {
                        uiState.isRefreshing && uiState.lead == null -> {
                            item(key = "loading-skeleton") {
                                FeedLoadingSkeleton(modifier = Modifier.padding(top = 20.dp))
                            }
                        }

                        uiState.lead != null -> {
                            item(key = "lead-${uiState.lead.id}") {
                                LeadDisasterCard(
                                    disaster = uiState.lead,
                                    onClick = { onOpenDetail(uiState.lead.id) },
                                    onOpenUrl = onOpenUrl,
                                    modifier = Modifier.padding(top = 22.dp),
                                )
                            }

                            if (uiState.earlier.isNotEmpty()) {
                                item(key = "earlier-header") {
                                    EarlierSectionHeader(
                                        count = uiState.earlier.size,
                                        modifier = Modifier.padding(top = 34.dp, bottom = 8.dp),
                                    )
                                }

                                items(
                                    items = uiState.earlier,
                                    key = { "earlier-${it.id}" },
                                ) { disaster ->
                                    EarlierDisasterRow(
                                        disaster = disaster,
                                        onClick = { onOpenDetail(disaster.id) },
                                    )
                                    HorizontalDivider(thickness = 1.dp, color = colors.line)
                                }
                            }
                        }

                        else -> {
                            item(key = "empty-feed") {
                                EmptyFeedCard(
                                    filter = uiState.countryFilter,
                                    onShowAll = { onSelectCountry(CountryFilter.All) },
                                    modifier = Modifier.padding(top = 22.dp),
                                )
                            }
                        }
                    }

                    item(key = "subscribe") {
                        SubscribeCard(
                            emailInput = uiState.emailInput,
                            subscribeState = uiState.subscribeState,
                            onEmailChange = onEmailChange,
                            onSubmit = onSubscribeSubmit,
                            modifier = Modifier
                                .padding(top = 34.dp)
                                .navigationBarsPadding(),
                        )
                    }

                    item(key = "footer") {
                        EditorialFooter(
                            modifier = Modifier.padding(top = 24.dp),
                        )
                    }
                }
            }
        }
    }
}

private fun buildSubscribeItemIndex(uiState: CitizenUiState): Int {
    var index = 1 // hero
    if (uiState.feedStatus is FeedStatus.SampleFallback ||
        uiState.feedStatus is FeedStatus.RefreshError
    ) {
        index += 1
    }
    if (uiState.isRefreshing && uiState.lead == null) {
        index += 1
    } else if (uiState.lead != null) {
        index += 1 // lead
        if (uiState.earlier.isNotEmpty()) {
            index += 1 + uiState.earlier.size
        }
    } else {
        index += 1 // empty
    }
    return index
}

@Composable
private fun FeedHeroSection(
    countryFilter: CountryFilter,
    counts: Map<CountryFilter, Int>,
    onSelectCountry: (CountryFilter) -> Unit,
) {
    val colors = LocalDisasterWatchColors.current

    Column {
        Text(
            text = "What’s happening in Nepal, India and China",
            style = MaterialTheme.typography.headlineLarge,
            color = colors.ink,
            modifier = Modifier.semantics { heading() },
        )
        Text(
            text = "Recent landslides, earthquakes, and floods checked against more than one " +
                "independent news source. These are the same verified dispatches sent by email.",
            style = MaterialTheme.typography.bodyLarge,
            color = colors.muted,
            modifier = Modifier.padding(top = 10.dp),
        )

        LazyRow(
            modifier = Modifier.padding(top = 18.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(CountryFilter.entries) { filter ->
                val active = countryFilter == filter
                val count = counts[filter] ?: 0
                CountryFilterPill(
                    label = if (filter == CountryFilter.All) "All countries" else filter.apiValue,
                    count = count,
                    selected = active,
                    onClick = { onSelectCountry(filter) },
                )
            }
        }

        HorizontalDivider(
            thickness = 1.dp,
            color = colors.line,
            modifier = Modifier.padding(top = 14.dp),
        )
    }
}

@Composable
private fun CountryFilterPill(
    label: String,
    count: Int,
    selected: Boolean,
    onClick: () -> Unit,
) {
    val colors = LocalDisasterWatchColors.current
    val bg = if (selected) colors.accent else colors.surface
    val border = if (selected) colors.accent else colors.line
    val labelColor = if (selected) colors.accentInk else colors.muted
    val countColor = if (selected) colors.accentInk.copy(alpha = 0.85f) else colors.muted

    Box(
        modifier = Modifier
            .heightIn(min = 48.dp)
            .semantics { this.selected = selected }
            .clickable(role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Row(
            modifier = Modifier
                .clip(RoundedCornerShape(50))
                .background(bg)
                .border(1.dp, border, RoundedCornerShape(50))
                .padding(horizontal = 14.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelLarge,
                color = labelColor,
                maxLines = 1,
            )
            Text(
                text = count.toString(),
                style = MaterialTheme.typography.labelMedium.copy(
                    fontFeatureSettings = "tnum",
                ),
                color = countColor,
                maxLines = 1,
            )
        }
    }
}

@Composable
private fun FeedStatusBanner(
    status: FeedStatus,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalDisasterWatchColors.current
    val title = when (status) {
        is FeedStatus.SampleFallback -> "Live feed unreachable — showing sample dispatches"
        is FeedStatus.RefreshError -> "Could not refresh live dispatches (${status.reason})"
        else -> ""
    }

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        color = colors.surface,
        border = BorderStroke(1.dp, colors.line),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = title,
                style = MaterialTheme.typography.bodySmall,
                color = colors.muted,
                modifier = Modifier
                    .weight(1f)
                    .padding(end = 8.dp),
            )
            TextButton(
                onClick = onRetry,
                modifier = Modifier.heightIn(min = 48.dp),
            ) {
                Text(
                    text = "Retry",
                    style = MaterialTheme.typography.labelLarge,
                    color = colors.accent,
                )
            }
        }
    }
}

@Composable
private fun LeadDisasterCard(
    disaster: Disaster,
    onClick: () -> Unit,
    onOpenUrl: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalDisasterWatchColors.current

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .clickable(role = Role.Button, onClick = onClick),
        shape = RoundedCornerShape(14.dp),
        color = colors.surface,
        border = BorderStroke(1.dp, colors.line),
    ) {
        Column {
            Column(modifier = Modifier.padding(20.dp)) {
                Text(
                    text = disaster.title,
                    style = MaterialTheme.typography.titleLarge,
                    color = colors.ink,
                )

                Row(
                    modifier = Modifier.padding(top = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_map_pin),
                        contentDescription = null,
                        tint = colors.accent,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(
                        text = "${disaster.location}, ${disaster.country.apiValue}",
                        style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                        color = colors.ink,
                    )
                }

                val dateText = formatDateLine(disaster)
                if (dateText != null) {
                    Text(
                        text = dateText,
                        style = MaterialTheme.typography.bodySmall.copy(
                            fontFeatureSettings = "tnum",
                        ),
                        color = colors.muted,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }

                HorizontalDivider(
                    thickness = 1.dp,
                    color = colors.line,
                    modifier = Modifier.padding(top = 16.dp),
                )

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    UrgencyBars(level = disaster.urgency.level)
                    Text(
                        text = typeLabel(disaster.type),
                        style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                        color = colors.muted,
                    )
                }

                HorizontalDivider(thickness = 1.dp, color = colors.line)

                Text(
                    text = disaster.summary,
                    style = MaterialTheme.typography.bodyLarge,
                    color = colors.ink,
                    modifier = Modifier.padding(top = 16.dp),
                )
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(colors.paper.copy(alpha = 0.55f)),
            ) {
                HorizontalDivider(thickness = 1.dp, color = colors.line)

                Column(modifier = Modifier.padding(20.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_shield_check),
                                contentDescription = null,
                                tint = colors.accent,
                                modifier = Modifier.size(16.dp),
                            )
                            Text(
                                text = "Source verification",
                                fontFamily = DisplayFont,
                                fontWeight = FontWeight.Bold,
                                style = MaterialTheme.typography.bodyLarge,
                                color = colors.ink,
                            )
                        }

                        val confidence = disaster.verification?.confidence
                        if (confidence != null) {
                            Text(
                                text = "${(confidence * 100).roundToInt()}%",
                                fontFamily = DisplayFont,
                                fontWeight = FontWeight.Bold,
                                style = MaterialTheme.typography.titleLarge.copy(
                                    fontFeatureSettings = "tnum",
                                ),
                                color = colors.accent,
                            )
                        }
                    }

                    val reasoning = disaster.verification?.reasoning?.takeIf { it.isNotBlank() }
                        ?: "Corroborated across ${disaster.sources.size} independent news ${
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
                            SourceRow(source = source, onOpenUrl = onOpenUrl)
                            HorizontalDivider(thickness = 1.dp, color = colors.line)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EarlierSectionHeader(
    count: Int,
    modifier: Modifier = Modifier,
) {
    val colors = LocalDisasterWatchColors.current

    Column(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.Bottom,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = "Earlier verified updates",
                style = MaterialTheme.typography.titleMedium,
                color = colors.ink,
                modifier = Modifier
                    .semantics { heading() }
                    .weight(1f)
                    .padding(end = 12.dp),
            )
            Text(
                text = "$count additional ${if (count == 1) "dispatch" else "dispatches"}",
                style = MaterialTheme.typography.bodySmall.copy(
                    fontFeatureSettings = "tnum",
                ),
                color = colors.muted,
            )
        }
        HorizontalDivider(
            thickness = 1.dp,
            color = colors.line,
            modifier = Modifier.padding(top = 12.dp),
        )
    }
}

@Composable
private fun EarlierDisasterRow(
    disaster: Disaster,
    onClick: () -> Unit,
) {
    val colors = LocalDisasterWatchColors.current

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClick = onClick)
            .padding(vertical = 20.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            UrgencyBars(level = disaster.urgency.level)
            Text(
                text = typeLabel(disaster.type),
                style = MaterialTheme.typography.labelMedium,
                color = colors.muted,
            )
        }

        val dateText = formatDateLine(disaster)
        if (dateText != null) {
            Text(
                text = dateText,
                style = MaterialTheme.typography.labelMedium.copy(
                    fontFeatureSettings = "tnum",
                ),
                color = colors.muted,
                modifier = Modifier.padding(top = 6.dp),
            )
        }

        Text(
            text = disaster.title,
            style = MaterialTheme.typography.titleSmall,
            color = colors.ink,
            modifier = Modifier.padding(top = 10.dp),
        )

        Row(
            modifier = Modifier.padding(top = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(
                painter = painterResource(R.drawable.ic_map_pin),
                contentDescription = null,
                tint = colors.accent,
                modifier = Modifier.size(14.dp),
            )
            Text(
                text = "${disaster.location}, ${disaster.country.apiValue}",
                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                color = colors.muted,
            )
        }

        Text(
            text = disaster.summary,
            style = MaterialTheme.typography.bodyMedium,
            color = colors.ink,
            maxLines = 4,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 10.dp),
        )

        if (disaster.sources.isNotEmpty()) {
            Row(
                modifier = Modifier.padding(top = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_shield_check),
                    contentDescription = null,
                    tint = colors.accent,
                    modifier = Modifier.size(14.dp),
                )
                val sourceList = disaster.sources.joinToString(", ") { src ->
                    src.title?.takeIf { it.isNotBlank() }?.let { "$it (${src.domain})" } ?: src.domain
                }
                Text(
                    text = "Confirmed by $sourceList",
                    style = MaterialTheme.typography.labelMedium,
                    color = colors.muted,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
private fun EmptyFeedCard(
    filter: CountryFilter,
    onShowAll: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalDisasterWatchColors.current

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = colors.surface,
        border = BorderStroke(1.dp, colors.line),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 24.dp, vertical = 32.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = if (filter == CountryFilter.All) {
                    "No verified updates published yet."
                } else {
                    "No updates for ${filter.apiValue} right now."
                },
                style = MaterialTheme.typography.bodyLarge,
                color = colors.muted,
            )
            if (filter != CountryFilter.All) {
                OutlinedButton(
                    onClick = onShowAll,
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, colors.line),
                    modifier = Modifier.heightIn(min = 48.dp),
                ) {
                    Text(
                        text = "Show all countries",
                        style = MaterialTheme.typography.labelLarge,
                        color = colors.ink,
                    )
                }
            }
        }
    }
}

@Composable
private fun FeedLoadingSkeleton(modifier: Modifier = Modifier) {
    val colors = LocalDisasterWatchColors.current

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = colors.surface,
        border = BorderStroke(1.dp, colors.line),
    ) {
        Column(
            modifier = Modifier.padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(0.85f)
                    .height(26.dp)
                    .clip(RoundedCornerShape(6.dp))
                    .background(colors.line.copy(alpha = 0.65f)),
            )
            Box(
                modifier = Modifier
                    .fillMaxWidth(0.5f)
                    .height(16.dp)
                    .clip(RoundedCornerShape(6.dp))
                    .background(colors.line.copy(alpha = 0.5f)),
            )
            HorizontalDivider(color = colors.line)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(64.dp)
                    .clip(RoundedCornerShape(6.dp))
                    .background(colors.line.copy(alpha = 0.45f)),
            )
        }
    }
}

@Composable
private fun SubscribeCard(
    emailInput: String,
    subscribeState: SubscribeUiState,
    onEmailChange: (String) -> Unit,
    onSubmit: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalDisasterWatchColors.current
    val isSubmitting = subscribeState is SubscribeUiState.Submitting
    val focusManager = LocalFocusManager.current
    val submit = {
        // Drop the keyboard first so the result is visible without scrolling.
        focusManager.clearFocus()
        onSubmit()
    }

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = colors.surface,
        border = BorderStroke(1.dp, colors.line),
    ) {
        Column(modifier = Modifier.padding(20.dp)) {
            Text(
                text = "Get verified updates by email",
                style = MaterialTheme.typography.titleMedium,
                color = colors.ink,
                modifier = Modifier.semantics { heading() },
            )
            Text(
                text = "Alerts for Nepal, India and China are dispatched only when multiple " +
                    "independent outlets corroborate an event.",
                style = MaterialTheme.typography.bodySmall,
                color = colors.muted,
                modifier = Modifier.padding(top = 8.dp),
            )

            OutlinedTextField(
                value = emailInput,
                onValueChange = onEmailChange,
                enabled = !isSubmitting,
                singleLine = true,
                label = { Text("Email address") },
                placeholder = { Text("you@example.org") },
                isError = subscribeState is SubscribeUiState.Error,
                keyboardOptions = KeyboardOptions(
                    keyboardType = KeyboardType.Email,
                    imeAction = ImeAction.Send,
                ),
                keyboardActions = KeyboardActions(
                    onSend = { submit() },
                ),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = colors.accent,
                    unfocusedBorderColor = colors.line,
                    focusedContainerColor = colors.paper,
                    unfocusedContainerColor = colors.paper,
                    focusedTextColor = colors.ink,
                    unfocusedTextColor = colors.ink,
                    cursorColor = colors.accent,
                    focusedLabelColor = colors.accent,
                    unfocusedLabelColor = colors.muted,
                    errorBorderColor = colors.critical,
                    errorLabelColor = colors.critical,
                ),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 16.dp),
            )

            // The error sits directly under the field: with the keyboard open this is
            // the only part of the card still on screen.
            if (subscribeState is SubscribeUiState.Error) {
                Text(
                    text = subscribeState.message,
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                    color = colors.critical,
                    modifier = Modifier
                        .padding(top = 8.dp)
                        .semantics { liveRegion = LiveRegionMode.Polite },
                )
            }

            Button(
                onClick = submit,
                enabled = !isSubmitting,
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = colors.accent,
                    contentColor = colors.accentInk,
                    disabledContainerColor = colors.accent.copy(alpha = 0.6f),
                    disabledContentColor = colors.accentInk,
                ),
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp)
                    .heightIn(min = 48.dp),
            ) {
                if (isSubmitting) {
                    CircularProgressIndicator(
                        color = colors.accentInk,
                        strokeWidth = 2.dp,
                        modifier = Modifier.size(18.dp),
                    )
                } else {
                    Icon(
                        painter = painterResource(R.drawable.ic_mail),
                        contentDescription = null,
                        tint = colors.accentInk,
                        modifier = Modifier.size(18.dp),
                    )
                }
                Text(
                    text = if (isSubmitting) "Subscribing..." else "Subscribe",
                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                    modifier = Modifier.padding(start = 8.dp),
                )
            }

            if (subscribeState is SubscribeUiState.Subscribed) {
                Text(
                    text = "${subscribeState.email}: ${subscribeState.message}",
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                    color = colors.accent,
                    modifier = Modifier
                        .padding(top = 12.dp)
                        .semantics { liveRegion = LiveRegionMode.Polite },
                )
            }
        }
    }
}

@Composable
private fun EditorialFooter(modifier: Modifier = Modifier) {
    val colors = LocalDisasterWatchColors.current

    Column(modifier = modifier.fillMaxWidth()) {
        HorizontalDivider(thickness = 1.dp, color = colors.line)
        Text(
            text = "Disaster Watch · Multi-source verified alerts for Nepal, India and China",
            style = MaterialTheme.typography.bodySmall,
            color = colors.muted,
            modifier = Modifier.padding(top = 16.dp),
        )
    }
}

internal fun formatDateLine(disaster: Disaster): String? {
    val date = longDate(disaster.eventDate)
    val rel = relativeDayLabel(disaster.eventDate)
    return when {
        date != null && rel != null -> "$date (${rel.lowercase()})"
        date != null -> date
        rel != null -> rel
        else -> null
    }
}
