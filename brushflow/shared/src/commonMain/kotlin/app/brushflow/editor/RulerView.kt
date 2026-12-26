package app.brushflow.editor

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.AwaitPointerEventScope
import androidx.compose.ui.input.pointer.PointerInputChange
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import app.brushflow.ui.LocalFont
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.Palette
import app.brushflow.ui.Strong
import app.brushflow.ui.style
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/** How thick a ruler is, and how far from the edge a finger still finds it. */
private val STRIP = 28.dp
private val REACH = 48.dp

val GuideColour = Color(0xFF45B3B6)
internal val Distance = Color(0xFFDC6BB0)
private val Cream = Color(0xFFFDF6E6)
private val Ink = Color(0xFF1B1E25)

/** The guide lines and the rulers over the picture. They are drawn only when something of them is shown. */
@Composable
fun BoxScope.RulerView(e: Editor) {
    val r = e.rulers
    val haptic = LocalHapticFeedback.current
    SideEffect { r.buzz = { haptic.performHapticFeedback(HapticFeedbackType.SegmentTick) } }
    if (e.picture == null || !(r.shown || r.choice.lines || r.preview.isNotEmpty())) return
    val p = LocalPalette.current
    val texts = rememberTextMeasurer(96)
    val number = style(11, FontWeight.Medium).copy(fontFamily = LocalFont.current)
    val pill = style(16, Strong).copy(fontFamily = LocalFont.current)
    val small = style(13, Strong).copy(fontFamily = LocalFont.current)
    Canvas(Modifier.fillMaxSize()) {
        val strip = STRIP.toPx()
        val moving = r.drag
        val open = r.open
        if (r.choice.lines || r.preview.isNotEmpty()) {
            for (g in r.guides) if (r.choice.lines && g.key != moving?.from?.key && g.key != open?.key) line(e, g, false)
            for (g in r.preview) line(e, g, false)
        }
        for (f in r.tint) drawPath(Path().apply {
            listOf(f.topLeft, f.topRight, f.bottomRight, f.bottomLeft).map(e.view::toScreen).forEachIndexed { i, c -> if (i == 0) moveTo(c.x, c.y) else lineTo(c.x, c.y) }
            close()
        }, GuideColour.copy(alpha = .16f))
        open?.let { line(e, it, true) }
        moving?.takeIf { !it.gone }?.let { line(e, GuideAt(it.vertical, it.at), true) }
        if (r.shown) {
            strip(e, true, strip, p, texts, number)
            strip(e, false, strip, p, texts, number)
            if (r.choice.lines) for (g in r.guides) if (g.key != moving?.from?.key && g.key != open?.key) tab(e, g, strip, false, p)
            for (g in r.preview) tab(e, g, strip, false, p)
            open?.let { tab(e, it, strip, true, p) }
            moving?.takeIf { !it.gone }?.let { tab(e, GuideAt(it.vertical, it.at), strip, true, p) }
            corner(e, strip, p, texts, small.copy(fontSize = number.fontSize, color = p.text))
        }
        moving?.let { helpers(e, it, texts, pill.copy(color = p.onAccent), small.copy(color = Ink)) }
        r.zeroDrag?.let { z ->
            for (g in listOf(GuideAt(true, z.x.toDouble()), GuideAt(false, z.y.toDouble()))) line(e, g, true)
        }
    }
    if (r.shown) Box(
        Modifier.size(REACH).semantics {
            contentDescription = "Ruler units, ${r.choice.unit.label}"
            role = Role.Button
            onClick { r.cornerOpen = true; true }
        },
    )
    if (r.cornerOpen) Box(Modifier.offset(28.dp, 28.dp)) { RulerWindow(e) }
    r.open?.let { g ->
        // Beside the guide, on the side with more room.
        Box(Modifier.offset { windowAt(e, g, STRIP.roundToPx(), 302.dp.roundToPx(), 350.dp.roundToPx(), 12.dp.roundToPx()) }) { GuideWindow(e, g) }
    }
}

