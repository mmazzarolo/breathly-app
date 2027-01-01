import type { PatternSteps } from "@breathly/types/pattern-preset";
import { canContinue } from "../../exercise-screen/guide-plan";
import { screenOffGuidance } from "../screen-off-guidance";

it("never recommends a bell that cannot fit a migrated timing", () => {
  expect(screenOffGuidance([3000, 300, 3000, 0], "paul", 60000)).toMatchObject({
    available: false,
    needPattern: true,
    useBell: false,
    reason: "The 0.3-second hold is too short for the bell.",
  });
});

it.each(["paul", "laura", "maya", "theo", "bell", "disabled"] as const)(
  "keeps the offered repairs consistent with %s playback",
  (voice) => {
    for (const limit of [0, 60000]) {
      for (const length of [0, 350, 360, 500, 1599, 1600, 2000]) {
        const steps: PatternSteps = [4000, 2000, 5500, length];
        const g = screenOffGuidance(steps, voice, limit);
        expect(g.available).toBe(canContinue(voice, limit, steps));
        expect(g.needTime).toBe(!limit);
        expect(g.needPattern).toBe(!canContinue("bell", 60000, steps));
        expect(g.chooseSound).toBe(voice === "disabled" && canContinue("paul", 60000, steps));
        expect(g.useBell).toBe(
          voice !== "bell" &&
            !canContinue("paul", 60000, steps) &&
            canContinue("bell", 60000, steps),
        );
        expect(g.needTime || g.needPattern || g.chooseSound || g.useBell).toBe(!g.available);
        expect(!!g.reason).toBe(!g.available);
      }
    }
  },
);
