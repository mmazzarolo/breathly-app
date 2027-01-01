import ExpoModulesCore
import AVFoundation
import MediaPlayer
import UIKit

// One seekable track, including the preparation and the final decay. Each ms is
// exactly 32 bytes of 16 kHz mono PCM. Empty stretches are sparse file ranges.
private enum GuideError: Error { case invalid, failed }

private let sessionResources = Bundle.main.url(forResource: "BreathlyCues", withExtension: "bundle")
  .flatMap { Bundle(url: $0) }

private func makeTrack(_ url: URL, voice: String, times: [Int], indices: [Int]) throws {
  let names: [String]
  switch voice {
  case "laura", "paul", "maya", "theo":
    names = ["inhale", "hold", "exhale", "hold"].map { voice + $0 }
  case "bell":
    names = ["cuebell1", "holdbell", "cuebell2", "holdbell"]
  default: throw GuideError.invalid
  }
  guard times.count == indices.count, times.count >= 2,
        indices.last == 4, let end = times.last, (3000...3900000).contains(end),
        let bundle = sessionResources else { throw GuideError.invalid }
  let cues = try (names + ["endingbell1"]).map { name -> Data in
    guard let file = bundle.url(forResource: name, withExtension: "pcm") else { throw GuideError.invalid }
    return try Data(contentsOf: file)
  }
  let bytes = end * 32 + cues[4].count
  var header = Data()
  func tag(_ s: String) { header.append(contentsOf: s.utf8) }
  func write<T: FixedWidthInteger>(_ x: T) {
    withUnsafeBytes(of: x.littleEndian) { header.append(contentsOf: $0) }
  }
  tag("RIFF"); write(UInt32(36 + bytes)); tag("WAVEfmt "); write(UInt32(16))
  write(UInt16(1)); write(UInt16(1)); write(UInt32(16000)); write(UInt32(32000))
  write(UInt16(2)); write(UInt16(16)); tag("data"); write(UInt32(bytes))
  try header.write(to: url, options: .completeFileProtectionUntilFirstUserAuthentication)
  let file = try FileHandle(forWritingTo: url)
  defer { try? file.close() }
  var next = 0
  for (ms, index) in zip(times, indices) {
    guard ms >= 0, ms <= end, ms * 32 >= next, cues.indices.contains(index) else { throw GuideError.invalid }
    try file.seek(toOffset: UInt64(44 + ms * 32))
    try file.write(contentsOf: cues[index])
    next = ms * 32 + cues[index].count
  }
}

private final class Guide: NSObject, AVAudioPlayerDelegate {
  private let audio = AVAudioSession.sharedInstance()
  private var player: AVAudioPlayer?
  private var targets: [(MPRemoteCommand, Any)] = []
  private var file: URL?
  private var identity = ""
  private var state = "stopped"
  private var position = 0.0
  private var lastBreathEnd = 0.0
  private let render = DispatchQueue(label: "app.breathly.prepare", qos: .userInitiated)

  func start(_ id: String, _ voice: String, _ times: [Int], _ indices: [Int]) {
    finish("stopped")
    identity = id
    state = "preparing"
    position = 0
    lastBreathEnd = Double(times.last ?? 0) / 1000
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("breathly-\(UUID().uuidString).wav")
    render.async { [weak self] in
      let result = Result { try makeTrack(url, voice: voice, times: times, indices: indices) }
      DispatchQueue.main.async {
        guard let self, self.identity == id, self.state == "preparing" else {
          try? FileManager.default.removeItem(at: url)
          return
        }
        self.file = url
        do {
          try result.get()
          try self.audio.setCategory(.playback, mode: .default)
          let player = try AVAudioPlayer(contentsOf: url)
          self.player = player
          player.delegate = self
          self.observe()
          try self.play()
        } catch { self.finish("failed") }
      }
    }
  }

