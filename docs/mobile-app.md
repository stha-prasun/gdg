# Mobile App

The `Mobile/` directory contains a native Android app for citizens. It is written in Kotlin with Jetpack Compose and Material 3 and consumes the public Disaster Watch API.

The app is intentionally the **citizen experience only**. It has no admin login, review queue, pipeline trigger, or dispatch log. Those stay on the React web dashboard.

## Scope

Included:

- Approved disaster feed for Nepal, India, and China.
- Country filter chips with per-country counts.
- Lead dispatch card and an "Earlier verified updates" list.
- Dispatch detail with urgency, verification confidence, summary, and source links.
- Email alert subscription against the public subscriber endpoint.
- Pull-to-refresh and a live/manual refresh flow.
- Light/dark theme toggle.
- Accessibility semantics (headings, live regions, roles).
- Offline sample fallback when the live API is unreachable.
- Share/copy/open-link behavior on the detail screen.

Not included:

- Admin authentication or admin routes.
- SSE streaming.
- Push notifications.
- Offline persistence beyond in-memory sample fallback.

## Architecture

| Layer | Location | Responsibility |
| ----- | -------- | -------------- |
| UI | `app/src/main/java/com/gdg/disasterwatch/ui/screens` | `CitizenFeedScreen`, `DispatchDetailScreen` |
| Components | `ui/components` | `DwHeader`, `SourceRow`, `UrgencyBars`, `CrestMark` |
| Theme | `ui/theme` | Colors, typography, light/dark theme |
| State holder | `ui/DisasterWatchController.kt` | Filtering, counts, selection, theme, subscription, staleness |
| Repository | `data/RemoteDisasterRepository.kt` | Live feed, fallback data, refresh status |
| API client | `data/DisasterWatchApiClient.kt` | `HttpURLConnection` calls to the public API |
| Models | `data/Disaster.kt` | Domain types mirroring the backend public DTO |
| Mapping | `data/DisasterDtoMapper.kt` | JSON to domain mapping |
| Formatting | `data/DisasterFormat.kt` | Dates and type labels |

`DisasterWatchController` has no Android framework dependencies, so feed selection and subscription logic are unit tested on the JVM.

## API surface

The app uses only two endpoints:

- `GET /api/v1/disasters?country=<all|Nepal|India|China>&limit=50`
- `POST /api/v1/subscribers`

The HTTP client supports a connect timeout and a read timeout, and maps failures into typed outcomes:

- `Success`
- `ValidationError` (HTTP 400)
- `RateLimited` (HTTP 429)
- `NetworkError` (I/O)
- `Failure` (other non-2xx)

The feed repository falls back to bundled sample dispatches (`data/MockDisasters.kt`) on an initial fetch failure, surfacing `FeedStatus.SampleFallback`. If live data was already loaded and a refresh fails, it surfaces `FeedStatus.RefreshError` and keeps the last good data.

## Configuration

The API base URL is compiled into `BuildConfig.API_BASE_URL` from the Gradle property `disasterwatch.apiBaseUrl`.

Default: `http://10.0.2.2:3000/api/v1` (Android emulator alias for the host's `localhost`).

Build with a custom URL:

```bash
cd Mobile
./gradlew assembleDebug -Pdisasterwatch.apiBaseUrl=http://10.0.2.2:3000/api/v1
```

On Windows PowerShell use `.\gradlew.bat`.

## Local network permission

Android 16+ gates traffic to local-network addresses. The app requests `ACCESS_LOCAL_NETWORK` when the base URL points at `localhost`, `127.0.0.1`, `::1`, `10.x`, `192.168.x`, or `172.16-31.x`. A release build pointed at a public HTTPS host does not ask.

The manifest also enables cleartext traffic for local development. Use HTTPS for production.

## Build and run

- JDK 17.
- Android SDK with API 37 (compile/target).
- `minSdk` 26, `targetSdk` 37.
- Kotlin 2.2, Jetpack Compose BOM 2026.02.01, Android Gradle Plugin 9.

Open `Mobile/` in Android Studio and run the `app` configuration, or:

```bash
cd Mobile
./gradlew assembleDebug
./gradlew installDebug
```

The `assembleDebug` output APK is under `app/build/outputs/apk/debug/`.

## Tests

```bash
cd Mobile
./gradlew testDebugUnitTest
./gradlew connectedDebugAndroidTest
```

JVM unit tests:

- `MiniJsonTest` — JSON parsing
- `DisasterDtoMapperTest` — DTO mapping
- `DisasterFeedTest` — feed filtering, counts, sorting
- `RemoteDisasterRepositoryTest` — repository behavior and fallback
- `DisasterWatchControllerTest` — controller state transitions

Instrumented test:

- `CitizenFeedUiTest` — Compose UI of the citizen feed

Connected tests require an emulator or device.

## Project layout

```text
Mobile/
  app/
    src/main/AndroidManifest.xml
    src/main/java/com/gdg/disasterwatch/
      MainActivity.kt
      data/
      ui/
        components/
        screens/
        theme/
        DisasterWatchController.kt
    src/main/res/
    src/test/            # JVM unit tests
    src/androidTest/     # Compose UI tests
  gradle/libs.versions.toml
  settings.gradle.kts
  build.gradle.kts
```

The app has no third-party networking or UI libraries beyond AndroidX Compose and the Kotlin/JDK standard library.
