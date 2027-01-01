import { create } from "zustand";
import { patternPresets } from "@breathly/assets/pattern-presets";
import {
  adjustTimeLimit,
  defaultSettingsState,
  mergePersistedSettingsState,
  availableName,
  matchesRevision,
  type PatternRevision,
  selectedPattern,
  type CustomPatternSteps,
  timeLimitStepMs,
  type PersistedSettingsState,
  type Theme,
} from "@breathly/stores/settings-state";
import { GuidedBreathingMode } from "@breathly/types/guided-breathing-mode";
import {
  canWriteSettings,
  readSettings,
  serialize,
  sharedStorage,
  useStorageStatus,
  watchSettings,
  writeSettings,
} from "./settings-storage";

interface SettingsStore extends PersistedSettingsState {
  selectPattern: (id: string) => void;
  savePattern: (
    name: string,
    steps: CustomPatternSteps,
    id?: string,
    revision?: PatternRevision,
  ) => Promise<string | undefined>;
  deletePattern: (id: string, revision?: PatternRevision) => Promise<boolean>;
  resetTimeLimit: () => void;
  setTimeLimit: (milliseconds: number) => void;
  setGuidedBreathingVoice: (guidedBreathingVoice: GuidedBreathingMode) => unknown;
  increaseTimeLimit: () => unknown;
  decreaseTimeLimit: () => unknown;
  setShouldFollowSystemDarkMode: (shouldFollowSystemDarkMode: boolean) => unknown;
  setTheme: (theme: Theme) => unknown;
  setScreenOff: (enabled: boolean) => void;
  setVibrationEnabled: (vibrationEnabled: boolean) => unknown;
}

type Patch = Partial<PersistedSettingsState>;
// Only preference controls are optimistic. A tab must never merge an entire
// stale library, even when its storage events were delayed or a write failed.
let pending: Patch = {};
function warnBeforeUnload(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}

// Keep the tab unloadable without a prompt once its optimistic changes are safe.
function updatePending(next: Patch) {
  pending = next;
  if (Object.keys(pending).length) window.addEventListener("beforeunload", warnBeforeUnload);
  else window.removeEventListener("beforeunload", warnBeforeUnload);
}

const refresh = (useDefaults = false): Promise<void> =>
  readSettings(
    (value) =>
      useSettingsStore.setState((current) => {
        const merged = mergePersistedSettingsState(value, current);
        if (
          sharedStorage &&
          pending.selectedCustomPatternId &&
          !merged.customPatterns.some((p) => p.id === pending.selectedCustomPatternId)
        ) {
          const next = { ...pending };
          delete next.selectedCustomPatternId;
          updatePending(next);
        }
        return { ...merged, ...pending };
      }),
    useDefaults,
    sharedStorage &&
      useStorageStatus.getState().issue === "unsaved" &&
      Object.keys(pending).length > 0,
  );

async function persist(state: PersistedSettingsState) {
  const saved = pending;
  if (!(await writeSettings(state))) return false;
  if (sharedStorage) {
    const next = { ...pending };
    for (const key of Object.keys(saved) as (keyof Patch)[]) {
      if (next[key] === saved[key]) delete next[key];
    }
    updatePending(next);
  }
  return true;
}

const flushPreferences = (): Promise<boolean> =>
  serialize(async () => {
    if (sharedStorage) await refresh();
    return persist(useSettingsStore.getState());
  });

export const useSettingsStore = create<SettingsStore>((set, get) => {
  // Steppers must update immediately. Read the latest state at the head of the
  // queue so rapid changes also include any pattern transaction just completed.
  const change = (patch: Patch) => {
    if (!canWriteSettings()) return;
    if (sharedStorage) updatePending({ ...pending, ...patch });
    set(patch);
    return flushPreferences();
  };
  const commit = async (patch: Patch) => {
    if (!(await persist({ ...get(), ...patch }))) return false;
    set({ ...patch, ...pending });
    return true;
  };
  return {
    ...defaultSettingsState,
    selectPattern: (id) => {
      if (patternPresets.some((p) => p.id === id))
        void change({ selectedPatternPresetId: id, selectedCustomPatternId: null });
      else if (get().customPatterns.some((p) => p.id === id))
        void change({ selectedCustomPatternId: id });
    },
    savePattern: (name, steps, id, revision) =>
      serialize(async () => {
        if (sharedStorage) await refresh();
        const { customPatterns } = get();
        if (
          id &&
          revision &&
          !matchesRevision(
            customPatterns.find((p) => p.id === id),
            revision,
          )
        )
          return;
        const title = availableName(name, customPatterns, id);
        if (name.trim() && title !== name.trim()) return;
        if (id && !customPatterns.some((p) => p.id === id)) return;
        let next = Date.now();
        if (!id) {
          do {
            id = "custom-" + next++;
          } while (customPatterns.some((p) => p.id === id));
          if (
            !(await commit({
              customPatterns: [{ id, name: title, steps: [...steps] }, ...customPatterns],
              selectedCustomPatternId: id,
            }))
          )
            return;
        } else {
          if (
            !(await commit({
              customPatterns: customPatterns.map((p) =>
                p.id === id ? { ...p, name: title, steps: [...steps] } : p,
              ),
            }))
          )
            return;
        }
        return id;
      }),
    deletePattern: (id, revision) =>
      serialize(async () => {
        if (sharedStorage) await refresh();
        const state = get();
        if (
          revision &&
          !matchesRevision(
            state.customPatterns.find((p) => p.id === id),
            revision,
          )
        )
          return false;
        return commit({
          customPatterns: state.customPatterns.filter((p) => p.id !== id),
          selectedCustomPatternId:
            state.selectedCustomPatternId === id ? null : state.selectedCustomPatternId,
        });
      }),
    resetTimeLimit: () => void change({ timeLimit: defaultSettingsState.timeLimit }),
    setTimeLimit: (milliseconds) => void change({ timeLimit: adjustTimeLimit(0, milliseconds) }),
    setGuidedBreathingVoice: (guidedBreathingVoice) => change({ guidedBreathingVoice }),
    increaseTimeLimit: () =>
      change({ timeLimit: adjustTimeLimit(get().timeLimit, timeLimitStepMs) }),
    decreaseTimeLimit: () =>
      change({ timeLimit: adjustTimeLimit(get().timeLimit, -timeLimitStepMs) }),
    setShouldFollowSystemDarkMode: (shouldFollowSystemDarkMode) =>
      change({ shouldFollowSystemDarkMode }),
    setTheme: (theme) => change({ theme, shouldFollowSystemDarkMode: false }),
    setScreenOff: (screenOff) => void change({ screenOff }),
    setVibrationEnabled: (vibrationEnabled) => change({ vibrationEnabled }),
  };
});

export const restoreSettings = (useDefaults = false) => serialize(() => refresh(useDefaults));

export const settingsReady = restoreSettings();
watchSettings(() => void restoreSettings());
export const retrySettings = () => (canWriteSettings() ? flushPreferences() : restoreSettings());
export const useHydration = () => useStorageStatus((state) => state.ready);

export const useSelectedPatternName = () => useSettingsStore(selectedPattern).name;

export const useSelectedPatternSteps = () => useSettingsStore(selectedPattern).steps;
