package com.gdg.disasterwatch.data

import java.time.Instant
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Locks the mapper to the payload `DisasterEntity.toPublic()` actually returns, so a
 * backend field rename shows up as a failing test instead of an empty feed.
 */
class DisasterDtoMapperTest {
    private val payload = """
        [
          {
            "id": "0b6f1c1e-6c9a-4a2f-9d0e-8a3f2c7d5e11",
            "title": "Magnitude 6.8 earthquake in Sindhupalchok",
            "type": "earthquake",
            "country": "Nepal",
            "location": "Sindhupalchok",
            "eventDate": "2026-12-03",
            "summary": "Line one.\nLine \"two\".",
            "sources": [
              {
                "url": "https://kathmandupost.com",
                "domain": "kathmandupost.com",
                "title": "Kathmandu Post",
                "snippet": null,
                "published": "2026-12-03T10:00:00Z"
              }
            ],
            "urgency": {
              "level": "critical",
              "model_level": "high",
              "model_score": 0.91,
              "all_scores": { "low": 0.02, "high": 0.31 },
              "overridden": true,
              "override_reasons": ["deaths reported"]
            },
            "sentAt": "2026-12-05T04:12:00.000Z"
          }
        ]
    """.trimIndent()

    @Test
    fun `maps the public disaster payload`() {
        val disasters = DisasterDtoMapper.parseDisasters(payload)

        assertEquals(1, disasters.size)
        val disaster = disasters.single()
        assertEquals("0b6f1c1e-6c9a-4a2f-9d0e-8a3f2c7d5e11", disaster.id)
        assertEquals("Magnitude 6.8 earthquake in Sindhupalchok", disaster.title)
        assertEquals("earthquake", disaster.type)
        assertEquals(Country.Nepal, disaster.country)
        assertEquals("Sindhupalchok", disaster.location)
        assertEquals(LocalDate.of(2026, 12, 3), disaster.eventDate)
        assertEquals("Line one.\nLine \"two\".", disaster.summary)
        assertEquals(Instant.parse("2026-12-05T04:12:00Z"), disaster.sentAt)
        assertEquals(Severity.Critical, disaster.urgency.level)
        assertNull(disaster.verification)
    }

    @Test
    fun `maps sources including the nullable snippet`() {
        val source = DisasterDtoMapper.parseDisasters(payload).single().sources.single()

        assertEquals("kathmandupost.com", source.domain)
        assertEquals("https://kathmandupost.com", source.url)
        assertEquals("Kathmandu Post", source.title)
        assertEquals("2026-12-03T10:00:00Z", source.published)
        assertNull(source.snippet)
    }

    @Test
    fun `unconfirmed date and absent sources stay empty`() {
        val json = """
            [{
              "id": "a",
              "title": "Flood warning",
              "type": "flood",
              "country": "India",
              "location": "Assam",
              "eventDate": null,
              "summary": "Monitoring.",
              "urgency": { "level": "moderate" }
            }]
        """.trimIndent()

        val disaster = DisasterDtoMapper.parseDisasters(json).single()

        assertNull(disaster.eventDate)
        assertTrue(disaster.sources.isEmpty())
        assertNull(disaster.sentAt)
        assertEquals(Severity.Moderate, disaster.urgency.level)
    }

    @Test
    fun `sentAt falls back to decidedAt`() {
        val json = """
            [{
              "id": "a",
              "title": "Landslide",
              "type": "landslide",
              "country": "China",
              "location": "Sichuan",
              "eventDate": "2026-12-01",
              "summary": "Blocked road.",
              "urgency": { "level": "high" },
              "decidedAt": "2026-12-02T08:00:00.000Z"
            }]
        """.trimIndent()

        assertEquals(
            Instant.parse("2026-12-02T08:00:00Z"),
            DisasterDtoMapper.parseDisasters(json).single().sentAt,
        )
    }

    @Test
    fun `unknown country or missing identity drops the row instead of failing the feed`() {
        val json = """
            [
              { "id": "a", "title": "Valid", "type": "flood", "country": "Nepal" },
              { "id": "b", "title": "Elsewhere", "type": "flood", "country": "Bhutan" },
              { "title": "No id", "type": "flood", "country": "Nepal" }
            ]
        """.trimIndent()

        assertEquals(listOf("a"), DisasterDtoMapper.parseDisasters(json).map { it.id })
    }

    @Test
    fun `unknown urgency level degrades to moderate`() {
        val json = """
            [{ "id": "a", "title": "Quake", "type": "earthquake", "country": "Nepal",
               "urgency": { "level": "severe" } }]
        """.trimIndent()

        assertEquals(
            Severity.Moderate,
            DisasterDtoMapper.parseDisasters(json).single().urgency.level,
        )
    }

    @Test
    fun `non array payload is rejected`() {
        val error = runCatching { DisasterDtoMapper.parseDisasters("""{"id":"a"}""") }
        assertTrue(error.isFailure)
    }

    @Test
    fun `error message reads strings, arrays and plain text`() {
        assertEquals("ok", DisasterDtoMapper.parseMessage("""{"message":"ok"}"""))
        assertEquals(
            "first",
            DisasterDtoMapper.parseMessage("""{"message":["first","second"]}"""),
        )
        assertNull(DisasterDtoMapper.parseMessage("""{"message":""}"""))
        assertNull(DisasterDtoMapper.parseMessage("Bad Gateway"))
    }
}
