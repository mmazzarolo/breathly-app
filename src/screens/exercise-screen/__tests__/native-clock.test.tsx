import { act, renderHook } from "@testing-library/react-native";
import { AppState, Platform, type AppStateStatus } from "react-native";
import { patternPresets } from "@breathly/assets/pattern-presets";
import { playGuidedBreathingSound, setupGuidedBreathingAudio } from "@breathly/services/audio";
import { useSettingsStore } from "@breathly/stores/settings";
import { guidePlan, nextTick, phaseAt, preparation } from "../guide-plan";
import { useSessionClock } from "../use-session-clock";

jest.mock("@breathly/design/native-art", () => ({ nativeArt: true }));
jest.mock("@breathly/services/audio", () => ({
  setupGuidedBreathingAudio: jest.fn().mockResolvedValue(undefined),
  releaseGuidedBreathingAudio: jest.fn().mockResolvedValue(undefined),
  stopGuidedBreathingAudio: jest.fn(),
  playGuidedBreathingSound: jest.fn(),
  playEndingBellSound: jest.fn(),
}));

let lifecycle: (state: AppStateStatus) => void;
beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, cb) => {
    lifecycle = cb as typeof lifecycle;
    return { remove: jest.fn() };
  });
  useSettingsStore.setState({
    screenOff: false,
    guidedBreathingVoice: "paul",
    timeLimit: 60000,
    vibrationEnabled: false,
    selectedCustomPatternId: null,
    selectedPatternPresetId: "square",
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  jest.useRealTimers();
});
const advance = async (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

it.each(patternPresets)(
  "keeps every $name boundary and skips zero duration phases",
  ({ steps }) => {
    const plan = guidePlan(steps, 60000);
    const tokens = new Set<number>();
    let calls = 0;
    for (let ms = 0; ms < preparation + plan.end;) {
      const phase = phaseAt(plan, ms);
      if (phase) tokens.add(phase.token);
      const delta = nextTick(plan, ms);
      expect(delta).toBeGreaterThan(0);
      expect(phaseAt(plan, ms + delta - 0.01)?.token).toBe(phase?.token);
      ms += delta;
      calls++;
    }
    expect(calls).toBeLessThan(110);
    expect(tokens.size).toBeGreaterThan(5);
  },
);

it("keeps a single native timeline through timer updates, holds and reversed motion", async () => {
  const initial = Date.now();
  const hook = await renderHook(useSessionClock);
  await advance(3000);
  const inhale = hook.result.current.motion;
  expect(inhale).toEqual([0, 4000, initial + 3000]);
  await advance(960);
  expect(hook.result.current.ms).toBe(3000);
  await advance(1040);
  expect(hook.result.current.motion).toBe(inhale);
  await advance(2000);
  expect(hook.result.current.motion).toBeUndefined();
  await advance(4000);
  expect(hook.result.current.motion).toEqual([1, 4000, initial + 11000]);
  expect(playGuidedBreathingSound).toHaveBeenCalledTimes(3);
  await hook.unmount();
});

it("seeks on resume without replaying the cue or counting time spent away", async () => {
  const initial = Date.now();
  const hook = await renderHook(useSessionClock);
  await advance(4625);
  await act(async () => {
    lifecycle("background");
  });
  await advance(10000);
  await act(async () => {
    lifecycle("active");
  });
  expect(hook.result.current.motion).toBeUndefined();
  expect(hook.result.current.ms).toBe(4625);
  await act(async () => hook.result.current.control("play"));
  expect(hook.result.current.motion).toEqual([0, 4000, initial + 13000]);
  expect(playGuidedBreathingSound).toHaveBeenCalledTimes(1);
  await advance(2375);
  expect(hook.result.current.motion).toBeUndefined();
  expect(playGuidedBreathingSound).toHaveBeenCalledTimes(2);
  await hook.unmount();
});

it("keeps Android player creation out of the opening and cancels pending setup", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  const first = await renderHook(useSessionClock);
  await advance(990);
  await first.unmount();
  await advance(2000);
  expect(setupGuidedBreathingAudio).not.toHaveBeenCalled();
  const next = await renderHook(useSessionClock);
  await advance(1000);
  expect(setupGuidedBreathingAudio).not.toHaveBeenCalled();
  await advance(2000);
  expect(setupGuidedBreathingAudio).toHaveBeenCalledTimes(1);
  expect(playGuidedBreathingSound).toHaveBeenCalledWith("breatheIn");
  await next.unmount();
});

it("waits at the end of the countdown if Android is still preparing the first cue", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  jest
    .mocked(setupGuidedBreathingAudio)
    .mockImplementationOnce(() => new Promise<void>((resolve) => setTimeout(resolve, 2400)));
  const hook = await renderHook(useSessionClock);
  await advance(3400);
  expect(hook.result.current.state).toBe("preparing");
  expect(playGuidedBreathingSound).not.toHaveBeenCalled();
  await advance(100);
  expect(hook.result.current.ms).toBe(preparation);
  expect(playGuidedBreathingSound).toHaveBeenCalledWith("breatheIn");
  await advance(3999);
  expect(playGuidedBreathingSound).toHaveBeenCalledTimes(1);
  await advance(1);
  expect(playGuidedBreathingSound).toHaveBeenLastCalledWith("hold");
  await hook.unmount();
});

it("offers the silent fallback if native cue setup stalls", async () => {
  jest.mocked(setupGuidedBreathingAudio).mockImplementationOnce(() => new Promise(() => {}));
  const hook = await renderHook(useSessionClock);
  await advance(16000);
  expect(hook.result.current.state).toBe("failed");
  expect(playGuidedBreathingSound).not.toHaveBeenCalled();
  await hook.unmount();
});

it.each(["paul", "maya", "theo", "laura"] as const)(
  "uses a short bell only on the short %s step",
  async (voice) => {
    useSettingsStore.setState({ guidedBreathingVoice: voice });
    await useSettingsStore.getState().savePattern("Quick " + voice, [4000, 500, 5000, 2000]);
    const hook = await renderHook(useSessionClock);
    await advance(12501);
    expect(setupGuidedBreathingAudio).toHaveBeenCalledWith(voice, true);
    expect(jest.mocked(playGuidedBreathingSound).mock.calls.map((call) => call[0])).toEqual([
      "breatheIn",
      "shortBell",
      "breatheOut",
      "hold",
    ]);
    await hook.unmount();
  },
);
