package app.breathly.session

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Shader
import android.os.SystemClock
import androidx.core.graphics.PathParser
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.views.ExpoView
import java.lang.ref.WeakReference
import kotlin.math.*

// The home view owns the pixels. A session with exactly the same geometry,
// density and palette can reuse them without parsing or stroking another SVG.
private class Ribbon(
  val path: String, val palette: IntArray, val factors: List<Double>, val bitmap: Bitmap
)
private var recent: WeakReference<Ribbon>? = null

class RibbonDrift : Record {
  @Field var start = 0.0
  @Field var duration = 0.0
  @Field var frames = emptyList<Double>()
}

class BreathArtView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private var flower: Unfurl? = null
  private var fixedDrift = 0.0
  private var palette = IntArray(0)
  private var ribbon: Ribbon? = null
  private val ribbonPaint = Paint(Paint.FILTER_BITMAP_FLAG)
  private val matrix = Matrix()
  private val affine = floatArrayOf(1f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 1f)
  private var frames = FloatArray(0)
  private var period = 0.0
  private var driftStart = 0.0
  var strandPath: String? = null
  var factors = emptyList<Double>()
  private var origin = 0.0
  private var duration = 0.0
  private var start = 0.0

  init {
    setWillNotDraw(false)
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  fun colors(stops: IntArray) {
    if (palette.contentEquals(stops)) return
    palette = stops
    if (stops.size != 5 && stops.size != 10) return
    flower?.colors(stops)
  }

  fun drift(value: RibbonDrift) {
    frames = FloatArray(value.frames.size) { value.frames[it].toFloat() }
    period = if (frames.size > 5) value.duration else 0.0
    driftStart = SystemClock.uptimeMillis() - (System.currentTimeMillis() - value.start)
  }

  // Decode the original phase start once on delivery. Frame timing thereafter
  // is monotonic. A static pose never schedules another draw.
  fun pose(values: List<Double>) {
    origin = values.firstOrNull() ?: 0.0
    fixedDrift = if (values.size == 2) values[1] else 0.0
    duration = values.getOrNull(1) ?: 0.0
    if (duration > 0 && values.size == 3) {
      start = SystemClock.uptimeMillis() - (System.currentTimeMillis() - values[2])
    } else duration = 0.0
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (width <= 0 || height <= 0 || (palette.size != 5 && palette.size != 10)) return
    val path = strandPath
    if (path != null && factors.size == 2) {
      drawRibbon(canvas, path)
      return
    }
    val scale = min(width, height) / 512f
    canvas.save()
    canvas.translate((width - scale * 512) / 2, (height - scale * 512) / 2)
    canvas.scale(scale, scale)
    var value = origin
    var twist = fixedDrift
    if (duration > 0) {
      val p = ((drawingTime - start) / duration).coerceIn(0.0, 1.0)
      val spread = .5 - .5 * cos(PI * p)
      value = if (origin == 0.0) spread else 1 - spread
      twist = 4*value*(1-value)*(if (origin == 0.0) 1.0 else -2.0/3)
      if (p < 1 && isShown && windowVisibility == VISIBLE) postInvalidateOnAnimation()
    }
    val art = flower ?: Unfurl().also { it.colors(palette); flower = it }
    art.draw(canvas, value, twist)
    canvas.restore()
  }

  private fun drawRibbon(canvas: Canvas, path: String) {
    // Continue the path beyond the viewport so tilting never exposes a seam.
    val pad = (width + 19) / 20
    val bitmapWidth = width + 2 * pad
    val cached = ribbon ?: recent?.get()
    val current = if (cached != null && cached.bitmap.width == bitmapWidth && cached.bitmap.height == height &&
      path == cached.path && factors == cached.factors && palette.contentEquals(cached.palette)) {
      cached
    } else {
      val sx = factors[0].toFloat()
      val sy = factors[1].toFloat()
      val cx = sx * 200
      val scale = min(width / (2 * cx), height / 400f)
      val bitmap = Bitmap.createBitmap(bitmapWidth, height, Bitmap.Config.ARGB_8888)
      val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = sx
        shader = LinearGradient(cx - 210 * sx, 200 - 67 * sy, cx + 210 * sx, 200 + 5 * sy,
          palette.copyOfRange(0, 5), null, Shader.TileMode.CLAMP)
        alpha = if (palette.size == 5) 230 else 224
      }
      val surface = Canvas(bitmap)
      surface.translate(bitmapWidth / 2f - cx * scale, height / 2f - 200 * scale)
      surface.scale(scale, scale)
      surface.drawPath(PathParser.createPathFromPathData(path), paint)
      Ribbon(path, palette, factors, bitmap).also { recent = WeakReference(it) }
    }
    ribbon = current
    if (frames.size < 5 || frames.size % 5 != 0) {
      canvas.drawBitmap(current.bitmap, -pad.toFloat(), 0f, null)
      return
    }

    // Only the texture moves. Reuse the same matrix, paint and pixel buffer
    // on every vsync, including the fractional positions between keyframes.
    val progress = if (period > 0) max(0.0, drawingTime - driftStart) % period / period else 0.0
    val sample = progress * (frames.size / 5 - 1)
    val base = sample.toInt() * 5
    val next = min(base + 5, frames.size - 5)
    val fraction = (sample - sample.toInt()).toFloat()
    fun lerp(k: Int) = frames[base + k] + fraction * (frames[next + k] - frames[base + k])
    val b = lerp(0)
    val c = lerp(1)
    val d = lerp(2)
    affine[1] = c
    affine[2] = lerp(3) * width - pad - c * height / 2
    affine[3] = b
    affine[4] = d
    affine[5] = lerp(4) * height - b * bitmapWidth / 2 + (1f - d) * height / 2
    matrix.setValues(affine)
    canvas.drawBitmap(current.bitmap, matrix, ribbonPaint)
    if (period > 0 && isShown && windowVisibility == VISIBLE) postInvalidateOnAnimation()
  }
}
