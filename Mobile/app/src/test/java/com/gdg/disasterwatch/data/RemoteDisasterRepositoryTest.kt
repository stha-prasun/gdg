package com.gdg.disasterwatch.data

import java.io.IOException
import java.time.Instant
import java.time.LocalDate
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RemoteDisasterRepositoryTest {
    private fun disaster(id: String) = Disaster(
        id = id,
        title = "Title $id",
        type = "flood",
        country = Country.Nepal,
        location = "Somewhere",
        eventDate = LocalDate.of(2026, 12, 1),
        summary = "Summary",
        sources = emptyList(),
        urgency = Urgency(Severity.High),
        sentAt = Instant.parse("2026-12-05T04:12:00Z"),
        verification = null,
    )

    private class FakeApi : DisasterApi {
        var nextResult: Result<List<Disaster>> = Result.success(emptyList())
        var requestedLimit: Int? = null
        var requestedCountry: CountryFilter? = null
        var subscribedEmail: String? = null

        override suspend fun fetchPublicDisasters(
            country: CountryFilter,
            limit: Int,
        ): List<Disaster> {
            requestedCountry = country
            requestedLimit = limit
            return nextResult.getOrThrow()
        }

        override suspend fun subscribe(email: String): SubscribeOutcome {
            subscribedEmail = email
            return SubscribeOutcome.Success("Check your inbox")
        }
    }

    private val fallback = listOf(disaster("sample"))

    @Test
    fun `first load failure falls back to sample dispatches`() = runBlocking {
        val api = FakeApi().apply { nextResult = Result.failure(IOException("offline")) }
        val repository = RemoteDisasterRepository(api, fallback)

        repository.refresh()

        assertEquals(fallback, repository.disasters.value)
        val status = repository.status.value
        assertTrue(status is FeedStatus.SampleFallback)
        assertEquals("offline", (status as FeedStatus.SampleFallback).reason)
        assertEquals(CountryFilter.All, api.requestedCountry)
        assertEquals(50, api.requestedLimit)
    }

    @Test
    fun `successful load replaces the fallback and reports live`() = runBlocking {
        val api = FakeApi().apply { nextResult = Result.success(listOf(disaster("live"))) }
        val repository = RemoteDisasterRepository(api, fallback)

        repository.refresh()

        assertEquals(listOf("live"), repository.disasters.value.map { it.id })
        assertEquals(FeedStatus.Live, repository.status.value)
    }

    @Test
    fun `failure after live data keeps the last good feed`() = runBlocking {
        val api = FakeApi().apply { nextResult = Result.success(listOf(disaster("live"))) }
        val repository = RemoteDisasterRepository(api, fallback)
        repository.refresh()

        api.nextResult = Result.failure(IOException("timeout"))
        repository.refresh()

        assertEquals(listOf("live"), repository.disasters.value.map { it.id })
        assertTrue(repository.status.value is FeedStatus.RefreshError)
    }

    @Test
    fun `blank failure reason is replaced with a readable one`() = runBlocking {
        val api = FakeApi().apply { nextResult = Result.failure(IOException()) }
        val repository = RemoteDisasterRepository(api, fallback)

        repository.refresh()

        val status = repository.status.value as FeedStatus.SampleFallback
        assertEquals("Could not reach server", status.reason)
    }

    @Test
    fun `subscribe trims the address before hitting the API`() = runBlocking {
        val api = FakeApi()
        val repository = RemoteDisasterRepository(api, fallback)

        val outcome = repository.subscribe("  citizen@example.org  ")

        assertEquals("citizen@example.org", api.subscribedEmail)
        assertTrue(outcome is SubscribeOutcome.Success)
    }
}
