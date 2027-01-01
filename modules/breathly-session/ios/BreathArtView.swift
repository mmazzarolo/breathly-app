import ExpoModulesCore
import UIKit

final class BreathArtView: ExpoView {
  private let surface = CAMetalLayer()
  private var renderer: Unfurl?
  private var uniforms = [SIMD4<Float>](repeating: .zero, count: 6)
  private var fallback: CAGradientLayer?
  private var display: CADisplayLink?
  private var start = 0.0
  private var duration = 0.0
  private var origin = 0.0
  private var fixedDrift = 0.0
  private var misses = 0
  private var baseAlpha: Float = 0
  private var palette: [UIColor] = []

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isUserInteractionEnabled = false
    surface.isOpaque = false
    surface.pixelFormat = .bgra8Unorm
    surface.framebufferOnly = true
    layer.addSublayer(surface)
    let notifications = NotificationCenter.default
    notifications.addObserver(self, selector: #selector(stop), name: UIApplication.willResignActiveNotification, object: nil)
    notifications.addObserver(self, selector: #selector(update), name: UIApplication.didBecomeActiveNotification, object: nil)
    Unfurl.prepare { [weak self] gpu in
      guard let self else { return }
      self.renderer = gpu
      self.surface.device = gpu?.device
      if gpu == nil { self.installFallback() }
      self.setNeedsLayout()
    }
  }

  func colors(_ colors: [UIColor]) {
    guard colors.count == 5 || colors.count == 10 else { return }
    palette = Array(colors.prefix(5))
    baseAlpha = colors.count == 5 ? 0.36 : 0.23
    for (i, color) in palette.enumerated() {
      var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
      color.getRed(&r, green: &g, blue: &b, alpha: &a)
      uniforms[i+1] = SIMD4(Float(r), Float(g), Float(b), 1)
    }
    fallback?.colors = palette.map { $0.cgColor }
    update()
  }

  func pose(_ values: [Double]) {
    origin = values.first ?? 0
    fixedDrift = values.count == 2 ? values[1] : 0
    duration = values.count == 3 ? values[1] / 1000 : 0
    if duration > 0 {
      start = CACurrentMediaTime() - (Date().timeIntervalSince1970 - values[2] / 1000)
    }
    update()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    guard let window, !bounds.isEmpty else { return }
    let pixels = min(1280, (bounds.width * window.screen.scale).rounded())
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    surface.frame = bounds
    surface.contentsScale = window.screen.scale
    surface.drawableSize = CGSize(width: pixels, height: pixels)
    fallback?.frame = bounds
    CATransaction.commit()
    update()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil { stop() } else { setNeedsLayout() }
  }

  @objc private func update() {
    guard let window, !bounds.isEmpty, baseAlpha > 0,
          renderer != nil || fallback != nil, UIApplication.shared.applicationState == .active else { return }
    drawPose(at: CACurrentMediaTime())
    guard display == nil, duration > 0 || misses > 0 else { return }
    let link = CADisplayLink(target: self, selector: #selector(frame(_:)))
    let fps = Float(window.screen.maximumFramesPerSecond)
    link.preferredFrameRateRange = CAFrameRateRange(minimum: min(60, fps), maximum: fps, preferred: fps)
    link.add(to: .main, forMode: .common)
    display = link
  }

  @objc private func stop() {
    display?.invalidate()
    display = nil
  }

  @objc private func frame(_ link: CADisplayLink) {
    drawPose(at: link.targetTimestamp)
  }

  private func drawPose(at time: Double) {
    let p = duration > 0 ? min(1, max(0, (time - start) / duration)) : 0
    let spread = 0.5 - 0.5 * cos(Double.pi * p)
    let q = duration == 0 ? origin : (origin == 0 ? spread : 1 - spread)
    let drift = duration == 0 ? fixedDrift : 4*q*(1-q)*(origin == 0 ? 1 : -2.0/3)
    if let renderer {
      uniforms[0] = SIMD4(Float(q), Float(drift), 512 / max(1, Float(surface.drawableSize.width)), baseAlpha)
      if !renderer.draw(surface: surface, uniforms: uniforms) {
        misses += 1
        if misses < 4 { return }
        installFallback()
      }
    }
    misses = 0
    if let fallback { drawFallback(fallback, q, drift) }
    if duration == 0 || p >= 1 { stop() }
  }

  // A low-density vector version for devices where a Metal surface is unavailable.
  private func installFallback() {
    renderer = nil
    surface.removeFromSuperlayer()
    let tint = CAGradientLayer()
    tint.colors = palette.map { $0.cgColor }
    tint.startPoint = CGPoint(x: 0.17, y: 0.74)
    tint.endPoint = CGPoint(x: 0.83, y: 0.29)
    let mask = CAShapeLayer()
    mask.fillColor = nil
    mask.strokeColor = UIColor.white.withAlphaComponent(0.82).cgColor
    tint.mask = mask
    tint.frame = bounds
    fallback = tint
    layer.addSublayer(tint)
  }

  private func drawFallback(_ tint: CAGradientLayer, _ q: Double, _ drift: Double) {
    guard let mask = tint.mask as? CAShapeLayer else { return }
    let t = min(1, q/0.99), v = min(1, q/0.52)
    let open = t*t*(3-2*t)
    let size = bounds.width/512
    let path = CGMutablePath()
    for j in 0...23 {
      let u = Double(j)/23
      let r = 117*open*(1-u)+(98+94*q)*u
      let amp = ((9+26*q)*u+8*open*(1-u))*(0.48+0.52*v*v*(3-2*v))
      let angle = 0.19+(1.38-0.63*q)*(1-u)-0.52*(1-q)+0.07*drift
      for k in 0..<96 {
        let a = Double(k)*Double.pi/48
        let radius = r+amp*cos(8*(a-angle))
        let x = cos(a)*radius+(1-u)*open*6*sin(a*4)
        let point = CGPoint(x: (256+x)*size, y: (256+sin(a)*radius)*size)
        if k == 0 { path.move(to: point) } else { path.addLine(to: point) }
      }
      path.closeSubpath()
    }
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    mask.frame = tint.bounds
    mask.lineWidth = size*3.8
    mask.path = path
    CATransaction.commit()
  }
}
