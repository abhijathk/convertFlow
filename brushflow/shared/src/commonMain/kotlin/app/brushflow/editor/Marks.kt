package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import app.brushflow.ui.LocalFont
import app.brushflow.ui.style
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.float
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive

internal val TagInk = Color(0xFF292D37)
internal val TagGround = Color(0xFFFFC53D)

/** A small rounded tag with a number or a word on it. */
internal fun DrawScope.tag(text: String, at: Offset, measurer: TextMeasurer, look: androidx.compose.ui.text.TextStyle, ground: Color = TagGround, middle: Boolean = false): Size {
    val t = measurer.measure(text, look)
    val pad = 6.dp.toPx()
    val s = Size(t.size.width + pad * 2, t.size.height + 2.dp.toPx() * 2)
    val o = if (middle) at - Offset(s.width / 2, s.height / 2) else at
    drawRoundRect(ground, o, s, CornerRadius(7.dp.toPx()))
    drawText(t, topLeft = o + Offset(pad, 2.dp.toPx()))
    return s
}

/** Notes, colour samplers and counted places over the picture. They are never part of it. */
@Composable
fun MarksOver(e: Editor) {
    val notes = e.told("notes.list").rows("notes")
    val samplers = e.told("view.colorSamplers.list").rows("samplers")
    val groups = (e.told("image.analysis.info")?.get("count") as? JsonObject).rows("groups")
    if (notes.isEmpty() && samplers.isEmpty() && groups.isEmpty()) return
    val measurer = rememberTextMeasurer()
    val look = style(12, FontWeight.SemiBold).copy(color = TagInk, fontFamily = LocalFont.current)
    Canvas(Modifier.fillMaxSize()) {
        for (s in samplers) {
            val o = e.view.toScreen(s.place())
            val r = 9.dp.toPx()
            for ((c, w) in listOf(TagInk to 4.dp.toPx(), TagGround to 2.dp.toPx())) {
                drawCircle(c, r, o, style = Stroke(w))
                for (d in listOf(Offset(1f, 0f), Offset(-1f, 0f), Offset(0f, 1f), Offset(0f, -1f))) drawLine(c, o + d * (r * .5f), o + d * (r * 1.6f), w)
            }
            tag(s.word("number"), o + Offset(r * 1.2f, r * .7f), measurer, look)
        }
        for (g in groups) if (g["visible"] == null || g.on("visible")) {
            val c = colourOf(g["color"]) ?: TagGround
            (g["points"] as? JsonArray)?.forEachIndexed { i, m ->
                val p = m.jsonArray.map { it.jsonPrimitive.float }
                val o = e.view.toScreen(Offset(p[0], p[1]))
                drawCircle(Color.White, 6.dp.toPx(), o)
                drawCircle(c, 4.5.dp.toPx(), o)
                tag("${i + 1}", o + Offset(8.dp.toPx(), 4.dp.toPx()), measurer, look)
            }
        }
        for (n in notes) {
            val o = e.view.toScreen(n.place())
            val w = 26.dp.toPx()
            val c = colourOf(n["color"]) ?: TagGround
            drawRoundRect(TagInk, o - Offset(w / 2 + 2.dp.toPx(), w / 2 + 2.dp.toPx()), Size(w + 4.dp.toPx(), w + 4.dp.toPx()), CornerRadius(8.dp.toPx()))
            drawRoundRect(c, o - Offset(w / 2, w / 2), Size(w, w), CornerRadius(6.dp.toPx()))
            for (i in 0..2) drawLine(TagInk, o + Offset(-w * .28f, w * (-.2f + .2f * i)), o + Offset(w * (if (i == 2) .05f else .28f), w * (-.2f + .2f * i)), 2.dp.toPx())
        }
    }
}

internal fun colourOf(v: kotlinx.serialization.json.JsonElement?): Color? = when (v) {
    is JsonArray -> v.map { it.jsonPrimitive.float }.let { Color(it[0].coerceIn(0f, 1f), it[1].coerceIn(0f, 1f), it[2].coerceIn(0f, 1f)) }
    is JsonPrimitive -> v.content.removePrefix("#").toLongOrNull(16)?.let { Color(0xFF000000L or it) }
    else -> null
}