  private func observe() {
    let events = NotificationCenter.default
    events.addObserver(self, selector: #selector(interrupted), name: AVAudioSession.interruptionNotification, object: audio)
    events.addObserver(self, selector: #selector(rerouted), name: AVAudioSession.routeChangeNotification, object: audio)
    events.addObserver(self, selector: #selector(reset), name: AVAudioSession.mediaServicesWereResetNotification, object: nil)
    let controls = MPRemoteCommandCenter.shared()
    let commands = [(controls.playCommand, "play"), (controls.pauseCommand, "pause"),
                    (controls.togglePlayPauseCommand, "toggle"), (controls.stopCommand, "stop")]
    let session = identity
    for (command, action) in commands {
      command.isEnabled = true
      let target = command.addTarget { [weak self] _ in
        DispatchQueue.main.async { self?.control(session, action) }
        return .success
      }
      targets.append((command, target))
    }
  }

  @objc private func reset() { onMain { $0.finish("failed") } }
  @objc private func interrupted(_ note: Notification) {
    if (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) == AVAudioSession.InterruptionType.began.rawValue {
      onMain { $0.pause() }
    }
  }
  @objc private func rerouted(_ note: Notification) {
    if (note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt) == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue {
      onMain { $0.pause() }
    }
  }
  private func onMain(_ body: @escaping (Guide) -> Void) {
    if Thread.isMainThread { body(self) }
    else { DispatchQueue.main.async { [weak self] in if let self { body(self) } } }
  }

  // Use the original icon for expanded artwork, not the small launcher rendition.
  private static let artwork: MPMediaItemArtwork? = {
    guard let path = sessionResources?.path(forResource: "icon", ofType: "png"),
          let icon = UIImage(contentsOfFile: path) else { return nil }
    return MPMediaItemArtwork(boundsSize: icon.size) { size in
      guard size.width > 0, size.height > 0 else { return icon }
      return icon.preparingThumbnail(of: size) ?? icon
    }
  }()

  // iOS owns playback, including the static fallback for Reduce Motion and
  // Low Power Mode. Keep the same identity across pause and resume.
  @available(iOS 26.0, *)
  private static let waves: [String: MPMediaItemAnimatedArtwork] = {
    let supported = MPNowPlayingInfoCenter.supportedAnimatedArtworkKeys
    let variants = [
      MPNowPlayingInfoProperty3x4AnimatedArtwork: "waves-tall",
      MPNowPlayingInfoProperty1x1AnimatedArtwork: "waves"
    ]
    var result: [String: MPMediaItemAnimatedArtwork] = [:]
    for (key, name) in variants where supported.contains(key) {
      guard let url = sessionResources?.url(forResource: name, withExtension: "mp4"),
            let path = sessionResources?.path(forResource: name, ofType: "jpg"),
            let preview = UIImage(contentsOfFile: path) else { continue }
      result[key] = MPMediaItemAnimatedArtwork(
        artworkID: "breathly-\(name)-tide-v2",
        previewImageRequestHandler: { _, complete in complete(preview) },
        videoAssetFileURLRequestHandler: { _, complete in complete(url) })
    }
    return result
  }()

  private func publish() {
    guard let player else { return }
    var info: [String: Any] = [
      MPMediaItemPropertyTitle: "Breathing session",
      MPMediaItemPropertyArtist: "Breathly",
      MPMediaItemPropertyPlaybackDuration: player.duration,
      MPNowPlayingInfoPropertyElapsedPlaybackTime: player.currentTime,
      MPNowPlayingInfoPropertyPlaybackRate: player.isPlaying ? 1.0 : 0.0
    ]
    info[MPMediaItemPropertyArtwork] = Self.artwork
    if #available(iOS 26.0, *) {
      for (key, variant) in Self.waves { info[key] = variant }
    }
    MPNowPlayingInfoCenter.default().nowPlayingInfo = info
  }

  private func play() throws {
    guard let player else { throw GuideError.failed }
    try audio.setActive(true)
    guard player.play() else { throw GuideError.failed }
    state = "playing"
    publish()
  }

  private func pause() {
    guard state == "playing", let player else { return }
    player.pause()
    position = player.currentTime
    // The closing bell may still be decaying after the last breath. An
    // interruption here should release Now Playing, even when JS is asleep.
    if position >= lastBreathEnd {
      finish("completed")
      return
    }
    state = "paused"
    publish()
    try? audio.setActive(false, options: .notifyOthersOnDeactivation)
  }

  func control(_ id: String, _ action: String) {
    guard id == identity else { return }
    switch action {
    case "stop": finish("stopped")
    case "pause": pause()
    case "play", "toggle":
      if state == "paused" {
        do { try play() } catch { finish("failed") }
      } else if action == "toggle" { pause() }
    default: break
    }
  }

  func snapshot(_ id: String) -> [String: Any] {
    guard id == identity else { return ["state": "stopped", "ms": 0] }
    if state == "playing", let player { position = player.currentTime }
    return ["state": state, "ms": position * 1000]
  }

  func audioPlayerDidFinishPlaying(_ source: AVAudioPlayer, successfully flag: Bool) {
    guard source === player else { return }
    position = flag ? source.duration : source.currentTime
    finish(flag ? "completed" : "failed")
  }
  func audioPlayerDecodeErrorDidOccur(_ source: AVAudioPlayer, error: Error?) {
    if source === player { finish("failed") }
  }

  func finish(_ status: String) {
    state = status
    NotificationCenter.default.removeObserver(self)
    for (command, token) in targets { command.removeTarget(token) }
    targets.removeAll()
    if let player {
      player.delegate = nil
      player.stop()
      self.player = nil
      MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
      try? audio.setActive(false, options: .notifyOthersOnDeactivation)
    }
    if let file { try? FileManager.default.removeItem(at: file) }
    file = nil
  }
}

public final class BreathlySessionModule: Module {
  private let guide = Guide()
  public func definition() -> ModuleDefinition {
    Name("BreathlySession")
    OnCreate { Unfurl.prepare() }
    Constant("flowerView") { true }
    Constant("ribbonDrift") { true }
    View(BreathArtView.self) {
      Prop("palette") { (view: BreathArtView, colors: [UIColor]) in view.colors(colors) }
      Prop("pose") { (view: BreathArtView, pose: [Double]) in view.pose(pose) }
    }
    View(RibbonView.self) {
      Prop("drift") { (view: RibbonView, drift: RibbonDrift) in view.drift = drift }
    }
    AsyncFunction("start") { (id: String, voice: String, times: [Int], indices: [Int]) in
      self.guide.start(id, voice, times, indices)
    }.runOnQueue(.main)
    AsyncFunction("control") { (id: String, action: String) in
      self.guide.control(id, action)
    }.runOnQueue(.main)
    AsyncFunction("snapshot") { (id: String) -> [String: Any] in
      self.guide.snapshot(id)
    }.runOnQueue(.main)
    OnDestroy {
      DispatchQueue.main.async { [guide = self.guide] in guide.finish("stopped") }
    }
  }
}