private fun windowAt(e: Editor, g: GuideAt, strip: Int, w: Int, h: Int, gap: Int): IntOffset {
    val t = e.rulers.tabOf(g, strip.toFloat())
    val s = e.view.screen
    return if (e.rulers.onTop(g.vertical)) {
        val x = if (t.x > s.width / 2) t.x - w - gap else t.x + gap
        IntOffset(x.roundToInt().coerceIn(strip, max(strip, s.width.toInt() - w)), ((s.height - h) / 2).roundToInt().coerceAtLeast(strip))
    } else {
        val y = if (t.y > s.height / 2) t.y - h - gap else t.y + gap
        IntOffset(((s.width - w) / 2).roundToInt().coerceAtLeast(strip), y.roundToInt().coerceIn(strip, max(strip, s.height.toInt() - h)))
    }
}

// --- drawing ---

private fun lineColour(g: GuideAt): Color = g.colour?.let(::colourOf) ?: GuideColour

/** The two ends of a guide where it leaves the screen. */
private fun DrawScope.ends(e: Editor, g: GuideAt): Pair<Offset, Offset> {
    val v = e.view
    val end = if (g.vertical) v.picture.height else v.picture.width
    fun at(t: Float) = v.toScreen(if (g.vertical) Offset(g.at.toFloat(), t) else Offset(t, g.at.toFloat()))
    val a = at(0f)
    val b = at(end)
    val d = (b - a) / (b - a).getDistance().coerceAtLeast(.01f)
    val far = size.width + size.height + (v.screen.width + a.getDistance())
    return a - d * far to a + d * far
}

private fun DrawScope.line(e: Editor, g: GuideAt, strong: Boolean) {
    val (a, b) = ends(e, g)
    drawLine(Ink.copy(alpha = .35f), a, b, (if (strong) 4.dp else 3.dp).toPx())
    drawLine(if (strong) Color(0xFFFFC53D) else lineColour(g), a, b, (if (strong) 2.5.dp else 1.5.dp).toPx())
}

private fun DrawScope.tab(e: Editor, g: GuideAt, strip: Float, strong: Boolean, p: Palette) {
    val c = e.rulers.tabOf(g, strip)
    if (c.x < strip / 2 - 1 || c.y < strip / 2 - 1 || (if (e.rulers.onTop(g.vertical)) c.x else c.y) < strip) return
    val colour = if (strong) Color(0xFFFFC53D) else lineColour(g)
    if (e.rulers.locked(g) && !strong) {
        drawCircle(p.control, 8.dp.toPx(), c)
        drawCircle(colour, 8.dp.toPx(), c, style = Stroke(2.dp.toPx()))
        val u = 1.dp.toPx()
        val ink = Stroke(1.5f * u)
        drawRect(p.text, c + Offset(-3f, 0f) * u, Size(6 * u, 4 * u), style = ink)
        drawPath(Path().apply {
            moveTo(c.x - 2 * u, c.y)
            lineTo(c.x - 2 * u, c.y - 2 * u)
            arcTo(Rect(c + Offset(0f, -2f) * u, 2 * u), 180f, 180f, false)
            lineTo(c.x + 2 * u, c.y)
        }, p.text, style = ink)
    } else {
        val r = (if (strong) 10.dp else 7.dp).toPx()
        drawCircle(p.panel, r + 1.5.dp.toPx(), c)
        drawCircle(colour, r - 1.5.dp.toPx(), c)
    }
}

