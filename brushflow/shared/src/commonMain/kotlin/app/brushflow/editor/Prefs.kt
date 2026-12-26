package app.brushflow.editor

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put

/** The engine's own settings, such as `colorSettings.intent`. What the user changed is kept for the next start. */
class Prefs(private val e: Editor) {
    private var all by mutableStateOf(JsonObject(emptyMap()))

    /** What the user set, by its path. */
    var own: Map<String, JsonElement> = emptyMap()
        private set
    var keep: (Map<String, JsonElement>) -> Unit = {}

    /** Hands the settings kept last time to the engine. One it no longer takes is left out. */
    fun start(kept: Map<String, JsonElement>) {
        own = kept
        e.run {
            for ((path, v) in kept) runCatching { set(path, v) }
            read()
        }
    }

    private fun set(path: String, v: JsonElement) = e.engine.command("prefs.set", buildJsonObject { put("path", path); put("value", v) })

    private suspend fun read() {
        val now = e.engine.command("prefs.get").jsonObject
        withContext(Dispatchers.Main) { all = now }
    }

    fun ask() = e.run { read() }

    operator fun get(path: String): JsonPrimitive? = path.split('.').fold(all as JsonElement?) { o, k -> (o as? JsonObject)?.get(k) } as? JsonPrimitive
    fun on(path: String) = get(path)?.booleanOrNull == true
    fun word(path: String) = get(path)?.contentOrNull.orEmpty()
    fun number(path: String) = get(path)?.floatOrNull ?: 0f

    fun put(path: String, v: JsonElement) = e.run {
        set(path, v)
        read()
        e.refresh()
        withContext(Dispatchers.Main) {
            own = own + (path to v)
            keep(own)
        }
    }

    fun put(path: String, v: Boolean) = put(path, JsonPrimitive(v))
    fun put(path: String, v: String) = put(path, JsonPrimitive(v))

    /** Back to the engine's own values for everything whose path begins with one of [parts]. */
    fun reset(vararg parts: String) = e.run {
        for (p in parts) e.engine.command("prefs.reset", one("path", p))
        read()
        e.refresh()
        withContext(Dispatchers.Main) {
            own = own.filterKeys { k -> parts.none { k == it || k.startsWith("$it.") } }
            keep(own)
        }
    }
}
