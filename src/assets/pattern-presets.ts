import ms from "ms";
import type { PatternPreset } from "@breathly/types/pattern-preset";

// Square is the default. The `id` of a preset is persisted in the settings store and
// validated by `normalizePersistedSettingsState`, so ids must never change: an id that
// no longer matches silently resets that user to the Square pattern.
//
// Typed as a non-empty tuple, so the first entry can serve as a total fallback without an
// assertion.
export const patternPresets: [PatternPreset, ...PatternPreset[]] = [
  {
    id: "square",
    name: "Square",
    steps: [ms("4s"), ms("4s"), ms("4s"), ms("4s")],
  },
  {
    id: "deep-calm",
    name: "Deep Calm",
    steps: [ms("4s"), ms("7s"), ms("8s"), 0],
  },
  {
    id: "awake",
    name: "Awake",
    steps: [ms("6s"), 0, ms("2s"), 0],
  },
  {
    id: "coherent",
    name: "Coherent",
    steps: [ms("5.5s"), 0, ms("5.5s"), 0],
  },
  {
    id: "extended-exhale",
    name: "Extended Exhale",
    steps: [ms("4s"), 0, ms("6s"), 0],
  },
  {
    id: "pranayama",
    name: "Pranayama",
    steps: [ms("7s"), ms("4s"), ms("8s"), ms("4s")],
  },
  {
    id: "ujjayi",
    name: "Ujjayi",
    steps: [ms("7s"), 0, ms("7s"), 0],
  },
];
