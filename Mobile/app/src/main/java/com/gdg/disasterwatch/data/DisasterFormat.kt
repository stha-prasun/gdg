package com.gdg.disasterwatch.data

import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

/**
 * Formatting ported from `Frontend/src/lib/format.ts`.
 *
 * The web renders through `toLocaleDateString(undefined, …)` with an explicit UTC
 * zone, so the device locale and the UTC day boundary are both preserved here.
 */

private val utcToday: LocalDate
    get() = LocalDate.now(ZoneOffset.UTC)

/** Whole days between the event date and today, in UTC — the web's `ageDays`. */
fun ageDays(eventDate: LocalDate?): Int? {
    if (eventDate == null) return null
    return Duration.between(eventDate.atStartOfDay(ZoneOffset.UTC), utcToday.atStartOfDay(ZoneOffset.UTC))
        .toDays()
        .toInt()
}

/** "Today" / "Yesterday" / "4 days ago" — the web's `when()`. Null when the date is unconfirmed. */
fun relativeDayLabel(eventDate: LocalDate?): String? {
    val days = ageDays(eventDate) ?: return null
    return when (days) {
        0 -> "Today"
        1 -> "Yesterday"
        else -> "$days days ago"
    }
}

/** "1 December 2026" — the web's `longDate()`, which defers to the device locale. */
fun longDate(eventDate: LocalDate?, locale: Locale = Locale.getDefault()): String? {
    if (eventDate == null) return null
    val format = DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG).withLocale(locale)
    return eventDate.format(format)
}

/** CSS `text-transform: capitalize` over `type.replace(/_/g, " ")` — the web's `nice()`. */
fun typeLabel(type: String): String =
    type
        .replace('_', ' ')
        .split(' ')
        .joinToString(" ") { word ->
            word.replaceFirstChar { it.titlecase(Locale.getDefault()) }
        }

fun List<Disaster>.sortedForFeed(): List<Disaster> =
    sortedWith(
        compareByDescending<Disaster> { it.urgency.level.rank }
            .thenByDescending { it.sentAt ?: Instant.EPOCH },
    )
