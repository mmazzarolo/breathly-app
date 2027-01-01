import Metal
import QuartzCore

// Each instance is one closed triangle strip. Instance zero lays down a
// translucent wash between the two edges. The others are the 56 threads.
// Compute in the same 512-unit square as the Tide / Unfurl design study.
final class Unfurl {
  private static let source = """
  #include <metal_stdlib>
  using namespace metal;
  struct Uniforms { float4 phase; float4 colors[5]; };
  struct Point {
    float4 position [[position]];
    float3 color;
    float distance;
    float alpha;
  };

  vertex Point unfurlVertex(uint vertexID [[vertex_id]], uint row [[instance_id]],
                            constant Uniforms &data [[buffer(0)]]) {
    const float q = data.phase.x;
    const float drift = data.phase.y;
    const float pixel = data.phase.z;
    const float t = float(vertexID & 1);
    const float angle = float((vertexID / 2) % 192) * (2.0f * M_PI_F / 192.0f);
    const float u = row == 0 ? t : float(row - 1) / 55.0f;
    const float open = smoothstep(0.0f, .99f, q);
    const float r = mix(117.0f * open, 98.0f + 94.0f * q, u);
    const float amp = ((9.0f + 26.0f*q)*u + 8.0f*open*(1.0f-u))
                      * (.48f + .52f*smoothstep(0.0f, .52f, q));
    const float wave = 8.0f*(angle - (.19f + (1.38f-.63f*q)*(1.0f-u)
                                     -.52f*(1.0f-q) + .07f*drift));
    const float breeze = (1.0f-u)*open*6.0f;
    float2 axis = float2(cos(angle),sin(angle));
    float radius = r + amp*cos(wave);
    float2 pos = radius*axis + float2(breeze*sin(4.0f*angle),0.0f);
    float distance = 0.0f;
    if (row != 0) {
      // Offset along the normal, keeping strand width constant on steep folds.
      float2 tangent = radius*float2(-axis.y,axis.x) - (8.0f*amp*sin(wave))*axis;
      tangent.x += 4.0f*breeze*cos(4.0f*angle);
      distance = (2.0f*t-1.0f)*(1.05f+pixel);
      pos += distance * float2(tangent.y,-tangent.x) / max(length(tangent),.001f);
    }
    const float2 a = data.phase.w > .3f ? float2(-170,110) : float2(-171,124);
    const float2 ab = (data.phase.w > .3f ? float2(183,-99) : float2(170,-109)) - a;
    float ramp = clamp(dot(pos-a,ab)/dot(ab,ab),0.0f,1.0f)*4.0f;
    uint i = min(uint(ramp),3u);
    Point out;
    out.position = float4(pos * float2(1.0f,-1.0f) / 256.0f,0.0f,1.0f);
    out.color = mix(data.colors[i].rgb,data.colors[i+1].rgb,ramp-float(i));
    out.distance = distance;
    out.alpha = row == 0 ? data.phase.w : .69f;
    return out;
  }

  fragment float4 unfurlPixel(Point in [[stage_in]]) {
    float aa = max(fwidth(in.distance),.0001f);
    float coverage = saturate((1.05f - abs(in.distance))/aa + .5f);
    float opacity = in.alpha * coverage;
    return float4(in.color*opacity,opacity);
  }
  """

  // Compile off the main thread once, while the home screen is visible.
  private static let loading = DispatchQueue(label: "app.breathly.unfurl", qos: .userInitiated)
  private static let shared = Unfurl()
  static func prepare(_ completion: @escaping (Unfurl?) -> Void = { _ in }) {
    loading.async {
      let renderer = shared
      DispatchQueue.main.async { completion(renderer) }
    }
  }

  let device: MTLDevice
  private let commands: MTLCommandQueue
  private let pipeline: MTLRenderPipelineState
  private let slots = DispatchSemaphore(value: 2)

  private init?() {
    guard let gpu = MTLCreateSystemDefaultDevice(), let queue = gpu.makeCommandQueue() else { return nil }
    do {
      let library = try gpu.makeLibrary(source: Self.source, options: nil)
      let descriptor = MTLRenderPipelineDescriptor()
      descriptor.vertexFunction = library.makeFunction(name: "unfurlVertex")
      descriptor.fragmentFunction = library.makeFunction(name: "unfurlPixel")
      let color = descriptor.colorAttachments[0]!
      color.pixelFormat = .bgra8Unorm
      color.isBlendingEnabled = true
      color.sourceRGBBlendFactor = .one
      color.sourceAlphaBlendFactor = .one
      color.destinationRGBBlendFactor = .oneMinusSourceAlpha
      color.destinationAlphaBlendFactor = .oneMinusSourceAlpha
      pipeline = try gpu.makeRenderPipelineState(descriptor: descriptor)
      commands = queue
      device = gpu
    } catch {
      NSLog("Breathly Unfurl fallback: %@", error.localizedDescription)
      return nil
    }
  }

  // Never wait behind a backlog of stale poses. Sample the phase clock again
  // on the next display refresh if both in-flight slots are occupied.
  func draw(surface: CAMetalLayer, uniforms: [SIMD4<Float>]) -> Bool {
    guard slots.wait(timeout: .now()) == .success else { return false }
    guard let drawable = surface.nextDrawable(), let buffer = commands.makeCommandBuffer() else {
      slots.signal()
      return false
    }
    let pass = MTLRenderPassDescriptor()
    pass.colorAttachments[0].texture = drawable.texture
    pass.colorAttachments[0].loadAction = .clear
    pass.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 0)
    pass.colorAttachments[0].storeAction = .store
    guard let encoder = buffer.makeRenderCommandEncoder(descriptor: pass) else {
      slots.signal()
      return false
    }
    encoder.setRenderPipelineState(pipeline)
    uniforms.withUnsafeBytes { bytes in
      if let base = bytes.baseAddress { encoder.setVertexBytes(base, length: bytes.count, index: 0) }
    }
    encoder.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 386, instanceCount: 57)
    encoder.endEncoding()
    buffer.present(drawable)
    buffer.addCompletedHandler { [slots] _ in slots.signal() }
    buffer.commit()
    return true
  }
}
