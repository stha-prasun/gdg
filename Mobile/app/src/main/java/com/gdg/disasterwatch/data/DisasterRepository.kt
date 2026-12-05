package com.gdg.disasterwatch.data

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

sealed interface FeedStatus {
    data object Idle : FeedStatus
    data object Refreshing : FeedStatus
    data object Live : FeedStatus
    data class SampleFallback(val reason: String) : FeedStatus
    data class RefreshError(val reason: String) : FeedStatus
}

sealed interface SubscribeOutcome {
    data class Success(val message: String) : SubscribeOutcome
    data class ValidationError(val message: String) : SubscribeOutcome
    data class RateLimited(val message: String) : SubscribeOutcome
    data class NetworkError(val message: String) : SubscribeOutcome
    data class Failure(val message: String) : SubscribeOutcome
}

/**
 * The only thing UI code is allowed to depend on for disaster dispatches.
 */
interface DisasterRepository {
    /** Approved dispatches. Ordering is the caller's concern — see `sortedForFeed()`. */
    val disasters: StateFlow<List<Disaster>>

    /** Current sync status of the feed. */
    val status: StateFlow<FeedStatus>

    /** Fetches the latest approved dispatches. */
    suspend fun refresh()
}

interface SubscribeRepository {
    suspend fun subscribe(email: String): SubscribeOutcome
}

class MockDisasterRepository : DisasterRepository, SubscribeRepository {
    override val disasters: StateFlow<List<Disaster>> =
        MutableStateFlow(MockDisasters.all).asStateFlow()

    override val status: StateFlow<FeedStatus> =
        MutableStateFlow<FeedStatus>(FeedStatus.SampleFallback("Preview mode")).asStateFlow()

    override suspend fun refresh() = Unit

    override suspend fun subscribe(email: String): SubscribeOutcome =
        SubscribeOutcome.Success(
            "If the address is valid, a confirmation email has been sent.",
        )
}
