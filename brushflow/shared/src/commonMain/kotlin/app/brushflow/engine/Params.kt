package app.brushflow.engine

/** A setting of an engine command, read from the command's own description, so every command can show a form. */
sealed class Param(val name: String) {
    class Number(name: String, val from: Float, val to: Float, val start: Float, val whole: Boolean, val unit: String) : Param(name)

    /** A number the engine sets no limits for. */
    class Free(name: String, val start: Float?, val unit: String) : Param(name)
    class Switch(name: String, val start: Boolean) : Param(name)
    class Choice(name: String, val all: List<String>, val start: String?) : Param(name)
    class Colour(name: String) : Param(name)
    class Text(name: String, val start: String) : Param(name)
}

/** Reads `{"radius":0.1..1000=5,"mode":"a|b"="a"} (notes)`. Settings a form can't ask for are left out. */
fun paramsOf(description: String): List<Param> {
    if (!description.startsWith("{")) return emptyList()
    val out = mutableListOf<Param>()
    var i = 1
    val s = description
    while (i < s.length && s[i] != '}') {
        if (s[i] != '"') { i++; continue }
        val end = s.indexOf('"', i + 1)
        if (end < 0 || s.getOrNull(end + 1) != ':') { i = if (end < 0) s.length else end + 1; continue }
        val name = s.substring(i + 1, end)
        var j = end + 2
        var deep = 0
        var quoted = false
        while (j < s.length) {
            val c = s[j]
            if (c == '"') quoted = !quoted
            else if (!quoted) {
                if (c in "([{") deep++
                if (c in ")]}") { if (deep == 0) break; deep-- }
                if (c == ',' && deep == 0) break
            }
            j++
        }
        one(name, s.substring(end + 2, j).trim())?.let(out::add)
        i = j + 1
        if (s.getOrNull(j) == '}') break
    }
    return out.distinctBy(Param::name)
}

private val range = Regex("""^(-?[\d.]*\d)\.\.=?(-?\d[\d.]*)""")
private val default = Regex("""=(-?\d[\d.]*)""")
private val enum = Regex("""^"([^"]*)"(\?|="([^"]*)")?""")

private fun one(name: String, text: String): Param? {
    val clean = text.substringBefore(" (")
    range.find(clean)?.let { m ->
        val (a, b) = m.destructured
        val from = a.toFloatOrNull() ?: return null
        val to = b.trimEnd('.').toFloatOrNull() ?: return null
        val rest = clean.substring(m.range.last + 1)
        val start = default.find(rest)?.groupValues?.get(1)?.toFloatOrNull()
        val whole = '.' !in a && '.' !in b && (start == null || start % 1 == 0f) && to - from >= 8 || (to - from >= 2 && '.' !in m.value.replace("..", "") && (start ?: 0f) % 1 == 0f)
        val unit = when {
            "px" in rest -> " px"
            "%" in rest -> "%"
            "deg" in rest || (from == -180f && to == 180f) || (from == 0f && to == 360f) -> "°"
            else -> ""
        }
        return Param.Number(name, from, to, start ?: if (from <= 0 && to >= 0) 0f else from, whole, unit.ifEmpty { if (name == "distance" || name.endsWith("radius", true)) " px" else "" })
    }
    if (clean.startsWith("bool")) return Param.Switch(name, clean.endsWith("=true"))
    enum.find(clean)?.let { m ->
        val all = m.groupValues[1]
        if (all.startsWith("#")) return Param.Colour(name)
        val options = all.split("|").filter { it.isNotBlank() && it != "…" && !it.startsWith("#") }
        return if (options.size > 1) Param.Choice(name, options, m.groupValues[3].ifEmpty { null }) else null
    }
    for (t in listOf("px", "deg", "%", "f64", "f32", "i32", "u32", "int", "uint", "number", "n")) {
        if (clean == t || clean.startsWith("$t=") || clean.startsWith("$t?")) {
            return Param.Free(name, default.find(clean)?.groupValues?.get(1)?.toFloatOrNull(), when (t) { "px" -> " px"; "deg" -> "°"; "%" -> "%"; else -> "" })
        }
    }
    if (clean == "str" || clean.startsWith("str?") || clean == "string" || clean == "text" || clean.startsWith("str=") || clean.startsWith("text?")) {
        return Param.Text(name, "")
    }
    return null
}

/** `outBlack` as `Out black`. */
fun words(name: String) = name.replace(Regex("([a-z0-9])([A-Z])"), "$1 $2").replace('_', ' ').lowercase()
    .replace("color", "colour").replace("gray", "grey").replace("center", "centre").replaceFirstChar(Char::uppercase)
