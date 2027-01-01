import { act, render, renderHook, screen } from "@testing-library/react-native";
import { requireOptionalNativeModule } from "expo";
import React from "react";
import { AppState, type AppStateStatus, Text } from "react-native";
import { playEndingBellSound, setupGuidedBreathingAudio } from "@breathly/services/audio";
import { useSettingsStore } from "@breathly/stores/settings";
import { useSessionClock } from "../use-session-clock";

jest.mock("expo", () => {
  const transport = { start: jest.fn(), snapshot: jest.fn(), control: jest.fn() };
  return { requireOptionalNativeModule: () => transport };
});
jest.mock("@breathly/services/audio", () => ({
  setupGuidedBreathingAudio: jest.fn().mockResolvedValue(undefined),
  releaseGuidedBreathingAudio: jest.fn().mockResolvedValue(undefined),
  stopGuidedBreathingAudio: jest.fn(),
  playGuidedBreathingSound: jest.fn(),
  playEndingBellSound: jest.fn(),
}));
jest.mock("../use-exercise-haptics", () => {
  const haptic = jest.fn();
  return { useExerciseHaptics: () => haptic };
});
const player = requireOptionalNativeModule("BreathlySession") as unknown as {
  start: jest.Mock;
  snapshot: jest.Mock;
  control: jest.Mock;
};
function TestClock() {
  const { state, ms } = useSessionClock();
  return <Text testID="clock">{state + " " + Math.floor(ms)}</Text>;
}
let lifecycle: (next: AppStateStatus) => void;
beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, handler) => {
    lifecycle = handler as typeof lifecycle;
    return { remove: jest.fn() };
  });
  player.start.mockResolvedValue(undefined);
  player.control.mockResolvedValue(undefined);
  player.snapshot.mockResolvedValue({ state: "playing", ms: 5000 });
  useSettingsStore.setState({
    screenOff: true,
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
it.each(["paul", "laura", "maya", "theo"] as const)(
  "schedules %s through the final hold with the screen off",
  async (voice) => {
    useSettingsStore.setState({ timeLimit: 30_000, guidedBreathingVoice: voice });
    await render(<TestClock />);
    const [, selected, times, cues] = player.start.mock.calls[0]!;
    expect(selected).toBe(voice);
    // Two complete 16-second cycles after the 3-second countdown.
    expect(times.at(-1)).toBe(35_000);
    expect(cues).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 4]);
    await screen.unmount();
  },
);
it("starts exactly one timed native guide and reattaches to the current position", async () => {
  await render(<TestClock />);
  expect(player.start).toHaveBeenCalledTimes(1);
  const [id, voice, times, cues] = player.start.mock.calls[0]!;
  expect(voice).toBe("paul");
  expect(times).toHaveLength(16);
  expect(times.at(-1)).toBe(63000);
  expect(cues.slice(-2)).toEqual([2, 4]);
  expect(setupGuidedBreathingAudio).not.toHaveBeenCalled();
  await act(async () => {
    lifecycle("background");
    await jest.advanceTimersByTimeAsync(20000);
  });
  expect(player.snapshot).toHaveBeenCalledTimes(1);
  expect(player.control).not.toHaveBeenCalled();
  player.snapshot.mockResolvedValue({ state: "playing", ms: 25000 });
  await act(async () => {
    lifecycle("active");
  });
  expect(screen.getByTestId("clock")).toHaveTextContent("playing 25000");
  expect(player.start).toHaveBeenCalledTimes(1);
  await screen.unmount();
  expect(player.control).toHaveBeenCalledWith(id, "stop");
});
it("respects a native pause while away and never auto resumes", async () => {
  await render(<TestClock />);
  await act(async () => {
    lifecycle("background");
  });
  player.snapshot.mockResolvedValue({ state: "paused", ms: 8200 });
  await act(async () => {
    lifecycle("active");
    await jest.advanceTimersByTimeAsync(1800);
  });
  expect(screen.getByTestId("clock")).toHaveTextContent("paused 8200");
  expect(player.control).not.toHaveBeenCalled();
});
it("returns directly to Complete without replaying the bell", async () => {
  await render(<TestClock />);
  await act(async () => {
    lifecycle("background");
  });
  player.snapshot.mockResolvedValue({ state: "completed", ms: 69000 });
  await act(async () => {
    lifecycle("active");
  });
  expect(screen.getByTestId("clock")).toHaveTextContent("completed 63000");
  expect(playEndingBellSound).not.toHaveBeenCalled();
  expect(player.start).toHaveBeenCalledTimes(1);
});
it.each(["failed", "stopped"])(
  "keeps a native %s result even beyond the final breath",
  async (state) => {
    useSettingsStore.setState({ timeLimit: 30_000 });
    player.snapshot.mockResolvedValue({ state, ms: 41_000 });
    await render(<TestClock />);
    expect(screen.getByTestId("clock")).toHaveTextContent(state + " 41000");
    expect(playEndingBellSound).not.toHaveBeenCalled();
  },
);
it("releases the native player if an interruption pauses only the trailing bell", async () => {
  useSettingsStore.setState({ timeLimit: 30_000 });
  player.snapshot.mockResolvedValue({ state: "paused", ms: 35_200 });
  await render(<TestClock />);
  expect(screen.getByTestId("clock")).toHaveTextContent("completed 35000");
  expect(player.control).toHaveBeenCalledWith(expect.any(String), "stop");
  player.snapshot.mockResolvedValue({ state: "stopped", ms: 35_200 });
  await act(async () => {
    lifecycle("background");
    lifecycle("active");
    await jest.advanceTimersByTimeAsync(1000);
  });
  expect(screen.getByTestId("clock")).toHaveTextContent("completed 35000");
  expect(player.snapshot).toHaveBeenCalledTimes(1);
});
it("reports a rejected native start instead of running a silent clock", async () => {
  player.start.mockRejectedValueOnce(new Error("Cannot activate playback"));
  await render(<TestClock />);
  expect(screen.getByTestId("clock")).toHaveTextContent("failed 0");
  expect(player.control).toHaveBeenCalledWith(expect.any(String), "stop");
  player.snapshot.mockResolvedValue({ state: "stopped", ms: 0 });
  await act(async () => {
    lifecycle("background");
    lifecycle("active");
  });
  expect(screen.getByTestId("clock")).toHaveTextContent("failed 0");
  expect(player.snapshot).not.toHaveBeenCalled();
});
it("keeps the normal background pause with guidance disabled", async () => {
  useSettingsStore.setState({ guidedBreathingVoice: "disabled" });
  await render(<TestClock />);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(5100);
    lifecycle("background");
    await jest.advanceTimersByTimeAsync(20000);
    lifecycle("active");
  });
  expect(screen.getByTestId("clock")).toHaveTextContent("paused 5100");
  expect(player.start).not.toHaveBeenCalled();
  expect(setupGuidedBreathingAudio).not.toHaveBeenCalled();
});

it("uses the selected personal rhythm in the native cue schedule", async () => {
  await useSettingsStore.getState().savePattern("Gentle", [5500, 0, 6500, 500]);
  useSettingsStore.getState().setGuidedBreathingVoice("bell");
  await render(<TestClock />);
  const [, voice, times, cues] = player.start.mock.calls[0]!;
  expect(voice).toBe("bell");
  expect(times.slice(0, 4)).toEqual([3000, 8500, 15000, 15500]);
  expect(cues.slice(0, 4)).toEqual([0, 2, 3, 0]);
});

it("keeps the countdown still while the native player prepares and resumes on its actual timeline", async () => {
  player.snapshot.mockResolvedValue({ state: "preparing", ms: 0 });
  const clock = await renderHook(() => useSessionClock());
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1200);
  });
  expect(clock.result.current).toMatchObject({ state: "preparing", ms: 0 });
  player.snapshot.mockResolvedValue({ state: "playing", ms: 110 });
  await act(async () => {
    await jest.advanceTimersByTimeAsync(60);
  });
  expect(clock.result.current.state).toBe("playing");
  expect(clock.result.current.ms).toBeCloseTo(110, 0);
  expect(player.start).toHaveBeenCalledTimes(1);
  await clock.unmount();
});
