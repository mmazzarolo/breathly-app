import { patternPresets } from "@breathly/assets/pattern-presets";
import { normalizePersistedSettingsState } from "@breathly/stores/settings-state";
import type { PatternSteps } from "@breathly/types/pattern-preset";
import { canContinue, guidePlan, phaseAt, score, preparation } from "../guide-plan";

const square: PatternSteps = [4000, 4000, 4000, 4000];
it.each(patternPresets)(
  "matches every whole minute of $name against an independent step loop",
  ({ steps }) => {
    for (let minutes = 1; minutes <= 60; minutes++) {
      const limit = minutes * 60000,
        plan = guidePlan(steps, limit);
      let elapsed = 0,
        step = 0;
      const expected: number[] = [];
      const times: number[] = [];
      for (;;) {
        const ms = steps[step]!;
        if (ms) {
          expected.push(step);
          times.push(elapsed + preparation);
          elapsed += ms;
          if (elapsed >= limit && step >= 2) break;
        }
        step = (step + 1) % 4;
      }
      expect(plan.end).toBe(elapsed);
      expect(score(plan)).toEqual({
        indices: [...expected, 4],
        times: [...times, elapsed + preparation],
      });
      expect(phaseAt(plan, elapsed + preparation - 1)?.index).toBe(expected.at(-1));
      expect(phaseAt(plan, elapsed + preparation)).toBeNull();
    }
  },
);
it("ends issue 115 after exactly forty cues", () => {
  const plan = guidePlan([12000, 0, 12000, 0], 480000);
  const { indices, times } = score(plan);
  expect(times).toHaveLength(41);
  expect(times.at(-1)).toBe(483000);
  expect(indices.slice(-3)).toEqual([0, 2, 4]);
  expect(phaseAt(plan, 483000)).toBeNull();
});
it("restores the original motion and position from the player, including the last breath", () => {
  const plan = guidePlan(square, 120000);
  expect(phaseAt(plan, 2999)).toBeNull();
  expect(phaseAt(plan, 3000)).toMatchObject({ index: 0, value: 0 });
  expect(phaseAt(plan, 7000)).toMatchObject({ index: 1, value: 1 });
  expect(phaseAt(plan, 13000)).toMatchObject({ index: 2, value: 0.5 });
  expect(phaseAt(plan, 15000)).toMatchObject({ index: 3, value: 0 });
  expect(phaseAt(plan, 123000)).toMatchObject({ index: 2, value: 1 });
  expect(plan.end).toBe(124000);
  expect(phaseAt(plan, 127000)).toBeNull();
});
it("lets the last post-exhale hold finish when the timer expires in it", () => {
  const plan = guidePlan(square, 15000);
  expect(plan.end).toBe(16000);
  expect(score(plan).indices).toEqual([0, 1, 2, 3, 4]);
});
it("handles asymmetric half-second holds, 99-second custom steps and fractional saved values", () => {
  for (const steps of [
    [1000, 500, 1000, 0],
    [99000, 99000, 99000, 99000],
    [2500.25, 0, 4500.75, 500],
  ] as PatternSteps[]) {
    const plan = guidePlan(steps, 3600000);
    const { times } = score(plan);
    expect(times.every((ms, i) => !i || ms > times[i - 1]!)).toBe(true);
    expect(times.at(-1)).toBe(Math.round(plan.end + preparation));
  }
});
it("keeps untimed sessions running on the foreground clock", () => {
  const plan = guidePlan(square, 0);
  expect(phaseAt(plan, preparation + 86400000)).toMatchObject({ index: 0, value: 0 });
  expect(() => score(plan)).toThrow("A timed pattern is required");
});
it("does not activate background playback without an audible timed guide", () => {
  expect(canContinue("disabled", 60000, square)).toBe(false);
  expect(canContinue("bell", 0, square)).toBe(false);
  expect(canContinue("paul", 60000, [1000, 500, 2000, 0])).toBe(false);
  expect(canContinue("bell", 60000, [1000, 500, 2000, 0])).toBe(true);
  for (const { steps } of patternPresets)
    for (const mode of ["paul", "laura", "maya", "theo", "bell"] as const)
      expect(canContinue(mode, 120000, steps)).toBe(true);
});
it("keeps upgrades opt-in and preserves a deliberate preference", () => {
  expect(normalizePersistedSettingsState({}).screenOff).toBe(false);
  expect(normalizePersistedSettingsState({ screenOff: "true" }).screenOff).toBe(false);
  expect(normalizePersistedSettingsState({ screenOff: true }).screenOff).toBe(true);
});
