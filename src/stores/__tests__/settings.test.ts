const mockGetItem = jest.fn();
const mockSetItem = jest.fn();
const mockRemoveItem = jest.fn();

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: (name: string) => mockGetItem(name),
    setItem: (name: string, value: string) => mockSetItem(name, value),
    removeItem: (name: string) => mockRemoveItem(name),
  },
}));

import { defaultSettingsState } from "../settings-state";

// The store starts hydrating the moment the module loads, so each case configures the
// storage first and then loads a fresh copy of the store.
const loadSettingsStore = async () => {
  jest.resetModules();
  const { useSettingsStore, settingsReady } =
    require("../settings") as typeof import("../settings");
  await settingsReady;
  return useSettingsStore;
};

const storedSettings = (overrides: Record<string, unknown>) =>
  JSON.stringify({ state: { ...defaultSettingsState, ...overrides }, version: 0 });

let warnSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockSetItem.mockResolvedValue(undefined);
  mockRemoveItem.mockResolvedValue(undefined);
  // The storage adapter logs on failure by design, and most cases here provoke one.
  warnSpy = jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  warnSpy.mockRestore();
});

describe("settings persistence", () => {
  it.each(["maya", "theo"] as const)("restores the %s guide after relaunch", async (voice) => {
    mockGetItem.mockResolvedValue(null);
    const store = await loadSettingsStore();
    expect(store.getState().guidedBreathingVoice).toBe("paul");
    await store.getState().setGuidedBreathingVoice(voice);
    mockGetItem.mockResolvedValue(mockSetItem.mock.calls.at(-1)![1]);
    expect((await loadSettingsStore()).getState().guidedBreathingVoice).toBe(voice);
  });

  it("keeps whole-minute targets and saves half-minute changes across restarts", async () => {
    mockGetItem.mockResolvedValue(storedSettings({ timeLimit: 3_600_000 }));
    const store = await loadSettingsStore();
    expect(store.getState().timeLimit).toBe(3_600_000);
    await store.getState().decreaseTimeLimit();
    expect(store.getState().timeLimit).toBe(3_570_000);
    const [key, saved] = mockSetItem.mock.calls.at(-1)!;
    expect(key).toBe("settings-storage");
    mockGetItem.mockResolvedValue(saved);
    const restored = await loadSettingsStore();
    expect(restored.getState().timeLimit).toBe(3_570_000);
    await restored.getState().increaseTimeLimit();
    await restored.getState().increaseTimeLimit();
    expect(restored.getState().timeLimit).toBe(3_600_000);
  });

  it("finishes hydration on the defaults when the stored payload cannot be read", async () => {
    mockGetItem.mockRejectedValue(new Error("storage unavailable"));

    const useSettingsStore = await loadSettingsStore();

    // Hydration must complete. If it does not, `useHydration` never turns true and the app
    // shows an empty view on every launch.
    expect(require("../settings-storage").useStorageStatus.getState().ready).toBe(true);
    expect(useSettingsStore.getState().theme).toBe(defaultSettingsState.theme);
  });

  it("finishes hydration on the defaults when the stored payload is damaged", async () => {
    // A write cut short by a process kill leaves incomplete JSON behind.
    mockGetItem.mockResolvedValue('{"state":{"theme":"dar');

    const useSettingsStore = await loadSettingsStore();

    expect(require("../settings-storage").useStorageStatus.getState().ready).toBe(true);
    expect(useSettingsStore.getState().theme).toBe(defaultSettingsState.theme);
  });

  it("restores stored settings and keeps the store actions", async () => {
    mockGetItem.mockResolvedValue(storedSettings({ theme: "dark", vibrationEnabled: false }));

    const useSettingsStore = await loadSettingsStore();

    expect(require("../settings-storage").useStorageStatus.getState().ready).toBe(true);
    expect(useSettingsStore.getState().theme).toBe("dark");
    expect(useSettingsStore.getState().vibrationEnabled).toBe(false);
    expect(typeof useSettingsStore.getState().setTheme).toBe("function");
  });

  it("retries a read that failed before it falls back to the defaults", async () => {
    mockGetItem.mockRejectedValue(new Error("database is locked"));

    const useSettingsStore = await loadSettingsStore();

    // A transient failure must not cost the user their settings: falling back to the
    // defaults lets the next settings change overwrite whatever is still on disk.
    expect(mockGetItem.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(useSettingsStore.getState().theme).toBe(defaultSettingsState.theme);
  });

  it("recovers the stored settings when only the first read fails", async () => {
    mockGetItem
      .mockRejectedValueOnce(new Error("database is locked"))
      .mockResolvedValue(storedSettings({ theme: "dark" }));

    const useSettingsStore = await loadSettingsStore();

    expect(useSettingsStore.getState().theme).toBe("dark");
  });

  it("does not retry a damaged payload", async () => {
    mockGetItem.mockResolvedValue('{"state":{"theme":"dar');

    await loadSettingsStore();

    // Text that will not parse now will not parse on a second read either. At most one
    // read per hydration attempt, with no further attempts.
    expect(mockGetItem.mock.calls.length).toBe(1);
  });

  it("repairs an out-of-range stored value instead of failing", async () => {
    mockGetItem.mockResolvedValue(storedSettings({ theme: "sepia", timeLimit: -1 }));

    const useSettingsStore = await loadSettingsStore();

    expect(require("../settings-storage").useStorageStatus.getState().ready).toBe(true);
    expect(useSettingsStore.getState().theme).toBe("light");
    expect(useSettingsStore.getState().timeLimit).toBe(0);
  });
});

describe("personal patterns", () => {
  it.each([true, false])("migrates the old customized rhythm once (active %s)", async (enabled) => {
    mockGetItem.mockResolvedValue(
      JSON.stringify({
        version: 0,
        state: {
          customPatternEnabled: enabled,
          customPatternSteps: [4500, 1500, 4000, 2000],
          selectedPatternPresetId: "coherent",
          screenOff: true,
        },
      }),
    );
    const store = await loadSettingsStore();
    const [saved] = store.getState().customPatterns;
    expect(saved).toMatchObject({ name: "My pattern", steps: [4500, 1500, 4000, 2000] });
    expect(store.getState().selectedCustomPatternId).toBe(enabled ? saved!.id : null);
    expect(store.getState().selectedPatternPresetId).toBe("coherent");
    await store.getState().increaseTimeLimit();
    mockGetItem.mockResolvedValue(mockSetItem.mock.calls.at(-1)![1]);
    await (require("../settings") as typeof import("../settings")).restoreSettings();
    expect(store.getState().customPatterns).toEqual([saved]);
    expect(store.getState().screenOff).toBe(true);
    await store.getState().deletePattern(saved!.id);
    mockGetItem.mockResolvedValue(mockSetItem.mock.calls.at(-1)![1]);
    await (require("../settings") as typeof import("../settings")).restoreSettings();
    expect(store.getState().customPatterns).toEqual([]);
    expect(store.getState().selectedCustomPatternId).toBeNull();
    expect(store.getState().selectedPatternPresetId).toBe("coherent");
  });

  it("keeps copies independent, rejects conflicting names and persists selection", async () => {
    mockGetItem.mockResolvedValue(null);
    const store = await loadSettingsStore();
    const { savePattern, selectPattern, deletePattern } = store.getState();
    selectPattern("awake");
    const a = (await savePattern(" Evening ", [5500, 0, 5500, 0]))!;
    const b = (await savePattern("Bedtime", store.getState().customPatterns[0]!.steps))!;
    expect(a).not.toEqual(b);
    expect(await savePattern(" eVeNiNg ", [1000, 0, 1000, 0], b)).toBeUndefined();
    expect(await savePattern(" Square ", [1000, 0, 1000, 0])).toBeUndefined();
    expect(await savePattern("Morning", [4000, 500, 7000, 0], a)).toEqual(a);
    expect(store.getState().selectedCustomPatternId).toBe(b);
    mockGetItem.mockResolvedValue(mockSetItem.mock.calls.at(-1)![1]);
    await (require("../settings") as typeof import("../settings")).restoreSettings();
    expect(store.getState().customPatterns).toEqual([
      { id: b, name: "Bedtime", steps: [5500, 0, 5500, 0] },
      { id: a, name: "Morning", steps: [4000, 500, 7000, 0] },
    ]);
    selectPattern("deep-calm");
    expect(store.getState().selectedCustomPatternId).toBeNull();
    selectPattern(a);
    await deletePattern(b);
    expect(store.getState().selectedCustomPatternId).toBe(a);
    await deletePattern(a);
    expect(store.getState().selectedCustomPatternId).toBeNull();
    expect(store.getState().selectedPatternPresetId).toBe("deep-calm");
  });
});

describe("storage recovery", () => {
  const pattern = { id: "custom-7", name: "Night", steps: [4000, 0, 6000, 0] };
  const library = storedSettings({
    customPatterns: [pattern],
    selectedCustomPatternId: pattern.id,
  });
  it("cannot overwrite or delete an editor's original after another edit", async () => {
    mockGetItem.mockResolvedValue(library);
    const store = await loadSettingsStore();
    const { customPatterns, savePattern, deletePattern } = store.getState();
    const baseline = customPatterns[0]!;
    expect(await savePattern("Night", [4000, 0, 7000, 0], baseline.id, baseline)).toBe(baseline.id);
    expect(await savePattern("Late", baseline.steps, baseline.id, baseline)).toBeUndefined();
    expect(await deletePattern(baseline.id, baseline)).toBe(false);
    expect(mockSetItem).toHaveBeenCalledTimes(1);
    expect(await deletePattern(baseline.id, store.getState().customPatterns[0])).toBe(true);
  });
  it.each([5, "0", null])(
    "never replaces settings with unrecognized version %p",
    async (version) => {
      mockGetItem.mockResolvedValue(JSON.stringify({ version, state: defaultSettingsState }));
      const store = await loadSettingsStore();
      await (require("../settings") as typeof import("../settings")).restoreSettings(true);
      await store.getState().increaseTimeLimit();
      expect(require("../settings-storage").useStorageStatus.getState().issue).toBe("unreadable");
      expect(mockSetItem).not.toHaveBeenCalled();
      expect(mockRemoveItem).not.toHaveBeenCalled();
    },
  );
  it("protects the full library if one pattern is illegible", async () => {
    const damaged = storedSettings({
      customPatterns: [pattern, { ...pattern, id: "custom-8", steps: null }],
    });
    mockGetItem.mockResolvedValue(damaged);
    const store = await loadSettingsStore();
    await store.getState().increaseTimeLimit();
    expect(require("../settings-storage").useStorageStatus.getState().issue).toBe("damaged");
    expect(mockSetItem).not.toHaveBeenCalled();
    await (require("../settings") as typeof import("../settings")).restoreSettings(true);
    expect(mockSetItem).toHaveBeenCalledWith(
      expect.stringContaining("settings-storage-recovery-"),
      damaged,
    );
  });
  it("protects the previous library from all writes until retry restores it", async () => {
    mockGetItem.mockRejectedValue(new Error("locked"));
    const store = await loadSettingsStore();
    expect(mockGetItem).toHaveBeenCalledTimes(2);
    mockGetItem.mockResolvedValue(library);
    await store.getState().increaseTimeLimit();
    expect(await store.getState().savePattern("Other", [4000, 0, 6000, 0])).toBeUndefined();
    expect(mockSetItem).not.toHaveBeenCalled();
    await (require("../settings") as typeof import("../settings")).retrySettings();
    await store.getState().increaseTimeLimit();
    expect(JSON.parse(mockSetItem.mock.calls.at(-1)![1]).state.customPatterns).toEqual([pattern]);
  });
  it("only replaces damaged data after backing up the exact bytes on request", async () => {
    mockGetItem.mockResolvedValue('{"state":');
    const store = await loadSettingsStore();
    await store.getState().increaseTimeLimit();
    expect(mockSetItem).not.toHaveBeenCalled();
    await (require("../settings") as typeof import("../settings")).restoreSettings(true);
    expect(mockSetItem).toHaveBeenCalledWith(
      expect.stringContaining("settings-storage-recovery-"),
      '{"state":',
    );
    expect(mockRemoveItem).toHaveBeenCalledWith("settings-storage");
  });
  it("keeps the original and allows retry after failed creation, edit and delete", async () => {
    mockGetItem.mockResolvedValue(library);
    const store = await loadSettingsStore();
    const { savePattern, deletePattern } = store.getState();
    mockSetItem.mockRejectedValue(new Error("no space"));
    expect(await savePattern("New", [4000, 0, 6000, 0])).toBeUndefined();
    expect(await savePattern("Renamed", [4000, 0, 6000, 0], pattern.id)).toBeUndefined();
    expect(await deletePattern(pattern.id)).toBe(false);
    expect(store.getState().customPatterns).toEqual([pattern]);
    mockSetItem.mockResolvedValue(undefined);
    expect(await savePattern("Renamed", [4000, 0, 6000, 0], pattern.id)).toBe(pattern.id);
    expect(store.getState().customPatterns[0]?.name).toBe("Renamed");
  });
  it("retains concurrent timer changes while saving and serializes rapid writes", async () => {
    mockGetItem.mockResolvedValue(library);
    const store = await loadSettingsStore();
    const { savePattern, increaseTimeLimit } = store.getState();
    const results = await Promise.all([
      savePattern("Day", [4000, 0, 6000, 0]),
      increaseTimeLimit(),
      increaseTimeLimit(),
    ]);
    expect(results[0]).toBeDefined();
    mockGetItem.mockResolvedValue(mockSetItem.mock.calls.at(-1)![1]);
    const next = await loadSettingsStore();
    expect(next.getState().customPatterns.map((p) => p.name)).toEqual(["Day", "Night"]);
    expect(next.getState().timeLimit).toBe(180000);
  });
});