private fun DrawScope.strip(e: Editor, top: Boolean, strip: Float, p: Palette, texts: TextMeasurer, style: androidx.compose.ui.text.TextStyle) {
    val r = e.rulers
    val picture = e.picture ?: return
    val length = if (top) size.width else size.height
    val along = top == r.upright // counts x
    drawRect(p.panel, size = if (top) Size(size.width, strip) else Size(strip, size.height))
    val (first, per) = r.scaleOf(top, strip)
    fun at(v: Double) = ((v - first) / per).toFloat()
    if (r.choice.shade) r.marked(picture)?.let { m ->
        val a = at((if (along) m.left else m.top).toDouble())
        val b = at((if (along) m.right else m.bottom).toDouble())
        val from = max(strip, min(a, b))
        val to = min(length, max(a, b))
        if (to > from) drawRect(p.selectedRow, if (top) Offset(from, 0f) else Offset(0f, from), if (top) Size(to - from, strip) else Size(strip, to - from))
    }
    val whole = r.length(along)
    val unit = perUnit(r.choice.unit, picture.resolution, whole)
    val zero = r.zeroOf(along)
    val (step, parts) = steps(r.choice.unit, unit / abs(per) / 1.dp.toPx())
    val part = step / parts * unit
    val ends = listOf(first + per * strip, first + per * length)
    val from = ceil((ends.min() - zero) / part - 1e-6).toLong()
    val to = floor((ends.max() - zero) / part + 1e-6).toLong()
    if (to - from > 4000) return
    // Marks of a turned picture still stand where they belong, only fainter.
    val turned = abs(e.view.turn) % 90f > .01f
    val ink = p.secondary
    val hair = 1.dp.toPx()
    for (i in from..to) {
        val v = zero + i * part
        val s = at(v)
        val main = i % parts == 0L
        val alpha = (if (turned) .55f else 1f) * if (v < -1e-6 || v > whole + 1e-6) .45f else 1f
        val h = (if (main) 12.dp else 5.dp).toPx()
        drawLine(ink, if (top) Offset(s, strip) else Offset(strip, s), if (top) Offset(s, strip - h) else Offset(strip - h, s), hair, alpha = alpha)
        if (!main || s < strip) continue
        val t = texts.measure(short(i / parts * step, 3), style)
        val gap = 4.dp.toPx()
        val base = (if (top) 14.dp else 12.dp).toPx()
        if (top) {
            drawText(t, ink, Offset(s + gap, base - t.firstBaseline), alpha)
        } else {
            rotate(-90f, Offset(base, s - gap)) { drawText(t, ink, Offset(base, s - gap - t.firstBaseline), alpha) }
        }
    }
}

private fun DrawScope.corner(e: Editor, strip: Float, p: Palette, texts: TextMeasurer, style: androidx.compose.ui.text.TextStyle) {
    val round = CornerRadius(9.dp.toPx())
    drawPath(Path().apply { addRoundRect(RoundRect(Rect(Offset.Zero, Size(strip, strip)), bottomRight = round)) }, p.control)
    val t = texts.measure(e.rulers.choice.unit.label, style)
    drawText(t, topLeft = Offset((strip - t.size.width) / 2 + 1.5.dp.toPx(), (strip - t.size.height) / 2 + 1.5.dp.toPx()))
}

internal fun DrawScope.pill(t: TextLayoutResult, centre: Offset, colour: Color, side: Float, above: Float, round: Float) {
    val box = Size(t.size.width + side * 2, t.size.height + above * 2)
    // It stays on the screen whole.
    val c = Offset(
        centre.x.coerceIn(box.width / 2, max(box.width / 2, size.width - box.width / 2)),
        centre.y.coerceIn(box.height / 2, max(box.height / 2, size.height - box.height / 2)),
    )
    val at = c - Offset(box.width / 2, box.height / 2)
    for (i in 1..4) {
        val grow = i * 2.dp.toPx()
        drawRoundRect(Color.Black.copy(alpha = .07f), at + Offset(-grow / 2, 2.dp.toPx() - grow / 2), Size(box.width + grow, box.height + grow), CornerRadius(round + grow / 2))
    }
    drawRoundRect(colour, at, box, CornerRadius(round))
    drawText(t, topLeft = at + Offset(side, above))
}

