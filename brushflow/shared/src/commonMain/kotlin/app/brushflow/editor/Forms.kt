package app.brushflow.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import app.brushflow.engine.Layer
import app.brushflow.engine.Param
import app.brushflow.engine.words
import app.brushflow.ui.Choice
import app.brushflow.ui.Label
import app.brushflow.ui.LocalFont
import app.brushflow.ui.LocalPalette
import app.brushflow.ui.MainButton
import app.brushflow.ui.Picker
import app.brushflow.ui.Strong
import app.brushflow.ui.ValueSlider
import app.brushflow.ui.shade
import app.brushflow.ui.style
import app.brushflow.ui.tap
import androidx.compose.ui.graphics.Color
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.put
import kotlin.math.roundToInt
import app.brushflow.ui.Grid
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.width

/** A text field on a control surface. The keypad comes only when it is tapped. */
@Composable
fun Field(value: String, name: String, modifier: Modifier = Modifier, number: Boolean = false, lines: Int = 1, focus: Boolean = false, unit: String = "", onDone: () -> Unit = {}, onChange: (String) -> Unit) {
    val p = LocalPalette.current
    val manager = LocalFocusManager.current
    val me = remember { FocusRequester() }
    if (focus) LaunchedEffect(Unit) { me.requestFocus() }
    Column(modifier.clip(RoundedCornerShape(16.dp)).background(p.control).tap(name) { me.requestFocus() }.heightIn(min = 50.dp).padding(horizontal = 12.dp, vertical = 6.dp), Arrangement.spacedBy(2.dp, Alignment.CenterVertically)) {
        if (name.isNotEmpty()) Label(name, size = 13, colour = p.secondary)
        Row(horizontalArrangement = Arrangement.spacedBy(if (unit == "%" || unit == "°") 0.dp else 4.dp)) {
        BasicTextField(
            value, onChange, (if (unit.isEmpty()) Modifier.weight(1f) else Modifier.width(IntrinsicSize.Min)).focusRequester(me),
            textStyle = style(14, FontWeight.SemiBold).copy(color = p.text, fontFamily = LocalFont.current),
            singleLine = lines == 1, maxLines = lines, cursorBrush = SolidColor(p.accent),
            keyboardOptions = KeyboardOptions(keyboardType = if (number) KeyboardType.Decimal else KeyboardType.Text, imeAction = if (lines == 1) ImeAction.Done else ImeAction.Default),
            keyboardActions = KeyboardActions(onDone = { manager.clearFocus(); onDone() }),
        )
        if (unit.isNotEmpty()) Label(unit, size = 14, weight = FontWeight.SemiBold)
        }
    }
}

/** A number that can be typed. While it isn't being typed it shows [value]. */
@Composable
fun NumberField(name: String, value: Float, modifier: Modifier = Modifier, unit: String = "", digits: Int = 1, onChange: (Float) -> Unit) {
    var typed by remember { mutableStateOf<String?>(null) }
    fun text(v: Float) = if (digits == 1) number(v).toString().removeSuffix(".0") else fixed(v, digits).replace('−', '-')
    // What the user typed stays as typed while it still says the same number.
    val shown = typed?.takeIf { t -> t.toFloatOrNull()?.let { kotlin.math.abs(it - value) < (if (digits == 1) .06f else .006f) } ?: true } ?: text(value)
    Field(shown, name, modifier, number = true, unit = unit, onDone = { typed = null }) { t ->
        typed = t
        t.toFloatOrNull()?.let(onChange)
    }
}

/** A labelled value that opens the list of [all]. */
@Composable
fun ChoicePicker(name: String, value: String, all: List<String>, modifier: Modifier = Modifier, label: (String) -> String = ::words, onPick: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box(modifier) {
        Picker(name, label(value), Modifier.fillMaxWidth()) { open = true }
        if (open) ChoiceList(all.map(label), label(value), { open = false }) { w -> onPick(all.first { label(it) == w }) }
    }
}

/** Fields and pickers in rows of two. */
@Composable
fun Pairs(vararg all: @Composable (Modifier) -> Unit) = Grid(all.toList(), 2) { f, m -> f(m) }

/** What a form holds: the engine's own values and what the user changed. */
class FormState(val start: JsonObject = JsonObject(emptyMap())) {
    var values by mutableStateOf<Map<String, JsonElement>>(emptyMap())
    fun now(name: String): JsonPrimitive? = (values[name] ?: start[name]) as? JsonPrimitive
}

