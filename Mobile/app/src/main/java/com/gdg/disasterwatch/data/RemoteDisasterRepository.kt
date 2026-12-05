package com.gdg.disasterwatch.data

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Live repository backed by `GET /api/v1/disasters` and `POST /api/v1/subscribers`.
 *
 * When the initial fetch fails (e.g. running offline or without a local backend),
 * falls back to [fallbackDisasters] and surfaces [FeedStatus.SampleFallback] so the
 * reader still sees the UI and can retry at any time.
 */
class RemoteDisasterRepository(
    private val api: DisasterApi,
    private val fallbackDisasters: List<Disaster> = MockDisasters.all,
) : DisasterRepository, SubscribeRepository {

    private val _disasters = MutableStateFlow<List<Disaster>>(emptyList())
    override val disasters: StateFlow<List<Disaster>> = _disasters.asStateFlow()

    private val _status = MutableStateFlow<FeedStatus>(FeedStatus.Idle)
    override val status: StateFlow<FeedStatus> = _status.asStateFlow()

    private var hasLiveData = false

    override suspend fun refresh() {
        _status.value = FeedStatus.Refreshing
        try {
            val fresh = api.fetchPublicDisasters(CountryFilter.All, limit = 50)
            hasLiveData = true
            _disasters.value = fresh
            _status.value = FeedStatus.Live
        } catch (ex: Exception) {
            val reason = ex.message?.takeIf { it.isNotBlank() } ?: "Could not reach server"
            if (!hasLiveData) {
                _disasters.value = fallbackDisasters
                _status.value = FeedStatus.SampleFallback(reason)
            } else {
                _status.value = FeedStatus.RefreshError(reason)
            }
        }
    }

    override suspend fun subscribe(email: String): SubscribeOutcome =
        api.subscribe(email.trim())
}
