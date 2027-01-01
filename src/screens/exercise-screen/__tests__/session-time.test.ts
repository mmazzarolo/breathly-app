import { guidePlan, nextTick } from "../guide-plan";
import { sessionTime, plannedDuration } from "../session-time";
const steps = [4000, 7000, 8000, 0] as [number, number, number, number];
it("keeps the planned time on all surfaces after the target, including the last second", () => {
  const p = guidePlan(steps, 60000);
  expect(plannedDuration(p)?.text).toBe("4 breaths · finishes at 1:16");
  expect(sessionTime(p).clock).toBe("1:16");
  expect(sessionTime(p, 63000)).toEqual({ clock: "0:16", spoken: "16 seconds" });
  expect(sessionTime(p, 78999).clock).toBe("0:01");
  expect(sessionTime(p, 79000).clock).toBe("0:00");
  expect(plannedDuration(guidePlan([4000, 0, 6000, 0], 120000))).toBeNull();
});
it("counts down fractional endings on their actual boundaries and counts untimed sessions up", () => {
  const p = guidePlan([5500, 500, 5500, 0], 120000);
  expect(plannedDuration(p)?.text).toBe("11 breaths · finishes at 2:07");
  expect(nextTick(p, 3000)).toEqual(500);
  expect(sessionTime(p, 3500).clock).toBe("2:06");
  expect(sessionTime(guidePlan(steps, 0), 7499).clock).toBe("0:04");
});
it("schedules each visible digit from the true finish for all half-second offsets", () => {
  for (const hold of [0, 500, 1500, 3000, 3500, 4000]) {
    const p = guidePlan([5500, hold, 5500, hold], 120000);
    let ms = 3000;
    while (ms < 3000 + p.end) {
      const tick = nextTick(p, ms);
      expect(sessionTime(p, ms + tick - 1)).toEqual(sessionTime(p, ms));
      ms += tick;
    }
    expect(ms).toBe(3000 + p.end);
  }
});
