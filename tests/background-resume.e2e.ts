// Pause exercise while backgrounded: the paused screen, the resume, and the close.
import { describe, test } from "@e2e-dev/mobile";
import { expect } from "e2e";
import { ids, openFresh } from "./support/breathly";

const bundleId = "com.mmazzarolo.breathly";

describe("background resume", () => {
  test("pauses the exercise while backgrounded", async ({ app, device, screen }) => {
    await openFresh({ app, screen });
    await screen.getByTestId(ids.startSession).tap();
    await screen.getByTestId(ids.running).waitFor({ timeout: 8_000 });

    // Background the app, then bring it back without restarting it.
    await device.home();
    await device.openApp(bundleId);

    await expect(screen.getByTestId(ids.paused)).toBeVisible({ timeout: 5_000 });
    await expect(screen.getByText("Paused")).toBeVisible();
  });

  test("resuming continues the exercise", async ({ app, device, screen }) => {
    await openFresh({ app, screen });
    await screen.getByTestId(ids.startSession).tap();
    await screen.getByTestId(ids.running).waitFor({ timeout: 8_000 });
    await device.home();
    await device.openApp(bundleId);
    await screen.getByTestId(ids.paused).waitFor({ timeout: 5_000 });

    await screen.getByTestId(ids.resume).tap();

    await expect(screen.getByTestId(ids.running)).toBeVisible({ timeout: 5_000 });
  });

  test("closing the resumed exercise returns home", async ({ app, device, screen }) => {
    await openFresh({ app, screen });
    await screen.getByTestId(ids.startSession).tap();
    await screen.getByTestId(ids.running).waitFor({ timeout: 8_000 });
    await device.home();
    await device.openApp(bundleId);
    await screen.getByTestId(ids.paused).waitFor({ timeout: 5_000 });
    await screen.getByTestId(ids.resume).tap();
    await screen.getByTestId(ids.running).waitFor({ timeout: 5_000 });

    await screen.getByTestId(ids.close).tap();

    await expect(screen.getByTestId(ids.home)).toBeVisible({ timeout: 5_000 });
  });
});
