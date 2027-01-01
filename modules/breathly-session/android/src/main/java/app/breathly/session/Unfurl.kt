package app.breathly.session

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ComposeShader
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.Shader
import android.os.Build
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

// Render 56 connected strips with a transparent fringe, like the Metal view.
// Texture X follows the screen-space gradient. Texture Y measures coverage
// across a strand. Degenerate triangles separate adjacent strips.
internal class Unfurl {
  private companion object {
    const val N = 128
    const val LAST = 55
    const val STEP = 2 * PI / N
    val x = FloatArray(N) { cos(STEP * it).toFloat() }
    val y = FloatArray(N) { sin(STEP * it).toFloat() }
    val c8 = FloatArray(N) { cos(8 * STEP * it).toFloat() }
    val s8 = FloatArray(N) { sin(8 * STEP * it).toFloat() }
    val c4 = FloatArray(N) { cos(4 * STEP * it).toFloat() }
    val s4 = FloatArray(N) { sin(4 * STEP * it).toFloat() }
  }

  private val mesh = Build.VERSION.SDK_INT >= 29
  private val vertices = FloatArray(4 * (LAST + 1) * (N + 2))
  private val uv = if (mesh) FloatArray(vertices.size) else null
  private val skin = Path()
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val strands = Paint()
  private var gx = 0f
  private var gy = 0f
  private var offset = 0f

  fun colors(stops: IntArray) {
    val dark = stops.size == 5
    val colors = stops.copyOfRange(0, 5)
    val ax = if (dark) 86f else 85f
    val ay = if (dark) 366f else 380f
    val bx = if (dark) 439f else 426f
    val by = if (dark) 157f else 147f
    val length2 = (bx-ax)*(bx-ax) + (by-ay)*(by-ay)
    gx = (bx-ax)/length2
    gy = (by-ay)/length2
    offset = -ax*gx - ay*gy
    paint.shader = LinearGradient(ax, ay, bx, by, colors, null, Shader.TileMode.CLAMP)
    paint.alpha = if (dark) 92 else 59
    strands.alpha = 176
    if (mesh) {
      val tint = LinearGradient(0f, 0f, 1f, 0f, colors, null, Shader.TileMode.CLAMP)
      val edge = LinearGradient(0f, 0f, 0f, 1f,
        intArrayOf(Color.TRANSPARENT, Color.WHITE, Color.WHITE, Color.TRANSPARENT),
        floatArrayOf(0f, .22f, .78f, 1f), Shader.TileMode.CLAMP)
      strands.shader = ComposeShader(tint, edge, PorterDuff.Mode.DST_IN)
    } else {
      // Hardware Canvas supports drawVertices from API 29.
      strands.shader = paint.shader
      strands.isAntiAlias = true
      strands.strokeWidth = 2.1f
    }
  }

  private fun smooth(t: Double): Double {
    val v = t.coerceIn(0.0, 1.0)
    return v*v*(3-2*v)
  }

  fun draw(canvas: Canvas, q: Double, drift: Double) {
    val open = smooth(q / .99)
    val depth = .48 + .52 * smooth(q / .52)
    var k = 0
    skin.rewind()
    skin.fillType = Path.FillType.EVEN_ODD
    for (j in 0..LAST) {
      val u = j.toDouble() / LAST
      val r = (117*open*(1-u) + (98 + 94*q)*u).toFloat()
      val amp = ((9 + 26*q)*u + 8*open*(1-u)) * depth
      val angle = 8 * (.19 + (1.38 - .63*q)*(1-u) - .52*(1-q) + .07*drift)
      val co = (amp * cos(angle)).toFloat()
      val si = (amp * sin(angle)).toFloat()
      val breeze = ((1-u)*open*6).toFloat()
      val outline = j == 0 || j == LAST
      var a = 256f + r + co
      var b = 256f
      if (outline) skin.moveTo(a, b)
      for (i in 0..N) {
        val n = i and (N-1)
        val radius = r + c8[n]*co + s8[n]*si
        val nx = 256f + radius*x[n] + breeze*s4[n]
        val ny = 256f + radius*y[n]
        if (uv != null) {
          val slope = 8f*(c8[n]*si - s8[n]*co)
          val tx = x[n]*slope - y[n]*radius + 4f*breeze*c4[n]
          val ty = y[n]*slope + x[n]*radius
          // A 2.1-unit core including a soft, ~1-pixel edge on either side.
          val width = 1.35f / sqrt(tx*tx + ty*ty).coerceAtLeast(.001f)
          val dx = width*ty
          val dy = -width*tx
          val t = nx*gx + ny*gy + offset
          // Repeat the first and last vertex to lift the pen between strands.
          if (i == 0) {
            vertices[k++] = nx - dx
            vertices[k++] = ny - dy
          }
          vertices[k] = nx - dx
          uv[k++] = t
          vertices[k] = ny - dy
          uv[k++] = 0f
          vertices[k] = nx + dx
          uv[k++] = t
          vertices[k] = ny + dy
          uv[k++] = 1f
          if (i == N) {
            vertices[k++] = nx + dx
            vertices[k++] = ny + dy
          }
        } else if (i != 0) {
          vertices[k++] = a
          vertices[k++] = b
          vertices[k++] = nx
          vertices[k++] = ny
          a = nx
          b = ny
        }
        if (outline && i != 0) skin.lineTo(nx, ny)
      }
      if (outline) skin.close()
    }
    canvas.drawPath(skin, paint)
    if (uv == null) canvas.drawLines(vertices, 0, k, strands)
    else canvas.drawVertices(Canvas.VertexMode.TRIANGLE_STRIP, k, vertices, 0, uv, 0,
      null, 0, null, 0, 0, strands)
  }
}
