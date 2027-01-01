import { act, renderHook } from "@testing-library/react-native";
import { Animated, Platform } from "react-native";
import { patternPresets } from "@breathly/assets/pattern-presets";
import { fades, openingMs, useFineLine } from "../fine-line";
import { ribbonPath } from "../ribbon";

afterEach(() => jest.restoreAllMocks());

it.each(patternPresets)("keeps all 67 static cubic strands for $name", ({ steps }) => {
  const d = ribbonPath(steps, 402 / 299, 1.3);
  for (const command of ["M", "C", "S"]) expect(d.split(command)).toHaveLength(68);
  expect(d).not.toMatch(/NaN|Infinity/);
});

function opacity(curve: typeof fades.line, ms: number) {
  const { inputRange, outputRange } = curve;
  const i = inputRange.findIndex((t) => t >= ms);
  if (i === -1) return outputRange.at(-1)!;
  if (!i) return outputRange[0]!;
  const f = (ms - inputRange[i - 1]!) / (inputRange[i]! - inputRange[i - 1]!);
  return (1 - f) * outputRange[i - 1]! + f * outputRange[i]!;
}

it("matches Fine line, with no blank frames or premature inhale during preparation", () => {
  for (const curve of Object.values(fades)) {
    expect(curve.inputRange).toHaveLength(curve.outputRange.length);
    expect(curve.inputRange.every((x, i, a) => !i || x > a[i - 1]!)).toBe(true);
  }
  const layers = (ms: number) =>
    [fades.ribbon, fades.line, fades.fill].map((curve) => opacity(curve, ms));
  expect(layers(0)).toEqual([1, 0, 0]);
  expect(layers(310)).toEqual([0, 1, 0]);
  expect(layers(360)).toEqual([0, 1, 0]);
  expect(layers(660)[2]).toBeCloseTo(0.5);
  expect(layers(960)).toEqual([0, 0, 1]);
  expect(layers(2999)).toEqual([0, 0, 1]);
  expect(opacity(fades.word, 170)).toBe(0);
  expect(opacity(fades.count, 220)).toBe(1);
  const brightness = Array.from({ length: openingMs + 1 }, (_, ms) => Math.max(...layers(ms)));
  expect(Math.min(...brightness)).toBeGreaterThan(0.25);
});

type Input = { ms: number; playing: boolean; enabled: boolean };
const useTestOpening = ({ ms, playing, enabled }: Input) => useFineLine(ms, playing, enabled);
it("waits for playback, seeks without replaying and releases the native driver on cancel", async () => {
  const start = jest.fn(),
    stop = jest.fn();
  const timing = jest.spyOn(Animated, "timing").mockReturnValue({ start, stop, reset: jest.fn() });
  const initial = { ms: 0, playing: false, enabled: true };
  const view = await renderHook(useTestOpening, { initialProps: initial });
  expect(start).not.toHaveBeenCalled();
  const playing = { ...initial, playing: true };
  await view.rerender(playing);
  await view.rerender(playing);
  expect(start).toHaveBeenCalledTimes(1);
  expect(timing).toHaveBeenCalledWith(
    view.result.current!.clock,
    expect.objectContaining({ duration: 960, toValue: 960, useNativeDriver: true }),
  );
  await view.rerender({ ...playing, ms: 410 });
  expect(stop).toHaveBeenCalledTimes(1);
  expect(timing).toHaveBeenLastCalledWith(
    view.result.current!.clock,
    expect.objectContaining({ duration: 550 }),
  );
  await view.unmount();
  expect(stop).toHaveBeenCalledTimes(2);
});
it("lets the native fade finish when the first countdown tick arrives early", async () => {
  const start = jest.fn(),
    stop = jest.fn();
  const timing = jest.spyOn(Animated, "timing").mockReturnValue({ start, stop, reset: jest.fn() });
  const initial = { ms: 14, playing: true, enabled: true };
  const view = await renderHook(useTestOpening, { initialProps: initial });
  const opening = view.result.current;
  expect(opening).not.toBeNull();
  await view.rerender({ ...initial, ms: 1002 });
  expect(view.result.current).toBe(opening);
  expect(timing).toHaveBeenCalledTimes(1);
  expect(stop).not.toHaveBeenCalled();
  await act(async () => start.mock.calls[0]![0]({ finished: true }));
  expect(view.result.current).toBeNull();
  await view.unmount();
});

it("gives Android a draw before the fade and cancels a queued start", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  const frames: FrameRequestCallback[] = [];
  jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((cb) => frames.push(cb));
  const cancel = jest.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {});
  const start = jest.fn();
  jest.spyOn(Animated, "timing").mockReturnValue({ start, stop: jest.fn(), reset: jest.fn() });
  const initial = { ms: 1, playing: true, enabled: true };
  const first = await renderHook(useTestOpening, { initialProps: initial });
  frames[0]!(16);
  expect(start).not.toHaveBeenCalled();
  await first.unmount();
  expect(cancel).toHaveBeenCalledWith(2);
  frames[1]!(32);
  expect(start).not.toHaveBeenCalled();

  const next = await renderHook(useTestOpening, { initialProps: initial });
  frames[2]!(48);
  frames[3]!(64);
  expect(start).toHaveBeenCalledTimes(1);
  await next.rerender({ ...initial, ms: 405 });
  expect(start).toHaveBeenCalledTimes(2);
  expect(frames).toHaveLength(4);
  await next.unmount();
});
it("bypasses every fade for reduced motion and later session positions", async () => {
  const timing = jest.spyOn(Animated, "timing");
  const initial = { ms: 0, playing: true, enabled: false };
  const view = await renderHook(useTestOpening, { initialProps: initial });
  expect(view.result.current).toBeNull();
  for (const ms of [960, 1000, 2630, 3000, 19200]) {
    await view.rerender({ ...initial, enabled: true, ms });
    expect(view.result.current).toBeNull();
  }
  expect(timing).not.toHaveBeenCalled();
});
