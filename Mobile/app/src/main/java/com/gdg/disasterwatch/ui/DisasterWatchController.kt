package com.gdg.disasterwatch.ui

import com.gdg.disasterwatch.data.CountryFilter
import com.gdg.disasterwatch.data.Disaster
import com.gdg.disasterwatch.data.DisasterRepository
import com.gdg.disasterwatch.data.FeedStatus
import com.gdg.disasterwatch.data.SubscribeOutcome
import com.gdg.disasterwatch.data.SubscribeRepository
import com.gdg.disasterwatch.data.feedCounts
import com.gdg.disasterwatch.data.feedFor
import java.time.Duration
import java.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

sealed interface SubscribeUiState {
    data object Idle : SubscribeUiState
    data object Submitting : SubscribeUiState
    data class Subscribed(val email: String, val message: String) : SubscribeUiState
    data class Error(val message: String) : SubscribeUiState
}

data class CitizenUiState(
    val countryFilter: CountryFilter = CountryFilter.All,
    val counts: Map<CountryFilter, Int> = emptyMap(),
    val lead: Disaster? = null,
    val earlier: List<Disaster> = emptyList(),
    val selectedDisaster: Disaster? = null,
    val feedStatus: FeedStatus = FeedStatus.Idle,
    val isRefreshing: Boolean = false,
    val darkThemeOverride: Boolean? = null,
    val emailInput: String = "",
    val subscribeState: SubscribeUiState = SubscribeUiState.Idle,
)

private data class LocalUiState(
    val countryFilter: CountryFilter = CountryFilter.All,
    val selectedDisasterId: String? = null,
    val darkThemeOverride: Boolean? = null,
    val emailInput: String = "",
    val subscribeState: SubscribeUiState = SubscribeUiState.Idle,
)

/**
 * Pure Kotlin state holder driving the Citizen feed, detail view, theme toggle,
 * and email alert subscription without Android framework dependencies.
 */
class DisasterWatchController(
    private val disasterRepository: DisasterRepository,
    private val subscribeRepository: SubscribeRepository,
    private val scope: CoroutineScope,
    initialRefresh: Boolean = true,
    private val now: () -> Instant = Instant::now,
    private val staleAfter: Duration = Duration.ofMinutes(5),
) {
    private val localState = MutableStateFlow(LocalUiState())
    private var lastRefreshAt: Instant? = null

    val uiState: StateFlow<CitizenUiState> = combine(
        disasterRepository.disasters,
        disasterRepository.status,
        localState,
    ) { allDisasters, feedStatus, local ->
        val visible = feedFor(allDisasters, local.countryFilter)
        val counts = feedCounts(allDisasters)
        val selected = local.selectedDisasterId?.let { id ->
            allDisasters.firstOrNull { it.id == id }
        }
        CitizenUiState(
            countryFilter = local.countryFilter,
            counts = counts,
            lead = visible.firstOrNull(),
            earlier = if (visible.size > 1) visible.drop(1) else emptyList(),
            selectedDisaster = selected,
            feedStatus = feedStatus,
            isRefreshing = feedStatus is FeedStatus.Refreshing,
            darkThemeOverride = local.darkThemeOverride,
            emailInput = local.emailInput,
            subscribeState = local.subscribeState,
        )
    }.stateIn(
        scope = scope,
        started = SharingStarted.Eagerly,
        initialValue = CitizenUiState(
            counts = feedCounts(disasterRepository.disasters.value),
            lead = feedFor(disasterRepository.disasters.value, CountryFilter.All).firstOrNull(),
            earlier = feedFor(disasterRepository.disasters.value, CountryFilter.All).drop(1),
            feedStatus = disasterRepository.status.value,
        ),
    )

    init {
        if (initialRefresh) {
            refresh()
        }
    }

    fun refresh() {
        lastRefreshAt = now()
        scope.launch {
            disasterRepository.refresh()
        }
    }

    /**
     * Called when the app returns to the foreground: a feed that is already fresh
     * is left alone so a quick task switch does not trigger a spinner.
     */
    fun refreshIfStale() {
        val last = lastRefreshAt ?: return refresh()
        if (Duration.between(last, now()) >= staleAfter) {
            refresh()
        }
    }

    fun selectCountry(filter: CountryFilter) {
        localState.update { it.copy(countryFilter = filter) }
    }

    fun openDetail(disasterId: String) {
        localState.update { it.copy(selectedDisasterId = disasterId) }
    }

    fun closeDetail() {
        localState.update { it.copy(selectedDisasterId = null) }
    }

    fun toggleTheme(currentlyDark: Boolean) {
        localState.update { it.copy(darkThemeOverride = !currentlyDark) }
    }

    fun updateEmail(email: String) {
        localState.update { state ->
            val clearedError = if (state.subscribeState is SubscribeUiState.Error) {
                SubscribeUiState.Idle
            } else {
                state.subscribeState
            }
            state.copy(emailInput = email, subscribeState = clearedError)
        }
    }

    fun submitSubscription() {
        val trimmed = localState.value.emailInput.trim()
        if (!isPlausibleEmail(trimmed)) {
            localState.update {
                it.copy(
                    subscribeState = SubscribeUiState.Error("Enter a valid email address."),
                )
            }
            return
        }
        if (localState.value.subscribeState is SubscribeUiState.Submitting) return

        localState.update { it.copy(subscribeState = SubscribeUiState.Submitting) }
        scope.launch {
            val nextState = when (val outcome = subscribeRepository.subscribe(trimmed)) {
                is SubscribeOutcome.Success -> {
                    localState.update { it.copy(emailInput = "") }
                    SubscribeUiState.Subscribed(email = trimmed, message = outcome.message)
                }
                is SubscribeOutcome.ValidationError -> SubscribeUiState.Error(outcome.message)
                is SubscribeOutcome.RateLimited -> SubscribeUiState.Error(outcome.message)
                is SubscribeOutcome.NetworkError -> SubscribeUiState.Error(outcome.message)
                is SubscribeOutcome.Failure -> SubscribeUiState.Error(outcome.message)
            }
            localState.update { it.copy(subscribeState = nextState) }
        }
    }

    private fun isPlausibleEmail(email: String): Boolean {
        if (email.isEmpty() || email.length > 320 || email.any { it.isWhitespace() }) return false
        val at = email.indexOf('@')
        if (at <= 0 || at != email.lastIndexOf('@')) return false
        val domain = email.substring(at + 1)
        val dot = domain.indexOf('.')
        return dot > 0 && dot < domain.length - 1
    }
}
