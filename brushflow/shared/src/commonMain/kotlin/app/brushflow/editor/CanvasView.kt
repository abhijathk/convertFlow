package app.brushflow.editor

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.PointerId
import androidx.compose.ui.input.pointer.PointerInputChange
import androidx.compose.ui.input.pointer.PointerInputScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.toSize
import app.brushflow.engine.StrokePoint
import app.brushflow.engine.imageOf
import app.brushflow.ui.LIGHT_SHADE
import app.brushflow.ui.LocalPalette
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.exp
import kotlin.math.roundToInt

/** The picture on plain grey, with everything a finger can do to it. */
@Composable
fun CanvasView(e: Editor, modifier: Modifier = Modifier) {
    val light = LocalPalette.current.light
    val shadow = remember { shadowImage() }
    val margin = with(androidx.compose.ui.platform.LocalDensity.current) { (if (e.rulers.choice.rulers) 40.dp else 25.dp).toPx() }
    val haptic = LocalHapticFeedback.current
    val dp = with(androidx.compose.ui.platform.LocalDensity.current) { 1.dp.toPx() }
    SideEffect {
        e.margin = margin
        e.hand.dp = dp
        e.move.buzz = { if (e.habits.ticks) haptic.performHapticFeedback(HapticFeedbackType.SegmentTick) }
    }
    val squares = with(androidx.compose.ui.platform.LocalDensity.current) { 
        val size = e.prefs.word("transparencyAndGamut.gridSize")
        val look = e.prefs.word("transparencyAndGamut.gridColors")
        remember(light, density, size, look) { squaresImage(light, look, when (size) { "small" -> 4.dp; "large" -> 16.dp; else -> 8.dp }.roundToPx(), size == "none") }
    }
    Box(
        modifier.fillMaxSize().clipToBounds().semantics { contentDescription = "Picture" }
            .onGloballyPositioned { e.drop.picture = it.boundsInRoot() }.onSizeChanged { e.screen(it.toSize()) }.pointerInput(e) { touches(e) },
    ) {
        Canvas(Modifier.fillMaxSize()) { if (e.picture != null) picture(e, shadow, squares, if (light) LIGHT_SHADE else 1f) }
        Canvas(Modifier.fillMaxSize()) { reel(e) }
        e.ants?.let { (path, unit) -> Ants(e, path, unit) }
        Canvas(Modifier.fillMaxSize()) {
            val t = e.task
            if (t != null) with(t) { over(e) } else trace(e)
            snapped(e)
        }
        DrawGuideView(e)
        RulerView(e)
        MoveView(e)
        SlidePill(e)
    }
}

