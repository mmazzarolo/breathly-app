import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import { useReduceMotion } from "@breathly/utils/use-accessibility-preferences";
import { driftMs, frozenDrift, useRibbonDrift } from "../ribbon-drift";

jest.mock("@breathly/utils/use-accessibility-preferences", () => ({ useReduceMotion: jest.fn() }));
jest.mock("react-native/Libraries/AppState/AppState", () => ({
  default: { currentState: "active", addEventListener: jest.fn() },
}));

let change: (status: AppStateStatus) => void;
const remove = jest.fn();
let now = 100000;
beforeEach(() => {
  jest.clearAllMocks();
  now = 100000;
  jest.spyOn(Date, "now").mockImplementation(() => now);
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, cb) => {
    change = cb as typeof change;
    return { remove };
  });
  jest.mocked(useReduceMotion).mockReturnValue(false);
});
afterEach(() => jest.restoreAllMocks());

it("closes the 14-second loop smoothly and stays inside the extra 5% on each side", async () => {
  const view = await renderHook(useRibbonDrift, { initialProps: true });
  const { duration, frames } = view.result.current.drift;
  expect(duration).toBe(14000);
  expect(frames).toHaveLength(121 * 5);
  expect(frames.slice(0, 5)).toEqual([0, 0, 1, 0, 0]);
  expect(frames.slice(-5)).toEqual(frames.slice(0, 5));
  for (let k = 0; k < 5; k++) {
    const incoming = frames[600 + k]! - frames[595 + k]!;
    const outgoing = frames[k + 5]! - frames[k]!;
    expect(Math.abs(outgoing - incoming)).toBeLessThan(0.0001);
  }
  for (let i = 0; i < frames.length; i += 5) {
    const b = frames[i]!,
      c = frames[i + 1]!,
      d = frames[i + 2]!,
      x = frames[i + 3]!,
      y = frames[i + 4]!;
    const height = d - b * c;
    expect(height).toBeGreaterThan(0.97);
    // Invert the transform at all four corners of the tallest stage.
    for (const u of [-0.5, 0.5]) {
      for (const v of [-0.5, 0.5]) {
        const source = (d * (u - x) - c * (v - y) * 0.745) / height;
        expect(Math.abs(source)).toBeLessThan(0.55);
      }
    }
  }
  await view.unmount();
});

it("freezes the exact Home pose on start without running a second animation", async () => {
  const view = await renderHook(useRibbonDrift, { initialProps: true });
  now += driftMs * 3.25;
  const frozen = frozenDrift(view.result.current.snapshot());
  expect(frozen.duration).toBe(0);
  expect(frozen.frames).toEqual(view.result.current.drift.frames.slice(150, 155));
  expect(frozen.frames[3]).toBe(0.0125);
  await view.unmount();
});

it("keeps the phase across backgrounding and navigation without ticking while hidden", async () => {
  const view = await renderHook(useRibbonDrift, { initialProps: true });
  now += 2846;
  await act(() => change("inactive"));
  const held = frozenDrift(2846);
  expect(view.result.current.drift).toEqual(held);
  now += 5000;
  await act(() => change("background"));
  expect(view.result.current.snapshot()).toBe(2846);
  await act(() => change("active"));
  now += 1000;
  await view.rerender(false);
  expect(remove).toHaveBeenCalledTimes(1);
  expect(view.result.current.drift).toEqual(frozenDrift(3846));
  now += 60000;
  await view.rerender(true);
  expect(view.result.current.snapshot()).toBe(3846);
  await view.unmount();
  expect(remove).toHaveBeenCalledTimes(2);
});

it("starts still with Reduce Motion and cancels immediately if it changes", async () => {
  jest.mocked(useReduceMotion).mockReturnValue(true);
  const view = await renderHook(useRibbonDrift, { initialProps: true });
  expect(view.result.current.drift).toEqual(frozenDrift());
  expect(AppState.addEventListener).not.toHaveBeenCalled();
  jest.mocked(useReduceMotion).mockReturnValue(false);
  await view.rerender(true);
  expect(view.result.current.drift.duration).toBe(driftMs);
  now += 4155;
  jest.mocked(useReduceMotion).mockReturnValue(true);
  await view.rerender(true);
  expect(view.result.current.snapshot()).toBe(0);
  expect(view.result.current.drift).toEqual(frozenDrift());
  expect(remove).toHaveBeenCalledTimes(1);
  await view.unmount();
});