/** What stands beside a guide while it is dragged: its place above the finger and how far it is from its neighbours. */
private fun DrawScope.helpers(e: Editor, d: GuideDrag, texts: TextMeasurer, big: androidx.compose.ui.text.TextStyle, small: androidx.compose.ui.text.TextStyle) {
    val r = e.rulers
    val v = e.view
    val up = r.onTop(d.vertical)
    if (!d.gone) {
        fun on(at: Double, across: Float) = v.toScreen(if (d.vertical) Offset(at.toFloat(), across) else Offset(across, at.toFloat()))
        if (d.caught?.label == "Centre") {
            val c = v.toScreen(Offset(v.picture.width / 2, v.picture.height / 2))
            val k = 9.dp.toPx()
            drawLine(Distance, c - Offset(k, k), c + Offset(k, k), 3.dp.toPx())
            drawLine(Distance, c + Offset(k, -k), c + Offset(-k, k), 3.dp.toPx())
        }
        if (r.choice.distances) {
            // Near the far edge of the screen, but never under the finger.
            val edge = (if (up) size.height else size.width) - 54.dp.toPx()
            val finger = if (up) d.finger.y else d.finger.x
            val across = if (abs(finger - edge) < 60.dp.toPx()) edge - 130.dp.toPx() else edge
            val base = v.toPicture(if (up) Offset(d.finger.x, across) else Offset(across, d.finger.y)).let { if (d.vertical) it.y else it.x }
            val (before, after) = r.around(d.vertical, d.at, d.from)
            for (other in listOf(before, after)) {
                if (other == d.at) continue
                val a = on(d.at, base)
                val b = on(other, base)
                val dir = (b - a) / (b - a).getDistance().coerceAtLeast(.01f)
                val tick = Offset(-dir.y, dir.x) * 6.dp.toPx()
                val w = 2.5.dp.toPx()
                drawLine(Distance, a, b, w)
                drawLine(Distance, a - tick, a + tick, w)
                drawLine(Distance, b - tick, b + tick, w)
                val t = texts.measure(r.distanceText(d.vertical, abs(other - d.at)), small)
                if ((b - a).getDistance() > t.size.width + 30.dp.toPx() || !up) pill(t, (a + b) / 2f, Distance, 9.dp.toPx(), 4.dp.toPx(), 11.dp.toPx())
            }
        }
    }
    val c = d.finger
    fingerMark(c)
    val name = d.caught?.label.orEmpty()
    val text = when {
        d.gone && d.from != null -> "Remove"
        d.gone -> return
        name.isEmpty() -> r.placeText(d.vertical, d.at)
        else -> r.placeText(d.vertical, d.at) + " · " + name
    }
    above(texts.measure(text, big), c)
}

/** The ring around the finger. */
internal fun DrawScope.fingerMark(c: Offset) {
    drawCircle(Cream.copy(alpha = .35f), 27.dp.toPx(), c)
    drawCircle(Cream.copy(alpha = .95f), 25.5.dp.toPx(), c, style = Stroke(3.dp.toPx()))
}

/** A yellow label above the finger, or below it at the top of the screen. */
internal fun DrawScope.above(t: TextLayoutResult, finger: Offset) {
    val high = 66.dp.toPx()
    val y = if (finger.y - high < 48.dp.toPx()) finger.y + high else finger.y - high
    pill(t, Offset(finger.x, y), Color(0xFFFFC53D), 15.dp.toPx(), 9.dp.toPx(), 16.dp.toPx())
}

// --- the finger ---

/**
 * Takes a touch that belongs to the rulers: on a strip, on a guide's tab, or on a line while Move or Guides is in hand.
 * False leaves it to the tool, so a drag from a ruler never paints and a stroke never moves a guide.
 */
