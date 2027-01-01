import type { GuidedBreathingMode } from "@breathly/types/guided-breathing-mode";
import type { PatternSteps } from "@breathly/types/pattern-preset";
export const preparation = 3000;

// Allow 1.6 seconds for any voice, including the quiet tail of the longest cue.
// Direction bells are 990 ms, Hold is 360 ms. Keep unsupported patterns intact.
export const voiceCueMs = 1600;
export function shortCueIndex(voice: GuidedBreathingMode, steps: PatternSteps) {
  return steps.findIndex(
    (ms, i) => ms > 0 && ms < (voice === "bell" ? (i % 2 ? 360 : 990) : voiceCueMs),
  );
}

export function screenOffIssue(voice: GuidedBreathingMode, limit: number, steps: PatternSteps) {
  if (!limit) return "timer";
  if (voice === "disabled") return "sound";
  if (shortCueIndex(voice, steps) >= 0) return voice === "bell" ? "shortBell" : "short";
  return null;
}

export function canContinue(voice: GuidedBreathingMode, limit: number, steps: PatternSteps) {
  return screenOffIssue(voice, limit, steps) === null;
}
export function guidePlan(steps: PatternSteps, limit: number) {
  const cycle = steps.reduce((a, b) => a + b, 0);
  const base = limit ? (Math.ceil(limit / cycle) - 1) * cycle : 0;
  const exhale = base + steps[0] + steps[1] + steps[2];
  const end = limit === 0 ? Infinity : exhale >= limit ? exhale : base + cycle;
  const offsets = [0, steps[0], steps[0] + steps[1], steps[0] + steps[1] + steps[2]];
  return { steps, cycle, offsets, end, limit };
}
export type Plan = ReturnType<typeof guidePlan>;
export function score(plan: Plan) {
  if (!Number.isFinite(plan.end) || plan.cycle < 2000) throw Error("A timed pattern is required");
  const times: number[] = [],
    indices: number[] = [];
  for (let n = 0; n * plan.cycle < plan.end; n++) {
    plan.steps.forEach((duration, index) => {
      const at = n * plan.cycle + plan.offsets[index]!;
      if (duration && at < plan.end) {
        times.push(Math.round(preparation + at));
        indices.push(index);
      }
    });
  }
  times.push(Math.round(preparation + plan.end));
  indices.push(4);
  return { times, indices };
}

export function phaseAt(plan: Plan, ms: number) {
  const elapsed = Math.max(0, ms - preparation);
  if (ms < preparation || elapsed >= plan.end) return null;
  const cycle = Math.floor(elapsed / plan.cycle);
  const local = elapsed - cycle * plan.cycle;
  const index =
    local < plan.offsets[1]! ? 0 : local < plan.offsets[2]! ? 1 : local < plan.offsets[3]! ? 2 : 3;
  const duration = plan.steps[index];
  const p = Math.min(1, Math.max(0, (local - plan.offsets[index]!) / duration));
  const spread = p === 0.5 ? 0.5 : 0.5 - 0.5 * Math.cos(Math.PI * p);
  const value = [spread, 1, 1 - spread, 0][index]!;
  return {
    index,
    token: cycle * 4 + index,
    duration,
    elapsed: local - plan.offsets[index]!,
    value,
    twist: 4 * value * (1 - value) * (index === 0 ? 1 : -2 / 3),
  };
}

// Wake for the next visible timer digit, fractional phase boundary or ending.
// The display clock owns the intermediate flower frames.
export function nextTick(plan: Plan, ms: number) {
  const phase = phaseAt(plan, ms);
  // A 126.5 s plan counts down from 2:07 to 2:06 at 500 ms, not at 1 s.
  const remaining = preparation + plan.end - ms;
  const digit = phase && plan.limit ? remaining % 1000 || 1000 : 1000 - (ms % 1000);
  return Math.max(
    1,
    Math.ceil(
      Math.min(
        digit,
        phase ? phase.duration - phase.elapsed : preparation - ms,
        preparation + plan.end - ms,
      ),
    ),
  );
}
