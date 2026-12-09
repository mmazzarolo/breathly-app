// Cross-version static UI parity: captures the home, settings, and pattern presets screens for
// scripts/visual-e2e/compare.mjs. Run through capture-installed.sh, which sets the theme and these
// variables:
//   VISUAL_VARIANT     light or dark, the suffix of each screenshot's name
//   VISUAL_OUTPUT_DIR  where the screenshots go, under screenshots/
/// <reference types="node" />
import { describe, test, type Device } from "@e2e-dev/mobile";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const variant = process.env.VISUAL_VARIANT ?? "light";
const outputDir = process.env.VISUAL_OUTPUT_DIR ?? join(".e2e", "visual");

// A full-resolution PNG of the device's screen, as the platform tools take it.
function capture(device: Device, platform: string): Buffer {
  const { deviceId } = device.unstable_raw;
  if (platform === "android") {
    return execFileSync("adb", ["-s", deviceId, "exec-out", "screencap", "-p"], {
      maxBuffer: 64 << 20,
    });
  }
  const file = join(mkdtempSync(join(tmpdir(), "breathly-visual-")), "screen.png");
  execFileSync("xcrun", ["simctl", "io", deviceId, "screenshot", "--type=png", file], {
    stdio: "ignore",
  });
  return readFileSync(file);
}

// Wait for animations to end: take screenshots until two in a row are identical, then keep the
// last one as `<name>-<variant>.png`.
function settledScreenshot(device: Device, platform: string, name: string): void {
  let previous = capture(device, platform);
  for (let attempt = 0; attempt < 10; attempt++) {
    const next = capture(device, platform);
    const same = previous.equals(next);
    previous = next;
    if (same) break;
  }
  mkdirSync(join(outputDir, "screenshots"), { recursive: true });
  writeFileSync(join(outputDir, "screenshots", `${name}-${variant}.png`), previous);
}

describe("static parity", { tags: ["visual"] }, () => {
  test("captures home, settings, and pattern presets", async ({
    app,
    device,
    platform,
    screen,
  }) => {
    await app.clearState();
    await app.open();
    // A debug build on iOS can ask to open in Breathly first; a release build never does.
    const openIn = screen.getByText(/Open in .*Breathly/);
    if (await openIn.isVisible()) await screen.getByText("Cancel").tap();
    const dontShowAgain = screen.getByText("Don't Show Again");
    if (await dontShowAgain.isVisible()) await dontShowAgain.tap();
    await screen.getByText("Start a new session").waitFor({ timeout: 10_000 });
    settledScreenshot(device, platform, "home");

    await screen.getByText("Customize the experience").tap();
    // iOS renders section labels in capitals, and the label twice in its tree.
    await screen
      .getByText(/^breathing pattern$/i)
      .first()
      .waitFor({ timeout: 5_000 });
    settledScreenshot(device, platform, "settings");

    if (platform === "android") await screen.getByText("Pattern").tap();
    else await screen.getByTestId("settings.pattern").tap();
    await screen
      .getByText(/^pattern presets$/i)
      .first()
      .waitFor({ timeout: 5_000 });
    settledScreenshot(device, platform, "patterns");
  });
});
