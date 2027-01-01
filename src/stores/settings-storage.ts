import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { create } from "zustand";
import { delay } from "@breathly/utils/delay";
import {
  defaultSettingsState,
  hasDamagedLibrary,
  type PersistedSettingsState,
} from "./settings-state";

const key = "settings-storage";
export const sharedStorage = Platform.OS === "web" && typeof window !== "undefined";
type Issue = "unreadable" | "damaged" | "unsaved" | null;
export const useStorageStatus = create<{ ready: boolean; issue: Issue }>(() => ({
  ready: false,
  issue: null,
}));

export function canWriteSettings() {
  const { ready, issue } = useStorageStatus.getState();
  return ready && (!issue || issue === "unsaved");
}

// Lock the entire read/modify/write sequence across tabs when available.
// Privacy settings can deny access even when the Locks API is present.
async function withBrowserLock<T>(work: () => Promise<T>): Promise<T> {
  let started = false;
  try {
    if (navigator.locks)
      return await navigator.locks.request(key, () => {
        started = true;
        return work();
      });
  } catch (error) {
    if (started) throw error; // Never repeat a failed transaction.
  }
  return work();
}

// Serialize reads, ordinary preference writes and pattern transactions. In particular,
// an old timer write must never land after a newer library write.
let tail: Promise<unknown> = Promise.resolve();
export function serialize<T>(work: () => Promise<T>): Promise<T> {
  const result = tail.then(() => (sharedStorage ? withBrowserLock(work) : work()));
  tail = result.catch(() => undefined);
  return result;
}

export function watchSettings(refresh: () => void) {
  if (!sharedStorage) return;
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) refresh();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) refresh();
  });
}

export async function readSettings(
  restore: (value: unknown) => void,
  useDefaults = false,
  pending = false,
) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (attempt) await delay(50);
      const raw = await AsyncStorage.getItem(key);
      if (raw !== null) {
        let record;
        try {
          record = JSON.parse(raw);
        } catch {
          record = null;
        }
        // Never replace an unknown future version with an older schema.
        if (record?.version !== undefined && record.version !== 0) {
          useStorageStatus.setState({ ready: true, issue: "unreadable" });
          return;
        }
        if (
          !record?.state ||
          typeof record.state !== "object" ||
          Array.isArray(record.state) ||
          hasDamagedLibrary(record.state)
        ) {
          if (!useDefaults) {
            useStorageStatus.setState({ ready: true, issue: "damaged" });
            return;
          }
          // The person explicitly chose defaults. Preserve the exact damaged bytes
          // before allowing even a single preference to replace the old record.
          await AsyncStorage.setItem(key + "-recovery-" + Date.now(), raw);
          await AsyncStorage.removeItem(key);
          restore(defaultSettingsState);
        } else {
          // A newer browser tab could have added fields without bumping the
          // version. Never replace those fields with our older state shape.
          if (
            sharedStorage &&
            Object.keys(record.state).some(
              (field) =>
                !Object.hasOwn(defaultSettingsState, field) &&
                field !== "customPatternSteps" &&
                field !== "customPatternEnabled",
            )
          ) {
            useStorageStatus.setState({ ready: true, issue: "unreadable" });
            return;
          }
          restore(record.state);
        }
      } else if (sharedStorage) restore(defaultSettingsState);
      useStorageStatus.setState({ ready: true, issue: pending ? "unsaved" : null });
      return;
    } catch (error) {
      if (attempt) {
        console.warn("[settings] could not restore preferences", error);
        useStorageStatus.setState({ ready: true, issue: "unreadable" });
      }
    }
  }
}

export async function writeSettings(state: PersistedSettingsState) {
  if (!canWriteSettings()) return false;
  try {
    await AsyncStorage.setItem(key, JSON.stringify({ state, version: 0 }));
    useStorageStatus.setState({ issue: null });
    return true;
  } catch (error) {
    console.warn("[settings] could not save preferences", error);
    useStorageStatus.setState({ issue: "unsaved" });
    return false;
  }
}
