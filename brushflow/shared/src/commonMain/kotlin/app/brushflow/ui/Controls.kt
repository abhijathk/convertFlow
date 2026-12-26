package app.brushflow.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.brushflow.icons.Icon
import app.brushflow.icons.LineIcon
import app.brushflow.icons.Lines
import kotlin.math.roundToInt

@Composable
fun Label(
    text: String,
    modifier: Modifier = Modifier,
    size: Int = 14,
    weight: FontWeight = FontWeight.Normal,
    colour: Color = LocalPalette.current.text,
    lines: Int = 1,
    align: TextAlign = TextAlign.Start,
    more: TextStyle.() -> TextStyle = { this },
) = BasicText(
    text,
    modifier,
    style(size, weight).copy(color = colour, fontFamily = LocalFont.current, textAlign = align).more(),
    maxLines = lines,
    overflow = TextOverflow.Ellipsis,
)

/** A tap target without a ripple: the design shows a press by the state it leads to. */
@Composable
fun Modifier.tap(name: String? = null, enabled: Boolean = true, onLong: (() -> Unit)? = null, onTap: () -> Unit): Modifier {
    val source = remember { MutableInteractionSource() }
    val named = if (name != null) semantics { contentDescription = name } else this
    return if (onLong == null) named.clickable(source, null, enabled, role = Role.Button, onClick = onTap)
    else named.combined(source, enabled, onLong, onTap)
}

/** Pale while it can't be used. The layer stays when it can: Compose loses what is drawn behind one that comes and goes. */
fun Modifier.pale(on: Boolean) = graphicsLayer { alpha = if (on) .4f else 1f }

/** 48 × 48, an icon in the middle. */
@Composable
fun IconButton(
    icon: Icon,
    name: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    on: Boolean = false,
    shape: Shape = RoundedCornerShape(16.dp),
    ground: Color = Color.Transparent,
    iconSize: Dp = 22.dp,
    ink: Color? = null,
    onTap: () -> Unit,
) {
    val p = LocalPalette.current
    Box(
        modifier.size(48.dp).clip(shape).background(if (on) p.accent else ground).tap(name, enabled, onTap = onTap),
        Alignment.Center,
    ) { LineIcon(icon, ink ?: if (on) p.onAccent else p.text, iconSize, Modifier.pale(!enabled)) }
}

/** The rounded group behind header buttons. */
@Composable
fun Pill(content: @Composable RowScope.() -> Unit) = Row(
    Modifier.clip(RoundedCornerShape(26.dp)).background(LocalPalette.current.panel).padding(horizontal = 4.dp),
    verticalAlignment = Alignment.CenterVertically,
    content = content,
)

/** The yellow main button. */
@Composable
fun MainButton(text: String, icon: Icon? = null, modifier: Modifier = Modifier, enabled: Boolean = true, quiet: Boolean = false, onTap: () -> Unit) {
    val p = LocalPalette.current
    val ink = if (quiet) p.text else p.onAccent
    Row(
        modifier.height(48.dp).alpha(if (enabled) 1f else .5f).clip(RoundedCornerShape(24.dp)).background(if (quiet) p.panel else p.accent)
            .tap(enabled = enabled, onTap = onTap).padding(horizontal = 20.dp),
        Arrangement.spacedBy(9.dp, Alignment.CenterHorizontally),
        Alignment.CenterVertically,
    ) {
        if (icon != null) LineIcon(icon, ink, 18.dp)
        Label(text, size = 15, weight = Strong, colour = ink)
    }
}

/** A choice or an action in a panel: 48 high, yellow while it is on. */
@Composable
fun Choice(
    text: String,
    modifier: Modifier = Modifier,
    on: Boolean = false,
    enabled: Boolean = true,
    icon: Icon? = null,
    size: Int = 14,
    ground: Color = LocalPalette.current.control,
    side: Dp = 8.dp,
    new: Boolean = false,
    onLong: (() -> Unit)? = null,
    onTap: () -> Unit,
) {
    val p = LocalPalette.current
    val ink = if (on) p.onAccent else p.text
    Row(
        modifier.heightIn(min = 48.dp).clip(RoundedCornerShape(16.dp)).background(if (on) p.accent else ground)
            .tap(enabled = enabled, onLong = onLong, onTap = onTap).semantics { selected = on }
            .drawBehind { if (new) drawCircle(if (p.light) p.text else p.accent, 3.5.dp.toPx(), Offset(this.size.width - 8.5.dp.toPx(), 8.5.dp.toPx())) }
            .pale(!enabled).padding(horizontal = side, vertical = 6.dp),
        Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        Alignment.CenterVertically,
    ) {
        if (icon != null) LineIcon(icon, ink, 18.dp)
        Label(text, size = size, weight = FontWeight.SemiBold, colour = ink, lines = 3, align = TextAlign.Center)
    }
}

