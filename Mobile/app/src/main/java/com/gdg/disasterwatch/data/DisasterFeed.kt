package com.gdg.disasterwatch.data

/**
 * Feed selection logic, kept pure so it runs on the JVM in unit tests.
 *
 * Mirrors the two `useMemo` blocks in `Frontend/src/pages/CitizenPage.tsx`.
 */

/** Dispatches matching [filter], worst-first then most recently sent. */
fun feedFor(events: List<Disaster>, filter: CountryFilter): List<Disaster> {
    val filtered = if (filter == CountryFilter.All) {
        events
    } else {
        events.filter { it.country.name == filter.name }
    }
    return filtered.sortedForFeed()
}

/**
 * Per-chip counts. Keyed by [CountryFilter] so the UI never has to re-derive them;
 * `All` is always the full feed length, matching the web's `CITIZEN_EVENTS.length`.
 */
fun feedCounts(events: List<Disaster>): Map<CountryFilter, Int> =
    buildMap {
        put(CountryFilter.All, events.size)
        Country.entries.forEach { country ->
            put(CountryFilter.valueOf(country.name), events.count { it.country == country })
        }
    }
