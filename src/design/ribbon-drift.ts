import { useEffect, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";
import { useReduceMotion } from "@breathly/utils/use-accessibility-preferences";
import { driftFrame as frame, driftMs } from "./ribbon-geometry";

export { driftMs };
const samples = 120;

// Each pose is the affine matrix [1, b, c, d, x, y] about the center. Omit
// the constant 1 and express the two translations as fractions of the view.
// Both native views interpolate the same curve without any per-frame JS.
export type Drift = { start: number; duration: number; frames: number[] };

const loop = Array.from({ length: samples + 1 }, (_, i) => frame((i % samples) / samples)).flat();
const still: Drift = { start: 0, duration: 0, frames: frame(0) };

export function frozenDrift(elapsed = 0): Drift {
  if (!elapsed) return still;
  return { start: 0, duration: 0, frames: frame((elapsed % driftMs) / driftMs) };
}

type Clock = { start: number | null; offset: number };
const idle: Clock = { start: null, offset: 0 };
const position = (clock: Clock, now: number) =>
  clock.start === null ? clock.offset : Math.max(0, now - clock.start) % driftMs;

export function useRibbonDrift(focused: boolean) {
  const reduce = useReduceMotion();
  const [clock, setClock] = useState(idle);
  useEffect(() => {
    if (reduce) {
      setClock(idle);
      return;
    }
    const sync = (state: AppStateStatus | null) => {
      const active = focused && state === "active";
      const now = Date.now();
      setClock((prev) => {
        if (active === (prev.start !== null)) return prev;
        const offset = position(prev, now);
        return { start: active ? now - offset : null, offset };
      });
    };
    const subscription = focused ? AppState.addEventListener("change", sync) : null;
    sync(AppState.currentState);
    return () => subscription?.remove();
  }, [focused, reduce]);

  const drift = reduce
    ? still
    : clock.start === null
      ? frozenDrift(clock.offset)
      : { start: clock.start, duration: driftMs, frames: loop };
  return { drift, snapshot: () => (reduce ? 0 : position(clock, Date.now())) };
}
