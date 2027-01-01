Pod::Spec.new do |s|
  s.name = 'BreathlySession'
  s.version = '3.0.0'
  s.summary = 'Local breathing session playback'
  s.license = 'MPL-2.0'
  s.author = 'Breathly'
  s.homepage = 'https://breathly.app'
  s.source = { git: 'https://github.com/mmazzarolo/breathly-app.git' }
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
  s.resource_bundles = { 'BreathlyCues' => ['Cues/*.pcm', 'icon.png', 'waves*.mp4', 'waves*.jpg'] }
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