internal suspend fun AwaitPointerEventScope.rulerTouch(e: Editor, first: PointerInputChange): Boolean {
    val r = e.rulers
    if (e.picture == null || e.task != null && r.preview.isNotEmpty()) return false
    val strip = STRIP.toPx()
    val reach = REACH.toPx()
    val dp = 1.dp.toPx()
    val at = first.position
    if (r.zeroAsked) {
        r.zeroAsked = false
        zeroTouch(e, first)
        return true
    }
    val holds = e.tool == Tool.Move || e.tool.group == Group.Guides
    val paints = e.tool.reach != Reach.View && !holds
    val onPicture = e.view.toPicture(at).let { it.x >= 0 && it.y >= 0 && it.x < e.view.picture.width && it.y < e.view.picture.height }
    // The strip itself always belongs to the rulers. The room beside it does while nothing can be painted there.
    val deep = if (paints && onPicture) strip else reach
    val onTop = at.y < deep
    val onLeft = at.x < deep
    if (r.shown && onTop && onLeft && (at.x < strip || at.y < strip || !onPicture || !paints)) {
        cornerTouch(e, first)
        return true
    }
    val strips = r.shown && (onTop || onLeft)
    val near = if (strips && r.choice.lines) {
        r.guides.filter { r.onTop(it.vertical) == onTop }.map { it to (r.tabOf(it, strip) - at).let { d -> abs(if (onTop) d.x else d.y) } }.filter { it.second < 20 * dp }.minByOrNull { it.second }?.first
    } else if (holds && r.choice.lines) {
        r.guides.map { it to r.distanceTo(it, at) }.filter { it.second < 16 * dp && !(r.locked(it.first) && e.tool == Tool.Move) }.minByOrNull { it.second }?.first
    } else {
        null
    }
    if (near == null && !strips) return false
    first.consume()
    var on = at
    var place = at
    var slow = false
    var began = false
    while (true) {
        val ev = awaitPointerEvent()
        val c = ev.changes.firstOrNull { it.id == first.id }
        ev.changes.forEach { it.consume() }
        if (c == null || !c.pressed) break
        // Another finger resting on the screen makes it ten times slower.
        slow = ev.changes.count { it.pressed } > 1
        place += (c.position - on) / if (slow) 10f else 1f
        on = c.position
        val gone = c.position - at
        if (!began) {
            if (gone.getDistance() < 8 * dp) continue
            if (near != null && r.locked(near)) {
                e.say("This guide is locked. Tap its lock to change that.")
                do { val x = awaitPointerEvent(); x.changes.forEach { it.consume() } } while (x.changes.any { it.pressed })
                return true
            }
            began = true
            if (!r.choice.lines) r.set { copy(lines = true) }
        }
        val vertical = near?.vertical ?: run {
            // Straight in gives the guide that lies like the ruler, along the ruler the other one.
            val into = if (onTop) gone.y else gone.x
            val along = abs(if (onTop) gone.x else gone.y)
            val steep = along > max(into, 0f) * ALONG
            val top = if (steep) onTop else !onTop
            top == r.upright
        }
        val p = e.view.toPicture(place)
        val exact = (if (vertical) p.x else p.y).toDouble()
        val before = r.drag?.takeIf { it.vertical == vertical }
        val caught = if (slow) null else r.caught(vertical, exact, before?.caught, near, strip, dp)
        if (caught != null && caught.label.isNotEmpty() && caught.at != before?.caught?.at) r.buzz()
        val to = caught?.at ?: exact
        // Back on the ruler it lies along, or off the picture, it goes.
        val back = r.shown && (if (r.onTop(vertical)) c.position.x else c.position.y) < strip
        r.drag = GuideDrag(vertical, to, near, caught, c.position, back || to < 0 || to > r.length(vertical))
    }
    if (began) r.drop() else if (near != null) {
        r.open = near
    }
    return true
}

/** More than 60° from straight in counts as along the ruler. */
private val ALONG = (sin(60 * PI / 180) / sin(30 * PI / 180)).toFloat()

/** A tap opens the units, two taps put the zero point back, a drag takes it into the picture. */
private suspend fun AwaitPointerEventScope.cornerTouch(e: Editor, first: PointerInputChange) {
    val r = e.rulers
    first.consume()
    var last = first.position
    var began = false
    while (true) {
        val c = awaitPointerEvent().changes.firstOrNull { it.id == first.id } ?: break
        c.consume()
        if (!c.pressed) break
        last = c.position
        if (!began && (last - first.position).getDistance() < 8.dp.toPx()) continue
        began = true
        r.zeroDrag = snapped(e, last)
    }
    if (began) {
        r.zeroDrag?.let { r.zero(it.x.roundToInt().toDouble(), it.y.roundToInt().toDouble()) }
        r.zeroDrag = null
        return
    }
    val again = withTimeoutOrNull(280) { awaitFirstDown(requireUnconsumed = false) }
    if (again == null) {
        r.cornerOpen = true
    } else {
        again.consume()
        r.zero(0.0, 0.0)
        do { val x = awaitPointerEvent(); x.changes.forEach { it.consume() } } while (x.changes.any { it.pressed })
    }
}

private suspend fun AwaitPointerEventScope.zeroTouch(e: Editor, first: PointerInputChange) {
    first.consume()
    e.rulers.zeroDrag = snapped(e, first.position)
    while (true) {
        val c = awaitPointerEvent().changes.firstOrNull { it.id == first.id } ?: break
        c.consume()
        if (!c.pressed) break
        e.rulers.zeroDrag = snapped(e, c.position)
    }
    e.rulers.zeroDrag?.let { e.rulers.zero(it.x.roundToInt().toDouble(), it.y.roundToInt().toDouble()) }
    e.rulers.zeroDrag = null
}

private fun AwaitPointerEventScope.snapped(e: Editor, at: Offset): Offset {
    val p = e.view.toPicture(at)
    fun one(vertical: Boolean, v: Float) =
        (e.rulers.caught(vertical, v.toDouble(), null, null, STRIP.toPx(), 1.dp.toPx())?.at?.toFloat() ?: v).coerceIn(0f, e.rulers.length(vertical).toFloat())
    return Offset(one(true, p.x), one(false, p.y))
}
