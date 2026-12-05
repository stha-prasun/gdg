package com.gdg.disasterwatch.data

import java.time.Instant
import java.time.LocalDate

/**
 * Domain model for a public dispatch.
 *
 * Field names, nullability and types deliberately mirror the backend's
 * `DisasterEntity.toPublic()` (see `Backend/src/module/disaster/api/entities/disaster.entity.ts`)
 * so wiring a real feed later is a DTO mapper, not a model rewrite:
 *
 *  - `id` is a uuid **string**, not the number the web mock uses
 *  - `eventDate` is `LocalDate?` — the API returns null when the date is unconfirmed
 *  - `sources` carry a `url`, which is what makes the detail screen's links work for real
 *  - `verification` is absent from the public endpoint today, hence nullable
 */
data class Disaster(
    val id: String,
    val title: String,
    /** Lowercase API value, e.g. "earthquake", "glacial_lake_outburst". */
    val type: String,
    val country: Country,
    val location: String,
    val eventDate: LocalDate?,
    val summary: String,
    val sources: List<Source>,
    val urgency: Urgency,
    val sentAt: Instant?,
    val verification: Verification?,
)

/** Order matches `COUNTRIES` in the backend; `CountryFilter.All` is the "everywhere" pseudo-value. */
enum class Country(val apiValue: String) {
    Nepal("Nepal"),
    India("India"),
    China("China"),
}

enum class CountryFilter(val apiValue: String) {
    All("all"),
    Nepal("Nepal"),
    India("India"),
    China("China"),
}

enum class Severity {
    Moderate,
    High,
    Critical;

    /** Mirrors `LEVEL_RANK` in the backend — higher is worse. */
    val rank: Int
        get() = ordinal
}

data class Source(
    val url: String,
    val domain: String,
    val title: String?,
    val snippet: String? = null,
    val published: String? = null,
)

/**
 * The API returns the full agent result (`model_level`, `model_score`, `all_scores`,
 * `overridden`, `override_reasons`). Only `level` drives the UI today, so the rest is
 * left out until something consumes it.
 */
data class Urgency(val level: Severity)

/** Not exposed by `toPublic()` yet — nullable so the panel can be switched on later. */
data class Verification(val confidence: Double?, val reasoning: String?)
