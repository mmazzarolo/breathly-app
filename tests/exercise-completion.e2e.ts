// Exercise completes after the last exhale: the shortened timer, the completion, and the close.
import { describe, test } from "@e2e-dev/mobile";
import { expect } from "e2e";
import { closeSettings, ids, openFresh, openSettings } from "./support/breathly";
import type { TestFixtures } from "e2e";

// The default limit of two minutes makes this flow unnecessarily slow.
async function setOneMinuteLimit({ screen }: Pick<TestFixtures, "screen">): Promise<void> {
  await screen.scrollUntilVisible(screen.getByTestId(ids.timerDecrease));
  await screen.getByTestId(ids.timerDecrease).tap();
}

// The time limit does not stop the exercise immediately: the exercise continues to the end of
// the current exhale. With the default pattern this adds a maximum of twelve seconds to the
// minute of the time limit. The timeout is much longer, because a slow emulator makes the
// exercise clock run behind the real time.
const completionTimeout = 180_000;

describe("exercise completion", { tags: ["slow"], timeout: 240_000 }, () => {
  test("lowers the time limit to one minute", async ({ app, screen }) => {
    await openFresh({ app, screen });
    await openSettings({ screen });

    await setOneMinuteLimit({ screen });

    await expect(screen.getByTestId(ids.timerValue)).toHaveText("1");
  });

  test("completes after the time limit", async ({ app, platform, screen }) => {
    await openFresh({ app, screen });
    await openSettings({ screen });
    await setOneMinuteLimit({ screen });
    await screen.getByTestId(ids.timerValue).filter({ hasText: /^1$/ }).waitFor();
    await closeSettings({ app, platform, screen });

    await screen.getByTestId(ids.startSession).tap();
    await screen.getByTestId(ids.running).waitFor({ timeout: 8_000 });

    await expect(screen.getByTestId(ids.complete)).toBeVisible({ timeout: completionTimeout });
    await expect(screen.getByText("Complete")).toBeVisible();
  });

  test("closing the completed exercise returns home", async ({ app, platform, screen }) => {
    await openFresh({ app, screen });
    await openSettings({ screen });
    await setOneMinuteLimit({ screen });
    await screen.getByTestId(ids.timerValue).filter({ hasText: /^1$/ }).waitFor();
    await closeSettings({ app, platform, screen });
    await screen.getByTestId(ids.startSession).tap();
    await screen.getByTestId(ids.running).waitFor({ timeout: 8_000 });
    await screen.getByTestId(ids.complete).waitFor({ timeout: completionTimeout });

    await screen.getByTestId(ids.close).tap();

    await expect(screen.getByTestId(ids.home)).toBeVisible({ timeout: 5_000 });
  });
});
