// Launch and exercise smoke test.
import { describe, test } from "@e2e-dev/mobile";
import { expect } from "e2e";
import { ids, openFresh } from "./support/breathly";

describe("launch and exercise", { tags: ["smoke"] }, () => {
  test("shows the start button on launch", async ({ app, screen }) => {
    await openFresh({ app, screen });

    await expect(screen.getByTestId(ids.startSession)).toBeVisible();
  });

  test("shows the countdown after starting a session", async ({ app, screen }) => {
    await openFresh({ app, screen });

    await screen.getByTestId(ids.startSession).tap();

    await expect(screen.getByTestId(ids.interlude)).toBeVisible();
  });

  test("runs the exercise with a timer and a step", async ({ app, screen }) => {
    await openFresh({ app, screen });

    await screen.getByTestId(ids.startSession).tap();

    await expect(screen.getByTestId(ids.running)).toBeVisible({ timeout: 8_000 });
    await expect(screen.getByTestId("exercise.timer")).toBeVisible();
    await expect(screen.getByTestId("exercise.step")).toBeVisible();
  });

  test("closing the session returns home", async ({ app, screen }) => {
    await openFresh({ app, screen });
    await screen.getByTestId(ids.startSession).tap();
    await screen.getByTestId(ids.running).waitFor({ timeout: 8_000 });

    await screen.getByTestId(ids.close).tap();

    await expect(screen.getByTestId(ids.home)).toBeVisible({ timeout: 5_000 });
  });
});
