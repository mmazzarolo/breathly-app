import ms from "ms";
import { patternPresets } from "@breathly/assets/pattern-presets";
import {
  guidedBreathingModes,
  type GuidedBreathingMode,
} from "@breathly/types/guided-breathing-mode";
import type { PatternPreset, PatternSteps } from "@breathly/types/pattern-preset";

export type CustomPatternSteps = PatternSteps;
export type Theme = "dark" | "light";

export interface PersistedSettingsState {
  customPatterns: PatternPreset[];
  selectedCustomPatternId: string | null;
  selectedPatternPresetId: string;
  guidedBreathingVoice: GuidedBreathingMode;
  timeLimit: number;
  shouldFollowSystemDarkMode: boolean;
  theme: Theme;
  vibrationEnabled: boolean;
  screenOff: boolean;
}

// A tuple, not an array: `normalizePersistedSettingsState` maps over this to build the four
// steps, so its length is what guarantees the result really has four of them.
export const customPatternDurationLimits: [
  [number, number],
  [number, number],
  [number, number],
  [number, number],
] = [
  [ms("1 sec"), ms("99 sec")],
  [0, ms("99 sec")],
  [ms("1 sec"), ms("99 sec")],
  [0, ms("99 sec")],
];
export const customPatternStepSizeMs = ms("0.5 sec");
export const timeLimitStepMs = ms("30 sec");
export const maximumTimeLimitMs = ms("60 min");

const legacySteps: PatternSteps = [4000, 2000, 4000, 2000];

