package com.gdg.disasterwatch.data

import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeParseException

/**
 * Maps JSON payloads from `GET /api/v1/disasters` (`DisasterEntity.toPublic()`) and
 * `POST /api/v1/subscribers` into domain models.
 */
object DisasterDtoMapper {
    fun parseDisasters(json: String): List<Disaster> {
        val root = MiniJson.parse(json) as? List<*>
            ?: throw IllegalArgumentException("Expected a JSON array of disasters")

        return root.mapNotNull { item ->
            val obj = item as? Map<*, *> ?: return@mapNotNull null
            parseDisaster(obj)
        }
    }

    fun parseMessage(json: String): String? {
        val obj = runCatching { MiniJson.parse(json) as? Map<*, *> }.getOrNull() ?: return null
        return when (val msg = obj["message"]) {
            is String -> msg.takeIf { it.isNotBlank() }
            is List<*> -> msg.filterIsInstance<String>().firstOrNull()?.takeIf { it.isNotBlank() }
            else -> null
        }
    }

    private fun parseDisaster(obj: Map<*, *>): Disaster? {
        val id = obj.string("id") ?: return null
        val title = obj.string("title") ?: return null
        val type = obj.string("type") ?: "other_natural"
        val country = parseCountry(obj.string("country")) ?: return null
        val location = obj.string("location").orEmpty()
        val summary = obj.string("summary").orEmpty()
        val eventDate = parseLocalDate(obj.string("eventDate"))
        val sentAt = parseInstant(obj.string("sentAt") ?: obj.string("decidedAt"))
        val sources = parseSources(obj["sources"])
        val urgency = parseUrgency(obj["urgency"])
        val verification = parseVerification(obj["verification"])

        return Disaster(
            id = id,
            title = title,
            type = type,
            country = country,
            location = location,
            eventDate = eventDate,
            summary = summary,
            sources = sources,
            urgency = urgency,
            sentAt = sentAt,
            verification = verification,
        )
    }

    private fun parseCountry(raw: String?): Country? = when (raw?.trim()?.lowercase()) {
        "nepal" -> Country.Nepal
        "india" -> Country.India
        "china" -> Country.China
        else -> null
    }

    private fun parseSources(raw: Any?): List<Source> {
        val items = raw as? List<*> ?: return emptyList()
        return items.mapNotNull { entry ->
            val map = entry as? Map<*, *> ?: return@mapNotNull null
            val domain = map.string("domain") ?: return@mapNotNull null
            val url = map.string("url") ?: "https://$domain"
            Source(
                url = url,
                domain = domain,
                title = map.string("title"),
                snippet = map.string("snippet"),
                published = map.string("published"),
            )
        }
    }

    private fun parseUrgency(raw: Any?): Urgency {
        val map = raw as? Map<*, *>
        val severity = when (map?.string("level")?.trim()?.lowercase()) {
            "critical" -> Severity.Critical
            "high" -> Severity.High
            else -> Severity.Moderate
        }
        return Urgency(severity)
    }

    private fun parseVerification(raw: Any?): Verification? {
        val map = raw as? Map<*, *> ?: return null
        val confidence = (map["confidence"] as? Number)?.toDouble()
        val reasoning = map.string("reasoning")
        if (confidence == null && reasoning == null) return null
        return Verification(confidence = confidence, reasoning = reasoning)
    }

    private fun parseLocalDate(raw: String?): LocalDate? {
        if (raw.isNullOrBlank()) return null
        return try {
            LocalDate.parse(raw.take(10))
        } catch (_: DateTimeParseException) {
            null
        }
    }

    private fun parseInstant(raw: String?): Instant? {
        if (raw.isNullOrBlank()) return null
        return try {
            Instant.parse(raw)
        } catch (_: DateTimeParseException) {
            null
        }
    }

    private fun Map<*, *>.string(key: String): String? =
        (this[key] as? String)?.takeIf { it.isNotBlank() }
}