private fun DrawScope.picture(e: Editor, shadow: ImageBitmap, squares: ImageBitmap, shade: Float) {
    val v = e.view
    val size = v.picture
    val matrix = v.matrix
    // The shadow belongs to the screen: the same softness at every zoom.
    withTransform({ transform(matrix) }) {
        val px = 1.dp.toPx() / v.scale
        shadow(shadow, Rect(Offset.Zero, size), px, shade)
    }
    val sheet = Path().apply {
        // A hair inside the picture, so no light line shows along its edges.
        val r = Rect(Offset.Zero, size).deflate(1f / v.scale)
        listOf(r.topLeft, r.topRight, r.bottomRight, r.bottomLeft).map(v::toScreen)
            .forEachIndexed { i, p -> if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) }
        close()
    }
    clipPath(sheet) {
        drawRect(ShaderBrush(ImageShader(squares, TileMode.Repeated, TileMode.Repeated)))
    }
    val f = e.pages.shownFactor
    val coarse = e.pages.overviewFactor
    val paint = Paint().apply {
        isAntiAlias = false
        filterQuality = if (v.scale >= 3f) FilterQuality.None else FilterQuality.Low
    }
    val plain = Paint().apply { isAntiAlias = false; filterQuality = FilterQuality.Low }
    val seen = v.visible
    if (seen.width <= 0 || seen.height <= 0) return
    withTransform({ transform(matrix) }) {
        clipRectTo(size) {
            drawIntoCanvas { canvas ->
                val use = if (f > 0) f else coarse
                if (use == 0) return@drawIntoCanvas
                val s = Pages.SIDE * use
                for (y in (seen.top / s).toInt()..((seen.bottom - .01f) / s).toInt()) {
                    for (x in (seen.left / s).toInt()..((seen.right - .01f) / s).toInt()) {
                        val page = e.pages[PageKey(use, x, y)]
                        if (page != null) {
                            canvas.drawImageRect(page, IntOffset.Zero, IntSize(Pages.SIDE, Pages.SIDE), IntOffset(x * s, y * s), IntSize(s, s), paint)
                        } else if (coarse > use) {
                            val c = Pages.SIDE * coarse
                            e.pages[PageKey(coarse, x * s / c, y * s / c)]?.let {
                                val part = Pages.SIDE * use / coarse
                                canvas.drawImageRect(
                                    it, IntOffset(x * s % c / coarse, y * s % c / coarse), IntSize(part, part),
                                    IntOffset(x * s, y * s), IntSize(s, s), plain,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

private inline fun DrawScope.clipRectTo(size: Size, crossinline block: DrawScope.() -> Unit) =
    withTransform({ clipRect(0f, 0f, size.width, size.height) }) { block() }

/** The board's shadow: 24 blur, 6 down, 45 % black. */
private fun DrawScope.shadow(image: ImageBitmap, r: Rect, px: Float, alpha: Float) {
    val c = CORNER
    val out = SPREAD * px
    val inside = minOf((c - SPREAD) * px, r.width / 2, r.height / 2)
    val at = r.translate(0f, 6 * px)
    val xs = floatArrayOf(at.left - out, at.left + inside, at.right - inside, at.right + out)
    val ys = floatArrayOf(at.top - out, at.top + inside, at.bottom - inside, at.bottom + out)
    val cuts = intArrayOf(0, c, c + 1, c * 2 + 1)
    for (j in 0..2) for (i in 0..2) {
        if (i == 1 && j == 1) continue
        withTransform({
            translate(xs[i], ys[j])
            scale((xs[i + 1] - xs[i]) / (cuts[i + 1] - cuts[i]), (ys[j + 1] - ys[j]) / (cuts[j + 1] - cuts[j]), Offset.Zero)
        }) {
            drawImage(
                image, IntOffset(cuts[i], cuts[j]), IntSize(cuts[i + 1] - cuts[i], cuts[j + 1] - cuts[j]), IntOffset.Zero,
                alpha = alpha, filterQuality = FilterQuality.Low,
            )
        }
    }
}

private const val SPREAD = 30
private const val CORNER = 60

private fun shadowImage(): ImageBitmap {
    val side = CORNER * 2 + 1
    // How much of a blurred edge is left this far from it, inside positive.
    fun edge(d: Float) = 1 / (1 + exp(-1.7f * d / 12f))
    val line = FloatArray(side) { i -> edge((if (i <= CORNER) i else side - 1 - i) + .5f - SPREAD) }
    val bytes = ByteArray(side * side * 4)
    for (y in 0 until side) for (x in 0 until side) bytes[(y * side + x) * 4 + 3] = (line[x] * line[y] * .45f * 255).roundToInt().toByte()
    return imageOf(bytes, side, side)
}

/** Squares that show through where the picture is clear. */
private fun squaresImage(light: Boolean, look: String, side: Int, plain: Boolean): ImageBitmap {
    val (a, dark) = when (look) {
        "medium" -> 153 to 102
        "dark" -> 102 to 51
        else -> if (light) 255 to 226 else 236 to 208
    }
    val b = if (plain) a else dark
    val n = side * 2
    return imageOf(ByteArray(n * n * 4) { i -> if (i % 4 == 3) -1 else (if ((i / 4 % n < side) == (i / 4 / n < side)) a else b).toByte() }, n, n)
}

@Composable
private fun Ants(e: Editor, path: Path, unit: Float) {
    val phase by rememberInfiniteTransition().animateFloat(0f, 1f, infiniteRepeatable(tween(700, easing = LinearEasing)))
    Canvas(Modifier.fillMaxSize()) {
        val m = e.view.matrix.apply { translate(e.carry.x, e.carry.y); scale(unit, unit) }
        val line = Path().apply { addPath(path); transform(m) }
        drawPath(line, Color(0xFF292D37), style = Stroke(2.dp.toPx(), join = StrokeJoin.Round))
        val dash = 5.dp.toPx()
        val effect = PathEffect.dashPathEffect(floatArrayOf(dash, dash), phase * dash * 2)
        drawPath(line, Color.White, style = Stroke(2.dp.toPx(), pathEffect = effect))
    }
}

/** What the tool shows while the finger is down. */
private fun DrawScope.trace(e: Editor) {
    val points = e.trace.map(e.view::toScreen)
    val dark = Color(0xB3292D37)
    fun both(path: Path) {
        drawPath(path, dark, style = Stroke(3.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        drawPath(path, Color.White, style = Stroke(1.75.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
    if (points.size >= 2) {
        val path = Path()
        val (a, b) = points
        when {
            e.tool.reach != Reach.Drag -> points.forEachIndexed { i, p -> if (i == 0) path.moveTo(p.x, p.y) else path.lineTo(p.x, p.y) }
            e.tool == Tool.Line || e.tool == Tool.Ruler -> {
                path.moveTo(a.x, a.y)
                path.lineTo(b.x, b.y)
            }
            else -> {
                // The box follows the picture, which may be turned on the screen.
                val r = boxOf(e.trace[0], e.trace[1])
                if (e.tool == Tool.EllipticalMarquee || e.tool == Tool.Ellipse) {
                    path.addOval(r)
                } else {
                    path.addRect(r)
                }
                path.transform(e.view.matrix)
            }
        }
        both(path)
    }
    if (e.corners.isNotEmpty()) {
        val all = e.corners.map(e.view::toScreen)
        both(Path().apply { all.forEachIndexed { i, p -> if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) } })
        all.forEachIndexed { i, p ->
            drawCircle(dark, 7.dp.toPx(), p)
            // The first one closes the outline.
            drawCircle(if (i == 0) Color(0xFFFFC53D) else Color.White, 5.dp.toPx(), p)
        }
    }
    val finger = e.finger
    if (finger != null && e.inHand.reach == Reach.Stroke) {
        val r = (e.of(e.inHand).size * e.view.scale / 2).coerceAtLeast(3.dp.toPx())
        drawCircle(dark, r + 1.dp.toPx(), finger, style = Stroke(1.dp.toPx()))
        drawCircle(Color.White, r, finger, style = Stroke(1.75.dp.toPx()))
    }
}

/**
 * One finger uses the tool. Two pan, zoom and turn, and a quick tap with two, three or four undoes, redoes or shows the
 * picture alone. Three swiped down copy and paste. One held still opens the quick ring.
 */
private suspend fun PointerInputScope.touches(e: Editor) = awaitEachGesture {
    val slop = 10.dp.toPx()
    val first = awaitFirstDown(requireUnconsumed = false)
    if (e.ring != null) {
        // A touch beside the open ring closes it.
        e.closeRing()
        do { val ev = awaitPointerEvent(); ev.changes.forEach { it.consume() } } while (ev.changes.any { it.pressed })
        return@awaitEachGesture
    }
    if (rulerTouch(e, first) || guideTouch(e, first)) return@awaitEachGesture
    e.snapped = null
    val began = first.uptimeMillis
    var path = 0f
    val task = e.grip
    var held = task != null && task.down(e, first.position, 26.dp.toPx())
    var painting = task == null && e.tool.reach != Reach.View
    fun point(c: PointerInputChange, at: Offset = c.position, time: Long = c.uptimeMillis): StrokePoint {
        val p = e.view.toPicture(at)
        return StrokePoint(p.x.toDouble(), p.y.toDouble(), (time - began).toDouble())
    }
    if (painting) {
        e.finger = first.position
        e.hand.down(point(first))
    }
    first.consume()
    val starts = HashMap<PointerId, Offset>().apply { put(first.id, first.position) }
    var most = 1
    var many = false
    var viewed = false
    var last = first.position
    var clock = began
    // Where and since when the finger rests in the middle of a stroke.
    var rest = first.position
    var since = began
    var snap: Snapped? = null
    val hold = (e.habits.restTime * 1000).toLong()
    while (true) {
        val waiting = painting && !many && path < slop && e.ring == null && e.habits.rest != Rest.Nothing && (!e.focus || e.habits.ringInFocus)
        val resting = painting && !many && snap == null && path >= slop * 2 && e.habits.holdToSnap && (e.inHand == Tool.Brush || e.inHand == Tool.Pencil || e.inHand == Tool.Lasso && e.snapsOutline)
        // On a busy tablet the clock runs out before the moves that are already on their way: give them three frames more.
        val ev = when {
            resting && since > 0 && clock - since >= REST -> null
            resting && since > 0 -> withTimeoutOrNull(REST - (clock - since)) { awaitPointerEvent() } ?: withTimeoutOrNull(FRAMES) { awaitPointerEvent() }
            !waiting -> awaitPointerEvent()
            clock - began >= hold -> null
            else -> withTimeoutOrNull(hold - (clock - began)) { awaitPointerEvent() } ?: withTimeoutOrNull(FRAMES) { awaitPointerEvent() }
        }
        if (ev == null && resting) {
            if (e.inHand == Tool.Lasso) {
                since = 0
                if (e.hand.snapOutline()) e.move.buzz()
                continue
            }
            snap = e.hand.snap()
            // Nothing found: not asked again before the finger moves on.
            if (snap == null) since = 0 else { e.snapped = snap; e.finger = null; e.move.buzz() }
            continue
        }
        if (ev == null) {
            e.hand.cancel()
            e.finger = null
            if (e.habits.rest == Rest.Pick) e.pickAt(e.view.toPicture(first.position)) else e.ring = first.position
            do {
                val x = awaitPointerEvent()
                x.changes.forEach { it.consume() }
                x.changes.firstOrNull { it.id == first.id && it.pressed }?.let { c ->
                    val on = if ((c.position - first.position).getDistance() < slop) null else e.spokeAt(c.position, density)
                    if (on != e.spoke) { e.spoke = on; if (on != null) e.move.buzz() }
                }
            } while (x.changes.any { it.pressed })
            // Lifted where it began, the ring stays open for a tap.
            e.spoke?.let(e::useSpoke)
            return@awaitEachGesture
        }
        val down = ev.changes.filter { it.pressed }
        clock = ev.changes.maxOf { it.uptimeMillis }
        for (c in down) starts.getOrPut(c.id) { c.position }
        if (down.size > most) {
            most = down.size
            if (held) {
                task?.up(e)
                held = false
            }
            // A second finger that comes early means the hand wanted the view, so the stroke never was. Later it is
            // a palm or a slip, and the stroke goes on.
            if (!many && (!painting || path < slop * 2 || clock - began < EARLY)) {
                if (painting) e.hand.cancel()
                e.finger = null
                painting = false
                many = true
            }
        }
        snap?.let { s ->
            val c = ev.changes.firstOrNull { it.id == first.id }
            if (c != null && c.pressed) s.now = if ((c.position - rest).getDistance() < slop) s.found else s.found.pulled(e.view.toPicture(rest), e.view.toPicture(c.position))
            ev.changes.forEach { it.consume() }
            if (down.isEmpty()) {
                s.make()
                return@awaitEachGesture
            }
            return@let
        }
        if (snap != null) continue
        if (held && task != null) {
            ev.changes.firstOrNull { it.id == first.id && it.pressed }?.let { task.move(e, it.position) }
            if (down.isEmpty()) task.up(e)
        } else if (painting) {
            val c = ev.changes.firstOrNull { it.id == first.id }
            if (c != null) {
                path += (c.position - last).getDistance()
                last = c.position
                if ((c.position - rest).getDistance() > slop * .4f) {
                    rest = c.position
                    since = c.uptimeMillis
                }
                if (c.pressed) {
                    if (c.position != c.previousPosition) {
                        e.finger = c.position
                        e.hand.move(c.historical.map { point(c, it.position, it.uptimeMillis) } + point(c))
                    }
                } else {
                    e.finger = null
                    e.hand.up(e.view.toPicture(c.position))
                    ev.changes.forEach { it.consume() }
                    if (down.isNotEmpty()) do { val x = awaitPointerEvent() } while (x.changes.any { it.pressed })
                    return@awaitEachGesture
                }
            }
        } else {
            val both = ev.changes.filter { it.pressed && it.previousPressed }
            if (most == 2 || (!many && most == 1)) {
                if (both.isNotEmpty()) {
                    path += both.maxOf { (it.position - it.previousPosition).getDistance() }
                    if (path > slop) {
                        viewed = true
                        move(e, both)
                    }
                }
            } else if (both.isNotEmpty()) {
                path += both.maxOf { (it.position - it.previousPosition).getDistance() }
            }
            if (down.isEmpty()) {
                if (viewed) e.viewSettled()
                val fall = ev.changes.mapNotNull { c -> starts[c.id]?.let { c.position.y - it.y } }.maxOrNull() ?: 0f
                when {
                    path < slop * 1.6f && clock - began < TAP * 2 -> when (most) {
                        2 -> if (e.habits.twoFingerUndo) e.undo()
                        3 -> if (e.habits.threeFingerRedo) e.redo()
                        4 -> if (e.habits.fourFingerFocus) e.focus = !e.focus
                    }
                    e.habits.swipeClipboard && most == 3 && fall > 60.dp.toPx() -> e.clipboardAsked = true
                }
            }
        }
        ev.changes.forEach { it.consume() }
        if (down.isEmpty()) return@awaitEachGesture
    }
}

private fun move(e: Editor, fingers: List<PointerInputChange>) {
    fun middle(f: (PointerInputChange) -> Offset) = fingers.fold(Offset.Zero) { s, c -> s + f(c) } / fingers.size.toFloat()
    val from = middle { it.previousPosition }
    val to = middle { it.position }
    if (fingers.size < 2) {
        e.view = when (e.tool) {
            Tool.RotateView -> {
                val centre = Offset(e.view.screen.width / 2, e.view.screen.height / 2)
                e.view.pinched(centre, centre, 1f, angle(from - centre, to - centre))
            }
            Tool.Zoom -> e.view.pinched(from, from, exp((from.y - to.y) / 300f), 0f)
            else -> e.view.pinched(from, to, 1f, 0f)
        }
    } else {
        val a = fingers[1].previousPosition - fingers[0].previousPosition
        val b = fingers[1].position - fingers[0].position
        val zoom = if (a.getDistance() > 1f) b.getDistance() / a.getDistance() else 1f
        e.view = e.view.pinched(from, to, if (e.habits.pinch) zoom else 1f, if (e.habits.twist) angle(a, b) else 0f)
    }
    if (!e.habits.overscroll) e.view = e.view.inSight()
    e.look()
}

private fun angle(a: Offset, b: Offset): Float {
    if (a.getDistanceSquared() < 1f || b.getDistanceSquared() < 1f) return 0f
    return (atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y) * 180 / PI).toFloat()
}

private const val REST = 550L
private const val FRAMES = 50L
private const val EARLY = 160L
private const val TAP = 200L
