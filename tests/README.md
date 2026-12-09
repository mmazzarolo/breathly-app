# Breathly end-to-end tests

These [e2e](https://e2e.com) tests exercise the installed release app through the native
accessibility tree. The same tests run on Android and iOS; the helpers in `support/breathly.ts`
isolate the navigation and picker differences between platforms.

## Prerequisites

- Dependencies installed with `bun install` (e2e is a dev dependency).
- One booted Android emulator or iOS Simulator.
- A release build installed with the application identifier `com.mmazzarolo.breathly`.

`bunx e2e doctor` checks the toolchain, the devices, and the installed app.

## Build and run

```sh
bun run e2e:build:android
bun run e2e:android
```

```sh
bun run e2e:build:ios
bun run e2e:ios
```

`bun run e2e` runs both targets. With several devices booted, pick one with `E2E_IOS_DEVICE` (a
simulator UDID) or `E2E_ANDROID_DEVICE` (an emulator serial). To run one file, or one test by
line, while developing it:

```sh
bun run e2e:ios tests/settings-persistence.e2e.ts
bun run e2e:ios tests/settings-persistence.e2e.ts:92
```

Every test resets application data first, so each one runs alone. The settings tests also restart
the app without clearing data to verify AsyncStorage persistence. A failed test writes a trace
with the screen at each step under `.e2e/results/`.

The completion tests set the shortest time limit and then wait for the exercise to end by itself.
Each runs for about 70 seconds, so they are tagged `slow`; skip them with
`bun run e2e -- --exclude-tag slow`.

The tests are scripted step by step and need no AI model. `e2e.config.ts` names one only for
optional agent steps (`agent.act`), which read `AI_GATEWAY_API_KEY`.

## Cross-version visual comparison

Install the `master` or candidate release build, then capture its light and dark screenshots:

```sh
bun run visual:capture -- android master <emulator-id> local
bun run visual:capture -- ios candidate <simulator-udid> local
```

The capture is `scripts/visual-e2e/static-parity.e2e.ts`, run with its own config,
`e2e.visual.config.ts`, so `bun run e2e` never runs it. After capturing both revisions for both
platforms under the same run ID, generate the PNG, JSON, and HTML comparison:

```sh
bun run visual:compare -- --run-id local
```

Visual outputs live under the ignored `artifacts/visual-e2e` directory. Text artifacts are scrubbed
of workspace paths, home-directory paths, and device identifiers after every capture, including
failed runs.

These tests validate UI-visible state and navigation. Simulator runs cannot prove that audible
guidance, the iOS silent switch, or physical haptics behave correctly; keep those checks in the
real-device release matrix.