/** Tabs in one rounded bar. Without [fill] each tab is as wide as its text needs, and the rest is shared out. */
@Composable
fun <T> Tabs(
    all: List<T>,
    now: T,
    modifier: Modifier = Modifier,
    name: (T) -> String = { it.toString() },
    size: Int = 14,
    ground: Color = LocalPalette.current.control,
    side: Dp = 8.dp,
    onPick: (T) -> Unit,
) {
    val p = LocalPalette.current
    ShareRow(modifier.clip(RoundedCornerShape(26.dp)).background(ground).padding(horizontal = 2.dp)) {
        for (t in all) {
            val on = t == now
            Box(
                Modifier.widthIn(min = 48.dp).height(48.dp).clip(RoundedCornerShape(24.dp))
                    .background(if (on) p.accent else Color.Transparent)
                    .tap { onPick(t) }.semantics { selected = on; role = Role.Tab }.padding(horizontal = side),
                Alignment.Center,
            ) { Label(name(t), size = size, weight = FontWeight.SemiBold, colour = if (on) p.onAccent else p.secondary) }
        }
    }
}

/** A labelled value that opens a list. */
@Composable
fun Picker(label: String, value: String, modifier: Modifier = Modifier, onTap: () -> Unit) {
    val p = LocalPalette.current
    Row(
        modifier.height(50.dp).clip(RoundedCornerShape(16.dp)).background(p.control)
            .tap("$label, $value", onTap = onTap).padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f).padding(bottom = 1.dp), Arrangement.spacedBy(2.dp)) {
            Label(label, size = 13, colour = p.secondary)
            Label(value, size = 14, weight = FontWeight.SemiBold)
        }
        LineIcon(Lines.ChevronDown, p.text, 16.dp)
    }
}

/** A slider with its name and value above it. [value] and [range] are in the unit the user sees. */
@Composable
fun ValueSlider(
    label: String,
    value: Float,
    range: ClosedFloatingPointRange<Float>,
    modifier: Modifier = Modifier,
    curve: Float = 1f,
    text: (Float) -> String = { "${it.roundToInt()}%" },
    side: Dp = 12.dp,
    onDone: () -> Unit = {},
    onChange: (Float) -> Unit,
) {
    val p = LocalPalette.current
    Column(modifier.padding(horizontal = side)) {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
            Label(label, size = 13, colour = p.secondary)
            Label(text(value), size = 13, weight = FontWeight.SemiBold)
        }
        Slider(label, value, range, Modifier.overlap(8.dp, 12.dp), curve, onDone, onChange)
    }
}

/** The track and knob alone, 48 high to touch. [curve] above 1 gives small values more room. */
@Composable
fun Slider(
    name: String,
    value: Float,
    range: ClosedFloatingPointRange<Float>,
    modifier: Modifier = Modifier,
    curve: Float = 1f,
    onDone: () -> Unit = {},
    onChange: (Float) -> Unit,
) {
    val p = LocalPalette.current
    val change by rememberUpdatedState(onChange)
    val done by rememberUpdatedState(onDone)
    val span = range.endInclusive - range.start
    val part = ((value - range.start) / span).coerceIn(0f, 1f).pow(1 / curve)
    Box(
        modifier.fillMaxWidth().height(48.dp)
            .semantics {
                contentDescription = name
                progressBarRangeInfo = ProgressBarRangeInfo(value, range)
                setProgress { change(it.coerceIn(range)); done(); true }
            }
            .pointerInput(range, curve) {
                awaitEachGesture {
                    fun put(x: Float) = change(range.start + span * (x / size.width).coerceIn(0f, 1f).pow(curve))
                    val down = awaitFirstDown()
                    put(down.position.x)
                    down.consume()
                    drag(down.id) { put(it.position.x); it.consume() }
                    done()
                }
            }
            .drawBehind {
                val y = size.height / 2
                val h = 6.dp.toPx()
                val r = CornerRadius(h / 2)
                val x = size.width * part
                drawRoundRect(p.track, Offset(0f, y - h / 2), Size(size.width, h), r)
                drawRoundRect(p.fill, Offset(0f, y - h / 2), Size(x, h), r)
                drawCircle(p.knob, 12.dp.toPx(), Offset(x, y))
                drawCircle(p.fill, 10.5.dp.toPx(), Offset(x, y), style = Stroke(3.dp.toPx()))
            },
    )
}