/** Ranges with a very long end get a curve, so small values stay easy to hit. */
fun curveOf(s: Param.Number) = if (s.from >= 0 && s.to > 400) 3f else 1f

/** A value as the engine takes it. */
fun Param.Number.value(x: Float) = if (whole) JsonPrimitive(x.roundToInt()) else JsonPrimitive((x * 100).roundToInt() / 100f)

/**
 * Sliders, switches and choices for the settings of a command. [onChange] gets only what differs from the engine's own
 * defaults, and whether the finger has lifted.
 */
@Composable
fun ParamForm(all: List<Param>, state: FormState, part: Modifier = Modifier, onChange: (Map<String, JsonElement>, Boolean) -> Unit) {
    fun now(name: String) = state.now(name)
    fun put(name: String, v: JsonPrimitive, last: Boolean) {
        state.values = state.values + (name to v)
        onChange(state.values, last)
    }
    for (s in all) when (s) {
        is Param.Number -> {
            val v = now(s.name)?.floatOrNull ?: s.start
            val curve = curveOf(s)
            fun text(x: Float) = (if (s.whole) x.roundToInt().toString() else ((x * 100).roundToInt() / 100f).toString().removeSuffix(".0")) + s.unit
            ValueSlider(words(s.name), v, s.from..s.to, part, curve = curve, text = ::text, onDone = { onChange(state.values, true) }) { put(s.name, s.value(it), false) }
        }
        is Param.Free -> {
            var text by remember(state) { mutableStateOf((now(s.name)?.contentOrNull ?: s.start?.toString()?.removeSuffix(".0")).orEmpty()) }
            Field(text, words(s.name) + s.unit.trim().let { if (it.isEmpty()) "" else " ($it)" }, Modifier.fillMaxWidth(), number = true) { t ->
                text = t
                t.toFloatOrNull()?.let { put(s.name, JsonPrimitive(if (it % 1 == 0f) it.toLong() else it), true) }
            }
        }
        is Param.Switch -> {
            val on = now(s.name)?.booleanOrNull ?: s.start
            Choice(words(s.name), Modifier.fillMaxWidth(), on = on) { put(s.name, JsonPrimitive(!on), true) }
        }
        is Param.Choice -> {
            var open by remember { mutableStateOf(false) }
            val v = now(s.name)?.contentOrNull ?: s.start
            Box {
                Picker(words(s.name), v?.let(::words) ?: "As it is", Modifier.fillMaxWidth()) { open = true }
                if (open) ChoiceList(s.all.map(::words), v?.let(::words).orEmpty(), { open = false }) { w -> put(s.name, JsonPrimitive(s.all.first { words(it) == w }), true) }
            }
        }
        is Param.Text -> {
            var text by remember(state) { mutableStateOf(now(s.name)?.contentOrNull ?: s.start) }
            Field(text, words(s.name), Modifier.fillMaxWidth()) { text = it; put(s.name, JsonPrimitive(it), true) }
        }
        is Param.Colour -> Unit
    }
}

/** A window in the middle of the screen over a dimmed picture. */
@Composable
fun Window(title: String, close: () -> Unit, wide: Int = 420, content: @Composable () -> Unit) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(26.dp)
    Popup(Alignment.Center, onDismissRequest = close, properties = PopupProperties(focusable = true)) {
        Column(
            Modifier.padding(24.dp).widthIn(max = wide.dp).fillMaxWidth().shade(34.dp, 10.dp, .6f, shape).clip(shape).background(p.panel).padding(22.dp),
            Arrangement.spacedBy(14.dp),
        ) {
            Label(title, size = 18, weight = Strong)
            Column(Modifier.heightIn(max = 560.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(12.dp)) { content() }
        }
    }
}

@Composable
fun WindowButtons(yes: String, close: () -> Unit, act: () -> Unit) = Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp, Alignment.End)) {
    val p = LocalPalette.current
    Box(Modifier.height(48.dp).clip(RoundedCornerShape(24.dp)).background(p.control).tap(onTap = close).padding(horizontal = 20.dp), Alignment.Center) {
        Label("Cancel", size = 15, weight = Strong)
    }
    MainButton(yes) { close(); act() }
}

@Composable
fun RenameLayer(e: Editor, l: Layer, close: () -> Unit) = Window("Rename layer", close) {
    var name by remember { mutableStateOf(l.name) }
    fun save() { if (name.isNotBlank() && name != l.name) e.props(l.id) { put("name", name.trim()) } }
    Field(name, "Name", Modifier.fillMaxWidth(), onDone = { close(); save() }) { name = it }
    WindowButtons("Rename", close, ::save)
}
