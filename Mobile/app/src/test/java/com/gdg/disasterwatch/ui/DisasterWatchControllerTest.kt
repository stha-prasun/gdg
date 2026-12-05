package com.gdg.disasterwatch.ui

import com.gdg.disasterwatch.data.CountryFilter
import com.gdg.disasterwatch.data.Disaster
import com.gdg.disasterwatch.data.DisasterRepository
import com.gdg.disasterwatch.data.FeedStatus
import com.gdg.disasterwatch.data.MockDisasters
import com.gdg.disasterwatch.data.SubscribeOutcome
import com.gdg.disasterwatch.data.SubscribeRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DisasterWatchControllerTest {
    private class FakeFeed(
        private val events: List<Disaster> = MockDisasters.all,
    ) : DisasterRepository {
        override val disasters: StateFlow<List<Disaster>> =
            MutableStateFlow(events).asStateFlow()
        override val status: StateFlow<FeedStatus> =
            MutableStateFlow<FeedStatus>(FeedStatus.Live).asStateFlow()
        var refreshCount = 0

        override suspend fun refresh() {
            refreshCount++
        }
    }

    private class FakeSubscriber(
        private val outcome: SubscribeOutcome = SubscribeOutcome.Success("Check your inbox"),
    ) : SubscribeRepository {
        var lastEmail: String? = null

        override suspend fun subscribe(email: String): SubscribeOutcome {
            lastEmail = email
            return outcome
        }
    }

    private fun controller(
        feed: FakeFeed = FakeFeed(),
        subscriber: FakeSubscriber = FakeSubscriber(),
        initialRefresh: Boolean = false,
    ) = DisasterWatchController(
        disasterRepository = feed,
        subscribeRepository = subscriber,
        scope = CoroutineScope(Dispatchers.Unconfined),
        initialRefresh = initialRefresh,
    )

    @Test
    fun `feed leads with the worst dispatch and counts every country`() {
        val state = controller().uiState.value

        assertEquals("Landslide buries village in Sichuan", state.lead?.title)
        assertEquals(3, state.counts[CountryFilter.All])
        assertEquals(1, state.counts[CountryFilter.Nepal])
        assertEquals(2, state.earlier.size)
    }

    @Test
    fun `selecting a country re-filters the feed`() {
        val controller = controller()

        controller.selectCountry(CountryFilter.Nepal)

        assertEquals(CountryFilter.Nepal, controller.uiState.value.countryFilter)
        assertEquals("Magnitude 6.8 earthquake in Sindhupalchok", controller.uiState.value.lead?.title)
        assertTrue(controller.uiState.value.earlier.isEmpty())
    }

    @Test
    fun `opening and closing a dispatch toggles the detail route`() {
        val controller = controller()
        val id = controller.uiState.value.lead!!.id

        controller.openDetail(id)
        assertEquals(id, controller.uiState.value.selectedDisaster?.id)

        controller.closeDetail()
        assertNull(controller.uiState.value.selectedDisaster)
    }

    @Test
    fun `theme toggle flips the override`() {
        val controller = controller()
        assertNull(controller.uiState.value.darkThemeOverride)

        controller.toggleTheme(currentlyDark = false)
        assertEquals(true, controller.uiState.value.darkThemeOverride)

        controller.toggleTheme(currentlyDark = true)
        assertEquals(false, controller.uiState.value.darkThemeOverride)
    }

    @Test
    fun `invalid address never reaches the API`() {
        val subscriber = FakeSubscriber()
        val controller = controller(subscriber = subscriber)

        controller.updateEmail("not-an-email")
        controller.submitSubscription()

        val state = controller.uiState.value.subscribeState
        assertTrue(state is SubscribeUiState.Error)
        assertEquals("Enter a valid email address.", (state as SubscribeUiState.Error).message)
        assertNull(subscriber.lastEmail)
    }

    @Test
    fun `successful subscribe clears the field and reports success`() = runBlocking {
        val subscriber = FakeSubscriber()
        val controller = controller(subscriber = subscriber)

        controller.updateEmail("  citizen@example.org ")
        controller.submitSubscription()

        assertEquals("citizen@example.org", subscriber.lastEmail)
        assertEquals("", controller.uiState.value.emailInput)
        val state = controller.uiState.value.subscribeState
        assertTrue(state is SubscribeUiState.Subscribed)
        assertEquals("citizen@example.org", (state as SubscribeUiState.Subscribed).email)
    }

    @Test
    fun `rate limited subscribe surfaces the server message`() {
        val subscriber = FakeSubscriber(SubscribeOutcome.RateLimited("Too many attempts"))
        val controller = controller(subscriber = subscriber)

        controller.updateEmail("citizen@example.org")
        controller.submitSubscription()

        val state = controller.uiState.value.subscribeState
        assertTrue(state is SubscribeUiState.Error)
        assertEquals("Too many attempts", (state as SubscribeUiState.Error).message)
    }

    @Test
    fun `refresh runs on init and can be skipped`() {
        val eager = FakeFeed()
        controller(feed = eager, initialRefresh = true)
        assertEquals(1, eager.refreshCount)

        val lazy = FakeFeed()
        controller(feed = lazy, initialRefresh = false)
        assertEquals(0, lazy.refreshCount)
    }
}
