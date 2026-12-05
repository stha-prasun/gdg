package com.gdg.disasterwatch.data

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DisasterFeedTest {
    private val today: LocalDate = LocalDate.now(ZoneOffset.UTC)

    private fun disaster(
        id: String,
        country: Country,
        severity: Severity,
        sentHoursAgo: Long,
        eventDate: LocalDate? = today,
    ) = Disaster(
        id = id,
        title = "Title $id",
        type = "flood",
        country = country,
        location = "Somewhere",
        eventDate = eventDate,
        summary = "Summary",
        sources = emptyList(),
        urgency = Urgency(severity),
        sentAt = Instant.now().minusSeconds(sentHoursAgo * 3600),
        verification = null,
    )

    private val feed = listOf(
        disaster(id = "a", country = Country.India, severity = Severity.Moderate, sentHoursAgo = 1),
        disaster(id = "b", country = Country.Nepal, severity = Severity.Critical, sentHoursAgo = 50),
        disaster(id = "c", country = Country.Nepal, severity = Severity.Critical, sentHoursAgo = 2),
        disaster(id = "d", country = Country.China, severity = Severity.High, sentHoursAgo = 8),
    )

    @Test
    fun `all filter keeps every dispatch`() {
        assertEquals(4, feedFor(feed, CountryFilter.All).size)
    }

    @Test
    fun `country filter keeps only that country`() {
        val nepal = feedFor(feed, CountryFilter.Nepal)
        assertEquals(listOf("c", "b"), nepal.map { it.id })
    }

    @Test
    fun `worst severity sorts first`() {
        val ids = feedFor(feed, CountryFilter.All).map { it.id }
        assertEquals(listOf("c", "b", "d", "a"), ids)
    }

    @Test
    fun `same severity falls back to most recently sent`() {
        val ids = feedFor(feed, CountryFilter.Nepal).map { it.id }
        assertEquals(listOf("c", "b"), ids)
    }

    @Test
    fun `counts cover every chip including all`() {
        assertEquals(
            mapOf(
                CountryFilter.All to 4,
                CountryFilter.Nepal to 2,
                CountryFilter.India to 1,
                CountryFilter.China to 1,
            ),
            feedCounts(feed),
        )
    }
}

class DisasterFormatTest {
    private val today: LocalDate = LocalDate.now(ZoneOffset.UTC)

    @Test
    fun `relative labels cover today, yesterday and older`() {
        assertEquals("Today", relativeDayLabel(today))
        assertEquals("Yesterday", relativeDayLabel(today.minusDays(1)))
        assertEquals("4 days ago", relativeDayLabel(today.minusDays(4)))
    }

    @Test
    fun `unconfirmed date has no label and no long date`() {
        assertNull(relativeDayLabel(null))
        assertNull(longDate(null))
        assertNull(ageDays(null))
    }

    @Test
    fun `long date renders the day and month in english`() {
        val formatted = longDate(LocalDate.of(2026, 12, 1), Locale.UK)!!
        assertEquals("1 December 2026", formatted)
    }

    @Test
    fun `type label underscores become title cased words`() {
        assertEquals("Glacial Lake Outburst", typeLabel("glacial_lake_outburst"))
        assertEquals("Earthquake", typeLabel("earthquake"))
    }
}
