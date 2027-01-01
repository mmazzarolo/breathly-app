import type { PatternPreset } from "@breathly/types/pattern-preset";

export const phaseNames = ["Inhale", "Hold after inhale", "Exhale", "Hold after exhale"];

export function seconds(value: number) {
  return value / 1000 + (value === 1000 ? " second" : " seconds");
}

export function describeTimings({ steps }: PatternPreset) {
  return steps
    .map((ms, i) => (ms ? phaseNames[i] + " " + seconds(ms) : ""))
    .filter(Boolean)
    .join(", ");
}

export function describePattern(pattern: PatternPreset) {
  return [pattern.name, describeTimings(pattern)].filter(Boolean).join(", ");
}
