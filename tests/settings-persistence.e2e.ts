// Customize and persist settings: the default pattern, the presets screen, the new pattern, and
// the settings after a relaunch.
import { describe, test } from "@e2e-dev/mobile";
import { expect } from "e2e";
import {
  closeSettings,
  ids,
  openFresh,
  openSettings,
  returnFromPatterns,
  setDarkTheme,
  setDisabledVoice,
} from "./support/breathly";
import type { TestFixtures } from "e2e";

type Ui = Pick<TestFixtures, "app" | "screen" | "platform">;

const squarePattern = /Square \(4-4-4-4\)/;
const deepCalmPattern = /Deep Calm \(4-7-8-0\)/;

// Every change the source makes before it kills the app, ending back on the home screen.
async function customizeSettings({ app, platform, screen }: Ui): Promise<void> {
  await openFresh({ app, screen });
  await openSettings({ screen });
  await screen.getByTestId("settings.pattern").tap();
  await screen.getByTestId(ids.patterns).waitFor();
  await screen.getByTestId("settings.pattern.deep-calm").tap();
  await returnFromPatterns({ app, platform, screen });
  await screen.getByText(deepCalmPattern).waitFor();
  await setDisabledVoice({ platform, screen });
  await screen.getByTestId("settings.system-theme").tap();
  await setDarkTheme({ platform, screen });
  // The two open iOS pickers push the switch below the fold.
  await screen.scrollUntilVisible(screen.getByTestId("settings.vibration"));
  await screen.getByTestId("settings.vibration").tap();
  await screen.scrollUntilVisible(screen.getByTestId(ids.timerIncrease));
  await screen.getByTestId(ids.timerIncrease).tap();
  await closeSettings({ app, platform, screen });
}

// Restart the app without clearing data, then go back to the settings screen.
async function relaunchToSettings({ app, screen }: Pick<Ui, "app" | "screen">): Promise<void> {
  await app.restart();
  await screen.getByTestId(ids.home).waitFor({ timeout: 10_000 });
  await openSettings({ screen });
}

describe("settings persistence", () => {
  test("shows the Square pattern by default", async ({ app, screen }) => {
    await openFresh({ app, screen });

    await openSettings({ screen });

    await expect(screen.getByText(squarePattern)).toBeVisible();
  });

  test("opens the pattern presets", async ({ app, screen }) => {
    await openFresh({ app, screen });
    await openSettings({ screen });

    await screen.getByTestId("settings.pattern").tap();

    await expect(screen.getByTestId(ids.patterns)).toBeVisible();
  });

  test("selects the Deep Calm pattern", async ({ app, platform, screen }) => {
    await openFresh({ app, screen });
    await openSettings({ screen });
    await screen.getByTestId("settings.pattern").tap();
    await screen.getByTestId(ids.patterns).waitFor();

    await screen.getByTestId("settings.pattern.deep-calm").tap();
    await returnFromPatterns({ app, platform, screen });

    await expect(screen.getByText(deepCalmPattern)).toBeVisible();
  });

  test("keeps the pattern, voice, and theme after a relaunch", async ({
    app,
    platform,
    screen,
  }) => {
    await customizeSettings({ app, platform, screen });

    await relaunchToSettings({ app, screen });

    await expect(screen.getByText(deepCalmPattern)).toBeVisible();
    await expect(screen.getByText(/Disabled/)).toBeVisible();
    await expect(screen.getByText(/Dark theme/)).toBeVisible();
  });

  test("keeps the time limit after a relaunch", async ({ app, platform, screen }) => {
    await customizeSettings({ app, platform, screen });

    await relaunchToSettings({ app, screen });
    await screen.scrollUntilVisible(screen.getByTestId(ids.timerValue));

    await expect(screen.getByTestId(ids.timerValue)).toHaveText("3");
  });
});
