package app.brushflow.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import app.brushflow.res.Res
import app.brushflow.res.inter_bold
import app.brushflow.res.inter_medium
import app.brushflow.res.inter_regular
import app.brushflow.res.inter_semibold
import app.brushflow.res.inter_strong
import org.jetbrains.compose.resources.Font

/** The colours of the agreed design, one set for dark and one for light. */
@Immutable
class Palette(
    val light: Boolean,
    val background: Color,
    val panel: Color,
    val control: Color,
    val text: Color,
    val secondary: Color,
    val selectedRow: Color,
    val surround: Color,
    val track: Color,
    val fill: Color,
    val knob: Color,
) {
    val accent = Color(0xFFFFC53D)
    val onAccent = Color(0xFF292D37)

    /** The same with another grey around the picture. */
    fun around(c: Color?) = if (c == null) this else Palette(light, background, panel, control, text, secondary, selectedRow, c, track, fill, knob)
}

val Dark = Palette(
    light = false,
    background = Color(0xFF1B1E25),
    panel = Color(0xFF292D37),
    control = Color(0xFF383D49),
    text = Color(0xFFFDF6E6),
    secondary = Color(0xFFBCBFC8),
    selectedRow = Color(0xFF50472D),
    surround = Color(0xFF414141),
    track = Color(0xFF565C6B),
    fill = Color(0xFFFFC53D),
    knob = Color(0xFFFDF6E6),
)

val Light = Palette(
    light = true,
    background = Color(0xFFF5EEDD),
    panel = Color(0xFFFFFCF5),
    control = Color(0xFFF5EEDE),
    text = Color(0xFF292D37),
    secondary = Color(0xFF5D606A),
    selectedRow = Color(0xFFFFE7AE),
    surround = Color(0xFFD2D2D2),
    track = Color(0xFFDFD6C2),
    fill = Color(0xFF292D37),
    knob = Color(0xFFFFC53D),
)

val LocalPalette = staticCompositionLocalOf { Dark }
val LocalFont = staticCompositionLocalOf<FontFamily> { FontFamily.Default }

/** The design's extra bold weight, between semibold and bold. */
val Strong = FontWeight(650)

@Composable
fun BrushFlowTheme(light: Boolean, surround: Color? = null, content: @Composable () -> Unit) {
    val inter = FontFamily(
        Font(Res.font.inter_regular, FontWeight.Normal),
        Font(Res.font.inter_medium, FontWeight.Medium),
        Font(Res.font.inter_semibold, FontWeight.SemiBold),
        Font(Res.font.inter_strong, Strong),
        Font(Res.font.inter_bold, FontWeight.Bold),
    )
    CompositionLocalProvider(LocalPalette provides (if (light) Light else Dark).around(surround), LocalFont provides inter, content = content)
}

fun style(size: Int, weight: FontWeight = FontWeight.Normal) = TextStyle(fontSize = size.sp, fontWeight = weight)
