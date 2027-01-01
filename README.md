&nbsp;

# Breathly <img src="./.github/icon-rounded.png" width="110" align="left">

[![License: MPL 2.0](https://img.shields.io/badge/License-MPL%202.0-brightgreen.svg)](https://opensource.org/licenses/MPL-2.0)
[![styled with oxfmt](https://img.shields.io/badge/styled_with-oxfmt-ff69b4.svg)](https://oxc.rs/docs/guide/usage/formatter.html)

&nbsp;

Breathly is an open-source breathing timer for iOS, Android and the web. Choose a rhythm or save your own, then follow the circle, a voice or a bell. The mobile apps include all recordings for offline use.

The screenshots show the Breathly 3 preview. The public apps are still on 2.2.

&nbsp;

<p align="center" margin-bottom="0">
  <a href="https://breathly.app">
    <img alt="Breathly Home with the selected rhythm, duration and guide" width="300" height="auto" src="./.github/iphone-1.png">
  </a>
  <a href="https://breathly.app">
    <img alt="The ribbon folds inward during an exhale in dark mode" width="300" height="auto" src="./.github/iphone-2.png">
  </a>
</p>

<p align="center" margin-bottom="0">
  <a href="https://itunes.apple.com/app/breathly/id1454852966">
    <img alt="Breathly" width="auto" height="40" src="./.github/app-store-badge.svg">
  </a>
  <a href="https://play.google.com/store/apps/details?id=com.mmazzarolo.breathly">
    <img alt="Breathly" width="auto" height="40" src="./.github/google-play-badge.png">
  </a>
</p>

<p align="center">
  <a href="https://f-droid.org/packages/com.mmazzarolo.breathly/">
    <img alt="Breathly" width="auto" height="60" src="https://fdroid.gitlab.io/artwork/badge/get-it-on.png">
  </a>
  </p>
<p align="center">
  <a href="https://www.producthunt.com/posts/breathly?utm_source=badge-featured&utm_medium=badge&utm_souce=badge-breathly" target="_blank"><img src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=290679&theme=light" alt="Breathly - Open-source breath training and relaxation app | Product Hunt" style="width: 250px; height: 54px;" width="250" height="54" /></a>
</p>

## Run locally

Use the Node version in `.nvmrc` and the Bun version in `package.json`. Install Xcode for iOS or Android Studio and the Android SDK for Android. The screen-off player is a local Expo module in `modules/breathly-session`, so use a native build. Expo Go does not include that module.

```sh
bun install --frozen-lockfile
bun run ios
# Or, with an Android emulator running
bun run android
```

Run `bun run validate` for TypeScript, lint, formatting, unit tests and Expo checks. Use `bun run validate:bundles` to export all platforms. To check the web build in Chromium, run `bunx playwright-core install chromium --only-shell` once, then `bun run validate:web`.

### Web app

Run the app directly from this repository with `bunx expo start --web`. To test a production export, serve the output directory from the root of a local HTTP server.

```sh
bunx expo export --platform web --output-dir dist/site
bunx serve dist/site
```

Append `?pattern=extended-exhale` to the page URL to preselect a rhythm. This leaves the timer and audio preferences alone. The hosted version serves the page at `/app/` and the hashed assets from the site root.

The web app stores settings and custom patterns in this browser. Audio downloads on demand and sessions pause when the tab is hidden. Screen-off playback and vibration are mobile features.

### Test on a simulator or emulator

The Maestro flows in `.maestro/flows` **clear the app’s saved data**. Use a disposable simulator or emulator with the app installed and select its ID explicitly with `maestro --device <id> test .maestro/flows`.

For screen-off guidance, choose a timed session and a compatible sound in Settings, enable screen-off audio, then start a session. The timer lets the last breath finish. Silent and untimed sessions pause when the app leaves the foreground.

## Resources and acknowledgements

- I created the original app icon with [SVGWave](https://svgwave.in/) and Affinity Photo.
- Earlier store screenshots used [Screenshots.pro](https://screenshots.pro/), [Mockuuups Studio](https://mockuuups.studio/) and Affinity Photo.
- The [ribbon geometry](src/design/ribbon-geometry.ts) and [breathing animation](src/design/unfurl.ts) live alongside the [native renderers](modules/breathly-session).
- The breathing techniques draw on common exercises and other breathing apps, including:
  - [Breathe+ Simple Breath Trainer](https://itunes.apple.com/us/app/breathe-simple-breath-trainer/id1106998959?mt=8)
  - [iBreathe – Relax and Breathe](https://itunes.apple.com/us/app/ibreathe-relax-and-breathe/id1296605806)
  - [Deep calm Daily breathing app](https://itunes.apple.com/us/app/daily-calm-deep-breathing-app/id1361009455?mt=8)
  - [Oak - Meditation & Breathing](https://itunes.apple.com/us/app/oak-meditation-breathing/id1210209691?mt=8)
- I commissioned the original Laura and Paul recordings through [VoiceBunny](https://voicebunny.com/p/10GUTaxhksaYXI-9jutm0hG0ku4hUZ-ta92slGswY4A~?p=pro-acq-inv).
- Maya and Theo use speech generated with OpenAI Sound. All four voices play offline in the mobile apps. After editing the MP3 cues in `assets/audio`, run `bash scripts/prepare-cues.sh` to rebuild the screen-off recordings for iOS and Android.

## Contributing

Pull requests are welcome. File an issue for ideas, conversation or feedback.  
Please notice that, currently, I'm not keeping the F-Droid version up-to-date myself (nor I was the one who created it). That said, feel free to update it as needed and let me know if you need any help 👍
