import ExpoModulesCore
import UIKit

struct RibbonDrift: Record {
  @Field var start: Double = 0
  @Field var duration: Double = 0
  @Field var frames: [Double] = []
}

// Keep the SVG in its own, unchanged backing store. Core Animation interpolates
// the parent transform about the center without an app-side display link.
final class RibbonView: ExpoView {
  private var lastSize = CGSize.zero
  var drift = RibbonDrift() {
    didSet { update() }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    if bounds.size != lastSize { update() }
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    update()
  }

  private func update() {
    lastSize = bounds.size
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    defer { CATransaction.commit() }
    layer.removeAnimation(forKey: "drift")
    layer.sublayerTransform = CATransform3DIdentity
    let frames = drift.frames
    guard let window, !bounds.isEmpty, frames.count >= 5, frames.count % 5 == 0 else { return }
    func transform(_ i: Int) -> CATransform3D {
      CATransform3DMakeAffineTransform(CGAffineTransform(
        a: 1, b: frames[i], c: frames[i+1], d: frames[i+2],
        tx: frames[i+3] * bounds.width, ty: frames[i+4] * bounds.height))
    }
    layer.sublayerTransform = transform(0)
    guard drift.duration > 0, frames.count > 5 else { return }
    let animation = CAKeyframeAnimation(keyPath: "sublayerTransform")
    animation.values = stride(from: 0, to: frames.count, by: 5).map {
      NSValue(caTransform3D: transform($0))
    }
    animation.calculationMode = .linear
    animation.duration = drift.duration / 1000
    animation.repeatCount = .infinity
    // Account for dispatch just once. The compositor uses monotonic time.
    let age = Date().timeIntervalSince1970 - drift.start / 1000
    animation.beginTime = layer.convertTime(CACurrentMediaTime(), from: nil)
      - max(0, age).truncatingRemainder(dividingBy: animation.duration)
    let fps = Float(window.screen.maximumFramesPerSecond)
    animation.preferredFrameRateRange = CAFrameRateRange(minimum: min(60, fps), maximum: fps, preferred: fps)
    layer.add(animation, forKey: "drift")
  }
}
