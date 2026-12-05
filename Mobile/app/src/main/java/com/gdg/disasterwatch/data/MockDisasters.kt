package com.gdg.disasterwatch.data

import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/**
 * Stand-in for the public feed while the backend is not wired up.
 *
 * Content is ported from `Frontend/src/lib/data.ts` (`CITIZEN_EVENTS`).
 *
 * Dates default to offsets from today so the demo never ages into "3 weeks ago".
 * Set [USE_RELATIVE_DATES] to false to pin the original literal values instead —
 * `sentAt` then counts back from [ABSOLUTE_NOW] rather than from the real clock.
 */
private const val USE_RELATIVE_DATES = true

/** Stand-in for the moment the original mock data was authored. */
private val ABSOLUTE_NOW: Instant = Instant.parse("2026-12-05T09:12:00Z")

private fun eventDate(daysAgo: Int, absolute: LocalDate): LocalDate =
    if (USE_RELATIVE_DATES) {
        LocalDate.now(ZoneOffset.UTC).minusDays(daysAgo.toLong())
    } else {
        absolute
    }

private fun sentAt(hoursAgo: Long): Instant =
    if (USE_RELATIVE_DATES) {
        Instant.now().minus(Duration.ofHours(hoursAgo))
    } else {
        ABSOLUTE_NOW.minus(Duration.ofHours(hoursAgo))
    }

object MockDisasters {
    val all: List<Disaster> = listOf(
        Disaster(
            id = "0b6f1c1e-6c9a-4a2f-9d0e-8a3f2c7d5e11",
            title = "Landslide buries village in Sichuan",
            type = "landslide",
            country = Country.China,
            location = "Aba Prefecture, Sichuan",
            eventDate = eventDate(daysAgo = 4, absolute = LocalDate.of(2026, 12, 1)),
            summary = "A landslide after days of rain buried part of a mountain village. " +
                "More than 100 people are dead or missing. Rescue efforts continue.",
            sources = listOf(
                Source(url = "https://english.news.cn", domain = "xinhuanet.com", title = "Xinhua"),
                Source(url = "https://www.scmp.com", domain = "scmp.com", title = "SCMP"),
                Source(url = "https://www.bbc.com", domain = "bbc.com", title = "BBC"),
            ),
            urgency = Urgency(Severity.Critical),
            sentAt = sentAt(20),
            verification = Verification(confidence = 0.9, reasoning = "Multiple trusted outlets agree."),
        ),
        Disaster(
            id = "7c2a9e4b-1f58-4d3b-8a61-2e9b4c0d7f33",
            title = "Magnitude 6.8 earthquake in Sindhupalchok",
            type = "earthquake",
            country = Country.Nepal,
            location = "Sindhupalchok",
            eventDate = eventDate(daysAgo = 2, absolute = LocalDate.of(2026, 12, 3)),
            summary = "A magnitude 6.8 earthquake struck Sindhupalchok district. At least " +
                "14 people have died and several buildings collapsed. Rescue teams are " +
                "on site and aftershocks continue.",
            sources = listOf(
                Source(
                    url = "https://kathmandupost.com",
                    domain = "kathmandupost.com",
                    title = "Kathmandu Post",
                ),
                Source(url = "https://www.reuters.com", domain = "reuters.com", title = "Reuters"),
                Source(
                    url = "https://earthquake.usgs.gov",
                    domain = "earthquake.usgs.gov",
                    title = "USGS",
                ),
            ),
            urgency = Urgency(Severity.High),
            sentAt = sentAt(46),
            verification = Verification(confidence = 0.85, reasoning = "Two outlets agree."),
        ),
        Disaster(
            id = "e5d80b3a-9c47-4f16-b2a5-6d1e8f30a9c2",
            title = "Brahmaputra floods displace thousands in Assam",
            type = "flood",
            country = Country.India,
            location = "Dibrugarh, Assam",
            eventDate = eventDate(daysAgo = 3, absolute = LocalDate.of(2026, 12, 2)),
            summary = "Heavy rain pushed the Brahmaputra over its banks in Dibrugarh. More " +
                "than 20,000 people have moved to relief camps. No deaths are confirmed.",
            sources = listOf(
                Source(url = "https://www.thehindu.com", domain = "thehindu.com", title = "The Hindu"),
                Source(url = "https://www.ndtv.com", domain = "ndtv.com", title = "NDTV"),
            ),
            urgency = Urgency(Severity.Moderate),
            sentAt = sentAt(68),
            verification = Verification(confidence = 0.8, reasoning = "Two outlets report same event."),
        ),
    )
}
