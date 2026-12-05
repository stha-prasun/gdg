package com.gdg.disasterwatch.data

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * The public HTTP surface the app depends on.
 *
 * Declared as an interface so repositories can be exercised in unit tests with a
 * fake, without a network stack or a live backend.
 */
interface DisasterApi {
    suspend fun fetchPublicDisasters(
        country: CountryFilter = CountryFilter.All,
        limit: Int = 50,
    ): List<Disaster>

    suspend fun subscribe(email: String): SubscribeOutcome
}

/**
 * Thin HTTP client for the NestJS public endpoints:
 * - `GET /api/v1/disasters?country=all&limit=50`
 * - `POST /api/v1/subscribers`
 */
class DisasterWatchApiClient(
    baseUrl: String,
    private val ioDispatcher: CoroutineDispatcher = Dispatchers.IO,
    private val connectTimeoutMs: Int = 5_000,
    private val readTimeoutMs: Int = 8_000,
) : DisasterApi {
    private val normalizedBaseUrl = baseUrl.trimEnd('/')

    override suspend fun fetchPublicDisasters(
        country: CountryFilter,
        limit: Int,
    ): List<Disaster> = withContext(ioDispatcher) {
        val url = URI("$normalizedBaseUrl/disasters?country=${country.apiValue}&limit=$limit").toURL()
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = connectTimeoutMs
            readTimeout = readTimeoutMs
            setRequestProperty("Accept", "application/json")
        }
        try {
            val code = conn.responseCode
            val body = readStream(conn, code)
            if (code !in 200..299) {
                val msg = DisasterDtoMapper.parseMessage(body) ?: "Server returned HTTP $code"
                throw IOException(msg)
            }
            DisasterDtoMapper.parseDisasters(body)
        } finally {
            conn.disconnect()
        }
    }

    override suspend fun subscribe(email: String): SubscribeOutcome = withContext(ioDispatcher) {
        val url = URI("$normalizedBaseUrl/subscribers").toURL()
        val payload = MiniJson.stringifyObject(mapOf("email" to email))
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = connectTimeoutMs
            readTimeout = readTimeoutMs
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("Accept", "application/json")
        }
        try {
            conn.outputStream.use { out ->
                out.write(payload.toByteArray(Charsets.UTF_8))
            }
            val code = conn.responseCode
            val body = readStream(conn, code)
            val serverMessage = DisasterDtoMapper.parseMessage(body)
            when (code) {
                in 200..299 -> SubscribeOutcome.Success(
                    serverMessage ?: "If the address is valid, a confirmation email has been sent.",
                )
                400 -> SubscribeOutcome.ValidationError(
                    serverMessage ?: "Enter a valid email address.",
                )
                429 -> SubscribeOutcome.RateLimited(
                    serverMessage ?: "Too many attempts. Wait a minute and try again.",
                )
                else -> SubscribeOutcome.Failure(
                    serverMessage ?: "Could not subscribe right now (HTTP $code).",
                )
            }
        } catch (ex: IOException) {
            SubscribeOutcome.NetworkError(
                ex.message ?: "Unable to reach the Disaster Watch server.",
            )
        } finally {
            conn.disconnect()
        }
    }

    private fun readStream(conn: HttpURLConnection, statusCode: Int): String {
        val stream = if (statusCode in 200..299) conn.inputStream else conn.errorStream
        return stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
    }
}
