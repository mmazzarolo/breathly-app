# Breathly end-to-end tests

These Maestro flows exercise the installed release app through the native accessibility tree. The
same top-level flows run on Android and iOS; small subflows isolate the navigation and picker
differences between platforms.

## Prerequisites

- Maestro CLI available as `maestro`.
- One booted Android emulator or iOS Simulator.
- A release build installed with the application identifier `com.mmazzarolo.breathly`.

On a new Android emulator, open Breathly once and dismiss the system’s “Viewing full screen”
tip if it appears. It covers the top of the app and can intercept taps in the first few flows.

Install Maestro using its official instructions. On Homebrew installations that require explicit
third-party formula trust:

```sh
brew tap mobile-dev-inc/tap
brew trust --formula mobile-dev-inc/tap/maestro
brew install --formula mobile-dev-inc/tap/maestro
```

## Build and run

```sh
bun run e2e:build:android
bun run e2e:android
```

```sh
bun run e2e:build:ios
bun run e2e:ios
```

Use `bun run e2e` when exactly one compatible simulator or emulator is available. To run one flow
while developing it, pass the path directly to Maestro, for example:

```sh
maestro test .maestro/flows/settings-persistence.yaml
```

Each top-level flow resets application data so it can run independently. The settings flow also
kills and relaunches the app without clearing data to verify AsyncStorage persistence.

The completion flow sets the shortest time limit and then waits for the exercise to end by itself.
It runs for approximately 90 seconds, thus it is much slower than the other flows.

## Cross-version visual comparison

Install the `master` or candidate release build, then capture its light and dark screenshots:

```sh
bun run visual:capture -- android master <emulator-id> local
bun run visual:capture -- ios candidate <simulator-udid> local
```

After capturing both revisions for both platforms under the same run ID, generate the PNG, JSON,
and HTML comparison:

```sh
bun run visual:compare -- --run-id local
```

Visual outputs live under the ignored `artifacts/visual-e2e` directory. Text artifacts are scrubbed
of workspace paths, home-directory paths, and device identifiers after every capture, including
failed runs.

These flows validate UI-visible state and navigation. Simulator runs cannot prove that audible
guidance, the iOS silent switch, or physical haptics behave correctly; keep those checks in the
real-device release matrix.

## Saved patterns and guidance

The Home flow selects Deep Calm directly, checks the planned duration against Settings and pauses
before ending an exercise. The recovery flow opens an unavailable preference from Home and verifies
that choosing a duration leaves No limit unchanged until the user actually adjusts the stepper.

The personal pattern flows cover creation, editing a copy, cold relaunch, cancelling a deletion,
removing the selected copy and checking the original. The draft flow changes both the original and
a duplicate, discards just the copy, and checks that saving the original returns to edit mode. The guidance flow starts with screen-off
audio enabled, adds a half-second hold to Coherent, switches to Bell and exercises background
and foreground transitions. Use dedicated test devices because each flow clears app data.

For an upgrade check, start on the previous build. Enable its single custom pattern and set
the first two phases to 4.5 and 1.5 seconds. Install the candidate over the existing app without
clearing its data. Check for a single selected entry under My patterns, verify both decimals,
switch to a preset, then restart and verify the custom pattern is still available.
