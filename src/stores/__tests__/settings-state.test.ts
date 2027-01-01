import {
  adjustTimeLimit,
  customPatternDurationLimits,
  defaultSettingsState,
  duplicateName,
  maximumTimeLimitMs,
  mergePersistedSettingsState,
  normalizePersistedSettingsState,
  setCustomPatternStepValue,
} from "../settings-state";

describe("settings state", () => {
  it("finds a unique duplicate when numeric suffixes can no longer be incremented", () => {
    const patterns = ["9007199254740990", "9007199254740991", "9007199254740992"].map((id) => ({
      id: "custom-" + id,
      name: "Practice " + id,
      steps: [4000, 0, 6000, 0] as [number, number, number, number],
    }));
    expect(duplicateName(patterns[0]!.name, patterns)).toBe("Practice 9007199254740990 2");
  });

  it("fills missing persisted values with current defaults", () => {
    expect(normalizePersistedSettingsState(undefined)).toEqual(defaultSettingsState);
    expect(normalizePersistedSettingsState({ theme: "dark" })).toEqual({
      ...defaultSettingsState,
      theme: "dark",
    });
  });

  it("preserves a complete valid settings record", () => {
    const validSettings = {
      ...defaultSettingsState,
      selectedCustomPatternId: "custom-4",
      customPatterns: [{ id: "custom-4", name: "Rest", steps: [1500, 0, 8000, 3500] }],
      guidedBreathingVoice: "bell" as const,
      timeLimit: 0,
      shouldFollowSystemDarkMode: false,
      theme: "dark" as const,
      vibrationEnabled: false,
    };

    expect(normalizePersistedSettingsState(validSettings)).toEqual(validSettings);
  });

  it("repairs invalid legacy or malformed persisted values", () => {
    const normalized = normalizePersistedSettingsState({
      customPatternEnabled: "yes",
      customPatternSteps: [-1, Number.NaN, 200_000, 3_000],
      selectedPatternPresetId: "missing-preset",
      guidedBreathingVoice: "missing-voice",
      timeLimit: Number.POSITIVE_INFINITY,
      shouldFollowSystemDarkMode: null,
      theme: "sepia",
      vibrationEnabled: 1,
    });

    expect(normalized).toEqual({
      ...defaultSettingsState,
      customPatterns: [
        {
          id: "custom-legacy",
          name: "My pattern",
          steps: [
            customPatternDurationLimits[0]![0],
            2000,
            customPatternDurationLimits[2]![1],
            3_000,
          ],
        },
      ],
    });
  });

  it("keeps current store actions while merging normalized persisted data", () => {
    const action = jest.fn();
    const currentState = { ...defaultSettingsState, action };
    const mergedState = mergePersistedSettingsState(
      { theme: "dark", timeLimit: maximumTimeLimitMs + 1 },
      currentState,
    );

    expect(mergedState.action).toBe(action);
    expect(mergedState.theme).toBe("dark");
    expect(mergedState.timeLimit).toBe(maximumTimeLimitMs);
  });

  it("clamps every time-limit adjustment inside the supported range", () => {
    expect(adjustTimeLimit(0, -60_000)).toBe(0);
    expect(adjustTimeLimit(maximumTimeLimitMs, 60_000)).toBe(maximumTimeLimitMs);
  });

  it("clamps custom steps and ignores invalid indexes", () => {
    const steps: [number, number, number, number] = [4000, 2000, 4000, 2000];
    expect(setCustomPatternStepValue(steps, 0, 0)[0]).toBe(customPatternDurationLimits[0]![0]);
    expect(setCustomPatternStepValue(steps, 4, 5_000)).toBe(steps);
  });
});

it("only imports unchanged legacy timings if the user enabled them", () => {
  const stored = { customPatternSteps: [4000, 2000, 4000, 2000] };
  expect(normalizePersistedSettingsState(stored)).toEqual(defaultSettingsState);
  expect(
    normalizePersistedSettingsState({ ...stored, customPatternEnabled: true }).customPatterns,
  ).toHaveLength(1);
});

it("recovers independent patterns from malformed storage without resurrecting legacy data", () => {
  const settings = normalizePersistedSettingsState({
    customPatternEnabled: true,
    selectedCustomPatternId: "custom-invalid",
    customPatterns: [
      null,
      { id: "custom-a", name: "A", steps: [5500, 0, 5500, 0] },
      { id: "custom-a", name: "B", steps: [] },
      { id: "square", name: "Square", steps: [] },
      { id: "custom-b", name: "A", steps: [0, -100, Infinity, 101000] },
    ],
  });
  expect(settings.customPatterns).toEqual([
    { id: "custom-a", name: "A", steps: [5500, 0, 5500, 0] },
    { id: "custom-b", name: "A 2", steps: [1000, 0, 4000, 99000] },
  ]);
  expect(settings.selectedCustomPatternId).toBeNull();
  expect(normalizePersistedSettingsState(settings)).toEqual(settings);
});
