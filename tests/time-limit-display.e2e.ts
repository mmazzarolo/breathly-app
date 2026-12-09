// Show a two-digit exercise time limit.
import { describe, test } from "@e2e-dev/mobile";
import { expect } from "e2e";
import { ids, openFresh, openSettings } from "./support/breathly";

describe("time limit display", () => {
  test("shows a two-digit time limit", async ({ app, screen }) => {
    const increase = screen.getByTestId(ids.timerIncrease);
    await openFresh({ app, screen });
    await openSettings({ screen });
    await screen.scrollUntilVisible(increase);

    // From the default of 2 minutes, eight taps reach 10.
    for (let i = 0; i < 8; i++) await increase.tap();

    await expect(screen.getByTestId(ids.timerValue)).toHaveText("10");
  });
});
