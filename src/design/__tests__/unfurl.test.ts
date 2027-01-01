import { guidePlan, phaseAt } from "@breathly/screens/exercise-screen/guide-plan";
import { contour, unfurlPoint } from "../unfurl";

const plan = guidePlan([4000, 2000, 6000, 1000], 60000);
it("tracks the selected Unfurl study on inhale, hold, exhale and rest", () => {
  expect(phaseAt(plan, 4000)?.value).toBeCloseTo(0.1464466094);
  expect(phaseAt(plan, 5000)).toMatchObject({ value: 0.5, twist: 1 });
  expect(phaseAt(plan, 8000)?.value).toBe(1);
  expect(phaseAt(plan, 8000)?.twist).toBeCloseTo(0);
  expect(phaseAt(plan, 12000)).toMatchObject({ value: 0.5, twist: -2 / 3 });
  expect(phaseAt(plan, 15300)?.value).toBe(0);
  expect(phaseAt(plan, 15300)?.twist).toBeCloseTo(0);
});
it("anchors the bud, opens a centre and stays inside the stage throughout the cycle", () => {
  expect(unfurlPoint(0, 0, 0, 0)).toEqual([256, 256]);
  const full = unfurlPoint(1, 0, 1, 0.19);
  expect(Math.hypot(full[0] - 256, full[1] - 256)).toBeCloseTo(227);
  let largest = 0;
  for (let t = 3000; t < 16000; t += 50) {
    const { value, twist } = phaseAt(plan, t)!;
    for (let i = 0; i < 64; i++) {
      const a = (i * Math.PI) / 32;
      for (const u of [0, 0.25, 0.5, 0.75, 1]) {
        const [x, y] = unfurlPoint(value, twist, u, a);
        largest = Math.max(largest, Math.abs(x - 256), Math.abs(y - 256));
      }
    }
  }
  expect(largest).toBeLessThan(254);
  expect(largest).toBeGreaterThan(210);
});
it("keeps closed cubic-free outlines on the web fallback", () => {
  const path = contour(0.5, 1, 0.8);
  expect(path.match(/Q/g)).toHaveLength(64);
  expect(path).toMatch(/^M.*Z$/);
  expect(path).not.toMatch(/NaN|Infinity/);
});
