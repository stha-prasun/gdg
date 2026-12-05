package com.gdg.disasterwatch.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The app ships its own JSON reader instead of depending on `org.json`, so the parts
 * that matter for API traffic get pinned down here.
 */
class MiniJsonTest {
    @Test
    fun `parses nested objects, arrays and scalars`() {
        val value = MiniJson.parse(
            """{"a":[1,2.5,-3,true,false,null],"b":{"c":"d"},"e":"f"}""",
        ) as Map<*, *>

        assertEquals(listOf(1L, 2.5, -3L, true, false, null), value["a"])
        assertEquals(mapOf("c" to "d"), value["b"])
        assertEquals("f", value["e"])
    }

    @Test
    fun `decodes escapes and surrogate pairs`() {
        val value = MiniJson.parse(""""a\"b\\c\/d\ne\tf\u00e9\uD83D\uDE00"""") as String

        assertEquals("a\"b\\c/d\ne\tf\u00e9\uD83D\uDE00", value)
    }

    @Test
    fun `rejects trailing content`() {
        assertTrue(runCatching { MiniJson.parse("""{"a":1} extra""") }.isFailure)
    }

    @Test
    fun `rejects truncated input`() {
        assertTrue(runCatching { MiniJson.parse("""{"a":""") }.isFailure)
        assertTrue(runCatching { MiniJson.parse("") }.isFailure)
    }

    @Test
    fun `stringify escapes values that would break the payload`() {
        val json = MiniJson.stringifyObject(mapOf("email" to "a\"b\\c\nd"))

        assertEquals("""{"email":"a\"b\\c\nd"}""", json)
        assertEquals("a\"b\\c\nd", (MiniJson.parse(json) as Map<*, *>)["email"])
    }

    @Test
    fun `empty object and array are handled`() {
        assertEquals(emptyMap<String, Any?>(), MiniJson.parse("{}"))
        assertEquals(emptyList<Any?>(), MiniJson.parse("[]"))
        assertNull(MiniJson.parse("null"))
    }
}