private fun Float.pow(e: Float) = if (e == 1f) this else toDouble().let { kotlin.math.exp(kotlin.math.ln(it.coerceAtLeast(1e-9)) * e) }.toFloat()

/** One of the picture's colours. The one in use sits in the open Flow ring. */
@Composable
fun Swatch(colour: Color, on: Boolean, name: String, modifier: Modifier = Modifier, onTap: () -> Unit) {
    val ring = LocalPalette.current.text
    Box(
        modifier.size(48.dp).tap(name, onTap = onTap).semantics { selected = on }.drawBehind {
            if (on) {
                drawCircle(colour, 13.dp.toPx())
                flowRing(ring, 18.3.dp.toPx(), 3.4.dp.toPx())
            } else {
                drawCircle(colour, 16.dp.toPx())
                drawCircle(Color(0x73808080), 15.5.dp.toPx(), style = Stroke(1.dp.toPx()))
            }
        },
    )
}

@Composable
fun Heading(text: String, modifier: Modifier = Modifier) =
    Label(text, modifier, 13, FontWeight.SemiBold, LocalPalette.current.secondary)

/** A short handle that hides or shows a bar. */
@Composable
fun Handle(name: String, icon: Icon, upright: Boolean, modifier: Modifier, thick: Dp = if (upright) 28.dp else 24.dp, onTap: () -> Unit) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(thick / 2)
    Box(
        modifier.size(if (upright) thick else 96.dp, if (upright) 96.dp else thick)
            .shade(10.dp, 2.dp, .45f, shape).clip(shape).background(p.panel).tap(name, onTap = onTap),
        Alignment.Center,
    ) { LineIcon(icon, p.text, 16.dp) }
}

/** A message for a moment, on cream. */
@Composable
fun Note(text: String, modifier: Modifier = Modifier) = Box(
    modifier.shade(20.dp, 6.dp, .4f, RoundedCornerShape(14.dp)).clip(RoundedCornerShape(14.dp)).background(Color(0xFFFDF6E6))
        .padding(horizontal = 14.dp, vertical = 10.dp),
) { Label(text, size = 14, weight = FontWeight.SemiBold, colour = Color(0xFF292D37), lines = 3) }

@Composable
fun Dot(colour: Color, modifier: Modifier = Modifier) = Box(modifier.size(6.dp).background(colour, CircleShape))

@Composable
fun Modifier.outline(on: Boolean, radius: Dp) =
    if (on) border(2.dp, LocalPalette.current.accent, RoundedCornerShape(radius)) else this

val Tight: TextStyle.() -> TextStyle = { copy(letterSpacing = (-.3).sp) }

/** The switch alone. What it stands in takes the tap. */
@Composable
fun Switch(on: Boolean) {
    val p = LocalPalette.current
    Box(
        Modifier.size(46.dp, 28.dp).background(if (on) p.accent else p.track, RoundedCornerShape(14.dp)).padding(3.dp),
        if (on) Alignment.CenterEnd else Alignment.CenterStart,
    ) { Box(Modifier.size(22.dp).background(if (on) p.onAccent else Color(0xFFFDF6E6), CircleShape)) }
}

/** A setting that is on or off. */
@Composable
fun Toggle(text: String, on: Boolean, modifier: Modifier = Modifier, enabled: Boolean = true, onChange: (Boolean) -> Unit) {
    Row(
        modifier.fillMaxWidth().overlap(4.dp, 4.dp).heightIn(min = 48.dp).tap(enabled = enabled) { onChange(!on) }
            .semantics { role = Role.Switch; toggleableState = ToggleableState(on) }
            .pale(!enabled).padding(horizontal = 4.dp),
        Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
    ) {
        Label(text, Modifier.weight(1f), weight = FontWeight.Medium, lines = 2)
        Switch(on)
    }
}
