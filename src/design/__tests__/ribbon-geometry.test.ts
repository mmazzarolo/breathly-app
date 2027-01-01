import { patternPresets } from "@breathly/assets/pattern-presets";
import { driftFrame, driftMs, ribbonPath, webRibbonColors } from "../ribbon-geometry";

it("keeps the web and native ribbon in the same initial pose", () => {
  const shape = ribbonPath(patternPresets[0].steps, 1, 1);
  expect(shape.startsWith("M-45 272.8C85 35 109 467 215 261.3S355 363 467 122.3")).toBe(true);
  expect(webRibbonColors).toHaveLength(5);
  expect(driftFrame(0)).toEqual([0, 0, 1, 0, 0]);
  expect(driftMs).toBe(14000);
  expect(driftFrame(0.25)[3]).toBeCloseTo(0.0125);
});
