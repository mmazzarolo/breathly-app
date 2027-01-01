import { act, render, screen, fireEvent } from "@testing-library/react-native";
import React from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { setupGuidedBreathingAudio, playGuidedBreathingSound } from "@breathly/services/audio";
import { useSettingsStore } from "@breathly/stores/settings";
import { ExerciseScreen } from "../exercise-screen";

const mockGuard = jest.fn();
jest.mock("@react-navigation/native", () => ({
  usePreventRemove: (enabled: boolean, handler: unknown) => mockGuard(enabled, handler),
}));
jest.mock("@expo/vector-icons/Ionicons", () => () => null);
jest.mock("expo-keep-awake", () => ({ useKeepAwake: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@breathly/services/audio", () => ({
  setupGuidedBreathingAudio: jest.fn().mockResolvedValue(undefined),
  playGuidedBreathingSound: jest.fn(),
  releaseGuidedBreathingAudio: jest.fn().mockResolvedValue(undefined),
  stopGuidedBreathingAudio: jest.fn(),
}));
const originalPlatform = Platform.OS;
afterEach(() => {
  Object.defineProperty(Platform, "OS", { configurable: true, value: originalPlatform });
  jest.clearAllMocks();
  jest.useRealTimers();
});

it.each(["ios", "android"])(
  "preserves %s screen reader cues without enabling recorded audio",
  async (platform) => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: platform });
    jest.useFakeTimers();
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
    useSettingsStore.setState({ guidedBreathingVoice: "disabled", vibrationEnabled: false });
    const props = {
      navigation: { goBack: jest.fn() },
      route: { key: "exercise", name: "Exercise" },
    } as unknown as React.ComponentProps<typeof ExerciseScreen>;
    await render(<ExerciseScreen {...props} />);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(5000);
    });

    const step = screen.getByTestId("exercise.step");
    expect(step).toHaveProp("accessibilityLiveRegion", "polite");
    expect(step).toHaveProp("accessibilityLabel", "Inhale, 4 seconds");
    expect(step).toHaveProp("numberOfLines", 1);
    expect(step).toHaveProp("adjustsFontSizeToFit", true);
    // TalkBack reads the live region directly. VoiceOver needs a separate announcement.
    const announcements = jest.mocked(AccessibilityInfo.announceForAccessibility).mock.calls;
    expect(announcements.filter(([message]) => message === "Inhale, 4 seconds")).toHaveLength(
      platform === "ios" ? 1 : 0,
    );
    expect(setupGuidedBreathingAudio).not.toHaveBeenCalled();
    expect(playGuidedBreathingSound).not.toHaveBeenCalled();
    await screen.unmount();
  },
);

it.each(["maya", "theo"] as const)("avoids speaking over the %s voice cue", async (voice) => {
  jest.useFakeTimers();
  useSettingsStore.setState({
    guidedBreathingVoice: voice,
    vibrationEnabled: false,
    screenOff: false,
  });
  const props = {
    navigation: { goBack: jest.fn() },
    route: { key: "exercise", name: "Exercise" },
  } as unknown as React.ComponentProps<typeof ExerciseScreen>;
  await render(<ExerciseScreen {...props} />);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(5000);
  });
  expect(setupGuidedBreathingAudio).toHaveBeenCalledWith(voice);
  expect(playGuidedBreathingSound).toHaveBeenCalledWith("breatheIn");
  expect(screen.getByTestId("exercise.step")).toHaveProp("accessibilityLiveRegion", "none");
  expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalledWith("Inhale, 4 seconds");
  await screen.unmount();
});

it("pauses instead of leaving, identifies each hold and keeps Resume below End session", async () => {
  jest.useFakeTimers();
  useSettingsStore.setState({
    guidedBreathingVoice: "disabled",
    vibrationEnabled: false,
    timeLimit: 120000,
    selectedPatternPresetId: "square",
  });
  const goBack = jest.fn();
  const props = {
    navigation: { goBack },
    route: { key: "exercise", name: "Exercise" },
  } as unknown as React.ComponentProps<typeof ExerciseScreen>;
  await render(<ExerciseScreen {...props} />);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(7500);
  });
  expect(screen.queryByTestId("exercise.close")).toBeNull();
  const [guard, pause] = mockGuard.mock.calls.at(-1)!;
  expect(guard).toBe(true);
  await act(() => pause());
  expect(goBack).not.toHaveBeenCalled();
  expect(screen.getByText("Hold after inhale · 2:00 left")).toBeVisible();
  expect(screen.getAllByRole("button").map((b) => b.props.accessibilityLabel)).toEqual([
    "End session",
    "Resume",
  ]);
  await fireEvent.press(screen.getByTestId("exercise.resume"));
  await act(async () => {
    await jest.advanceTimersByTimeAsync(8000);
  });
  await fireEvent.press(screen.getByTestId("exercise.pause"));
  expect(screen.getByText("Hold after exhale · 1:52 left")).toBeVisible();
});
it("offers a quiet retry on setup failure and leaves saved audio preferences alone", async () => {
  jest.useFakeTimers();
  useSettingsStore.setState({
    guidedBreathingVoice: "paul",
    vibrationEnabled: true,
    screenOff: false,
  });
  jest.mocked(setupGuidedBreathingAudio).mockRejectedValueOnce(new Error("no audio"));
  const replace = jest.fn();
  const props = {
    navigation: { replace },
    route: { key: "exercise", name: "Exercise" },
  } as unknown as React.ComponentProps<typeof ExerciseScreen>;
  await render(<ExerciseScreen {...props} />);
  // Android defers player setup until the still part of the countdown.
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1200);
  });
  expect(screen.getByText("Audio unavailable")).toBeVisible();
  await fireEvent.press(screen.getByText("Start without sound"));
  expect(replace).toHaveBeenCalledWith("Exercise", { silent: true });
  await screen.unmount();
  useSettingsStore.setState({ screenOff: true, timeLimit: 30000 });
  await render(<ExerciseScreen {...props} route={{ ...props.route, params: { silent: true } }} />);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(3100);
  });
  expect(screen.getByText("Inhale")).toBeVisible();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(33000);
  });
  await fireEvent.press(screen.getByTestId("exercise.repeat"));
  expect(replace).toHaveBeenLastCalledWith("Exercise", { silent: true });
  expect(setupGuidedBreathingAudio).toHaveBeenCalledTimes(1);
  expect(useSettingsStore.getState()).toMatchObject({
    screenOff: true,
    guidedBreathingVoice: "paul",
    vibrationEnabled: true,
  });
});