export const defaultSettingsState: PersistedSettingsState = {
  customPatterns: [],
  selectedCustomPatternId: null,
  selectedPatternPresetId: "square",
  guidedBreathingVoice: "paul",
  timeLimit: ms("2 min"),
  shouldFollowSystemDarkMode: true,
  theme: "light",
  vibrationEnabled: true,
  screenOff: false,
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const clampFiniteNumber = (value: unknown, minimum: number, maximum: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(maximum, Math.max(minimum, value))
    : fallback;

export const setCustomPatternStepValue = (
  steps: CustomPatternSteps,
  stepIndex: number,
  stepValue: number,
): CustomPatternSteps => {
  const limits = customPatternDurationLimits[stepIndex];
  if (!limits) return steps;

  const nextSteps = [...steps] as CustomPatternSteps;
  nextSteps[stepIndex] = clampFiniteNumber(
    stepValue,
    limits[0],
    limits[1],
    legacySteps[stepIndex] ?? limits[0],
  );
  return nextSteps;
};

export const adjustTimeLimit = (timeLimit: number, deltaMs: number) =>
  clampFiniteNumber(timeLimit + deltaMs, 0, maximumTimeLimitMs, defaultSettingsState.timeLimit);

const normalizeSteps = (value: unknown) =>
  customPatternDurationLimits.map(([minimum, maximum], index) =>
    clampFiniteNumber(
      Array.isArray(value) ? value[index] : undefined,
      minimum,
      maximum,
      legacySteps[index] ?? minimum,
    ),
  ) as PatternSteps;

export const nameKey = (name: string) => name.trim().normalize("NFKC").toLowerCase();

export type PatternRevision = Pick<PatternPreset, "name" | "steps">;
export function matchesRevision(pattern: PatternPreset | undefined, revision: PatternRevision) {
  return (
    pattern?.name === revision.name && pattern.steps.every((step, i) => step === revision.steps[i])
  );
}

// An intact JSON envelope can still contain a broken library. Do not silently
// drop a damaged pattern the next time a preference is written.
export function hasDamagedLibrary(state: Record<string, unknown>) {
  const validSteps = (steps: unknown) =>
    Array.isArray(steps) && steps.length === 4 && steps.every(Number.isFinite);
  if (!("customPatterns" in state)) {
    return "customPatternSteps" in state && !validSteps(state.customPatternSteps);
  }
  if (!Array.isArray(state.customPatterns)) return true;
  const ids = new Set<string>();
  for (const entry of state.customPatterns) {
    if (
      !isRecord(entry) ||
      typeof entry.id !== "string" ||
      !entry.id.startsWith("custom-") ||
      ids.has(entry.id) ||
      typeof entry.name !== "string" ||
      !validSteps(entry.steps)
    )
      return true;
    ids.add(entry.id);
  }
  return false;
}

export function availableName(base: string, patterns: PatternPreset[], except?: string) {
  const taken = new Set(
    [...patterns, ...patternPresets].filter((p) => p.id !== except).map((p) => nameKey(p.name)),
  );
  return uniqueName(base, taken);
}

export function duplicateName(name: string, patterns: PatternPreset[]) {
  const title = name.trim() || "My pattern";
  const suffix = title.match(/ (\d+)$/);
  const number = Number(suffix?.[1]);
  const numbered = Number.isSafeInteger(number) && number >= 2 && number < Number.MAX_SAFE_INTEGER;
  const stem = numbered ? title.slice(0, suffix!.index) : title;
  let next = numbered ? number + 1 : 2;
  const taken = new Set([...patterns, ...patternPresets].map((p) => nameKey(p.name)));
  while (taken.has(nameKey(stem + " " + next))) {
    // At 2^53 JavaScript's next++ can stop advancing forever.
    if (next >= Number.MAX_SAFE_INTEGER) return uniqueName(title, taken);
    next++;
  }
  return stem + " " + next;
}

function uniqueName(base: string, taken: Set<string>) {
  let name = base.trim() || "My pattern";
  const prefix = name;
  for (let i = 2; taken.has(nameKey(name)); i++) name = prefix + " " + i;
  return name;
}

export function selectedPreset(state: PersistedSettingsState) {
  return patternPresets.find((p) => p.id === state.selectedPatternPresetId) ?? patternPresets[0];
}

export function selectedPattern(state: PersistedSettingsState) {
  return (
    state.customPatterns.find((p) => p.id === state.selectedCustomPatternId) ??
    selectedPreset(state)
  );
}

function readPatterns(candidate: Record<string, unknown>) {
  // An empty library also marks migration as complete. Never resurrect a deleted pattern.
  if (!Array.isArray(candidate.customPatterns)) {
    const steps = normalizeSteps(candidate.customPatternSteps);
    const enabled = candidate.customPatternEnabled === true;
    const customized = steps.some((step, i) => step !== legacySteps[i]);
    const pattern = { id: "custom-legacy", name: "My pattern", steps };
    return {
      customPatterns: enabled || customized ? [pattern] : [],
      selectedCustomPatternId: enabled ? pattern.id : null,
    };
  }
  const customPatterns: PatternPreset[] = [];
  const ids = new Set<string>();
  const names = new Set(patternPresets.map((p) => nameKey(p.name)));
  for (const entry of candidate.customPatterns) {
    if (
      !isRecord(entry) ||
      typeof entry.id !== "string" ||
      !entry.id.startsWith("custom-") ||
      ids.has(entry.id) ||
      typeof entry.name !== "string" ||
      !Array.isArray(entry.steps)
    )
      continue;
    ids.add(entry.id);
    const name = uniqueName(entry.name, names);
    names.add(nameKey(name));
    customPatterns.push({ id: entry.id, name, steps: normalizeSteps(entry.steps) });
  }
  const id = candidate.selectedCustomPatternId;
  return {
    customPatterns,
    selectedCustomPatternId: typeof id === "string" && ids.has(id) ? id : null,
  };
}

export const normalizePersistedSettingsState = (value: unknown): PersistedSettingsState => {
  const candidate = isRecord(value) ? value : {};
  const selectedPatternPresetId = patternPresets.some(
    (preset) => preset.id === candidate.selectedPatternPresetId,
  )
    ? (candidate.selectedPatternPresetId as string)
    : defaultSettingsState.selectedPatternPresetId;
  const guidedBreathingVoice = guidedBreathingModes.includes(
    candidate.guidedBreathingVoice as GuidedBreathingMode,
  )
    ? (candidate.guidedBreathingVoice as GuidedBreathingMode)
    : defaultSettingsState.guidedBreathingVoice;
  const theme =
    candidate.theme === "dark" || candidate.theme === "light" ? candidate.theme : "light";

  return {
    ...readPatterns(candidate),
    selectedPatternPresetId,
    guidedBreathingVoice,
    timeLimit: clampFiniteNumber(
      candidate.timeLimit,
      0,
      maximumTimeLimitMs,
      defaultSettingsState.timeLimit,
    ),
    shouldFollowSystemDarkMode:
      typeof candidate.shouldFollowSystemDarkMode === "boolean"
        ? candidate.shouldFollowSystemDarkMode
        : defaultSettingsState.shouldFollowSystemDarkMode,
    theme,
    screenOff: candidate.screenOff === true,
    vibrationEnabled:
      typeof candidate.vibrationEnabled === "boolean"
        ? candidate.vibrationEnabled
        : defaultSettingsState.vibrationEnabled,
  };
};

export const mergePersistedSettingsState = <CurrentState extends PersistedSettingsState>(
  persistedState: unknown,
  currentState: CurrentState,
): CurrentState =>
  ({
    ...currentState,
    ...normalizePersistedSettingsState(persistedState),
  }) as CurrentState;
