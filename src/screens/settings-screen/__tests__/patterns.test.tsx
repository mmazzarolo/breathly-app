import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { AccessibilityInfo, Alert, Platform } from "react-native";
import { useSettingsStore as store } from "@breathly/stores/settings";
import { defaultSettingsState, selectedPattern } from "@breathly/stores/settings-state";
import { SettingsPatternEditorScreen } from "../pattern-editor";
import { SettingsPatternPickerScreen } from "../pattern-picker";
import { SettingsRootScreen } from "../settings-screen";

const mockPrevent = jest.fn();
jest.mock("@react-navigation/native", () => ({
  usePreventRemove: (enabled: boolean, handler: unknown) => mockPrevent(enabled, handler),
}));
jest.mock("@expo/vector-icons/Ionicons", () => () => null);
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
// The Android preset has no Compose host. Keep the real settings rows and
// steppers, and use the Alert adapter for the editor confirmation tests.
jest.mock("@expo/ui/jetpack-compose", () => ({
  useMaterialColors: () => ({}),
  Host: () => null,
  Switch: () => null,
}));
jest.mock("../confirmation", () => jest.requireActual("../confirmation.ts"));
jest.mock("@expo/ui/community/menu", () => ({
  MenuView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: { Light: "light" },
  impactAsync: async () => {},
}));

const navigation = {
  setOptions: jest.fn(),
  popTo: jest.fn(),
  dispatch: jest.fn(),
  navigate: jest.fn(),
  goBack: jest.fn(),
};
const props = (id?: string) => ({ navigation, route: { params: { id } } });
const editor = (id?: string) => (
  <SettingsPatternEditorScreen
    {...(props(id) as unknown as React.ComponentProps<typeof SettingsPatternEditorScreen>)}
  />
);
const press = (id: string) => fireEvent.press(screen.getByTestId("settings." + id));
const header = () =>
  navigation.setOptions.mock.calls.at(-1)![0] as {
    headerRight: () => React.ReactElement<{ onPress: () => void }>;
  };
const save = () =>
  Platform.OS === "android"
    ? press("pattern.save")
    : act(() => header().headerRight().props.onPress());

beforeEach(() => {
  jest.clearAllMocks();
  store.setState(defaultSettingsState);
});
afterEach(() => jest.restoreAllMocks());

it("saves a copy of the active preset, including skipped holds, and keeps drafts private", async () => {
  store.getState().selectPattern("coherent");
  await render(editor());
  expect(screen.getByText("11 seconds per breath")).toBeTruthy();
  await press("custom-pattern.step.1.increase");
  expect(screen.getByText("11.5 seconds per breath")).toBeTruthy();
  expect(screen.getByText(/short bell marks/)).toBeVisible();
  expect(store.getState().customPatterns).toEqual([]);
  await fireEvent.changeText(screen.getByTestId("settings.pattern.name"), " Square ");
  await save();
  expect(screen.getByText("A pattern named “Square” already exists.")).toBeTruthy();
  expect(navigation.popTo).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId("settings.pattern.name"), "  Evening  ");
  await save();
  expect(selectedPattern(store.getState())).toMatchObject({
    name: "Evening",
    steps: [5500, 500, 5500, 0],
  });
  expect(navigation.popTo).toHaveBeenCalledWith("SettingsPatternPicker", {
    focusId: store.getState().selectedCustomPatternId,
  });
});

it("keeps the draft after a failed write and saves it once on retry", async () => {
  await render(editor());
  await fireEvent.changeText(screen.getByTestId("settings.pattern.name"), "Night");
  await press("custom-pattern.step.0.increase");
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(new Error("disk full"));
  await save();
  expect(screen.getByText(/Your edits are still here/)).toBeVisible();
  expect(screen.getByDisplayValue("Night")).toBeVisible();
  expect(navigation.popTo).not.toHaveBeenCalled();
  expect(store.getState().customPatterns).toEqual([]);
  await save();
  expect(store.getState().customPatterns).toMatchObject([
    { name: "Night", steps: [4500, 4000, 4000, 4000] },
  ]);
  expect(navigation.popTo).toHaveBeenCalledTimes(1);
});

it("duplicates a draft independently and does not apply its edits to the original", async () => {
  const id = await store.getState().savePattern("Evening", [4000, 0, 6000, 0]);
  await render(editor(id));
  await press("custom-pattern.step.2.increase");
  await press("pattern.duplicate");
  await save();
  expect(screen.getByDisplayValue("Evening")).toBeVisible();
  expect(navigation.popTo).not.toHaveBeenCalled();
  expect(store.getState().customPatterns).toMatchObject([
    { name: "Evening 2", steps: [4000, 0, 6500, 0] },
    { name: "Evening", steps: [4000, 0, 6000, 0] },
  ]);
});

it("confirms with the last preset before removing the active pattern", async () => {
  store.getState().selectPattern("awake");
  const id = await store.getState().savePattern("Evening", [4000, 0, 6000, 0]);
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  await render(editor(id));
  await press("pattern.delete");
  expect(prompt.mock.calls[0]![1]).toMatch(/Your next session will use Awake/);
  expect(store.getState().customPatterns).toHaveLength(1);
  await act(() => {
    prompt.mock.calls[0]![2]![1]!.onPress?.();
  });
  expect(store.getState().customPatterns).toHaveLength(0);
  expect(selectedPattern(store.getState()).id).toBe("awake");
});

it("reads only active phases and returns directly to settings on selection", async () => {
  await render(
    <SettingsPatternPickerScreen
      {...(props() as unknown as React.ComponentProps<typeof SettingsPatternPickerScreen>)}
    />,
  );
  const row = screen.getByLabelText("Coherent, Inhale 5.5 seconds, Exhale 5.5 seconds");
  await fireEvent.press(row);
  expect(navigation.goBack).toHaveBeenCalled();
  expect(selectedPattern(store.getState()).id).toBe("coherent");
});

const root = () => (
  <SettingsRootScreen
    {...(props() as unknown as React.ComponentProps<typeof SettingsRootScreen>)}
  />
);
it("combines reasons and only applies the fixes selected by the user", async () => {
  await store.getState().savePattern("Short", [4000, 500, 6000, 0]);
  store.setState({ timeLimit: 0, screenOff: true, guidedBreathingVoice: "disabled" });
  await render(root());
  expect(screen.getByText(/Choose a duration and a sound/)).toBeVisible();
  expect(screen.getByText(/0.5-second hold is too short/)).toBeVisible();
  await press("choose-duration");
  expect(store.getState().timeLimit).toBe(0);
  await press("timer.increase");
  expect(screen.queryByText("Choose sound")).toBeNull();
  await press("fix");
  expect(store.getState().guidedBreathingVoice).toBe("bell");
  expect(screen.getByTestId("settings.screen-off")).toBeChecked();
  expect(store.getState().timeLimit).toBe(30_000);
});
it("can clear an unavailable preference without enabling it again on repair", async () => {
  store.setState({ guidedBreathingVoice: "disabled", screenOff: true });
  await render(root());
  expect(screen.getByText("Choose sound")).toBeVisible();
  await press("keep-off");
  expect(screen.queryByText("Choose sound")).toBeNull();
  expect(store.getState().screenOff).toBe(false);
  await press("screen-off.unavailable");
  expect(screen.getByText("Choose sound")).toBeVisible();
  await act(() => {
    store.getState().setGuidedBreathingVoice("laura");
  });
  expect(screen.getByTestId("settings.screen-off")).not.toBeChecked();
});
it("returns to the unsaved original when a duplicate is dismissed", async () => {
  const id = await store.getState().savePattern("Afternoon", [5500, 0, 5500, 0]);
  await render(editor(id));
  await press("custom-pattern.step.2.increase");
  await press("pattern.duplicate");
  expect(screen.getByDisplayValue("Afternoon 2")).toBeVisible();
  const [guard, back] = mockPrevent.mock.calls.at(-1)!;
  expect(guard).toBe(true);
  await act(() => back({ data: { action: { type: "GO_BACK" } } }));
  expect(screen.getByDisplayValue("Afternoon")).toBeVisible();
  expect(screen.getByText("11.5 seconds per breath")).toBeVisible();
  expect(navigation.dispatch).not.toHaveBeenCalled();
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const action = { type: "GO_BACK" };
  await act(() => mockPrevent.mock.calls.at(-1)![1]({ data: { action } }));
  expect(prompt.mock.calls[0]![0]).toBe("Discard changes?");
  await act(() => {
    prompt.mock.calls[0]![2]![1]!.onPress?.();
  });
  expect(navigation.dispatch).toHaveBeenCalledWith(action);
  expect(selectedPattern(store.getState()).steps[2]).toBe(5500);
});
it("shows the named step only for the affected active pattern", async () => {
  const inactive = await store.getState().savePattern("Test", [4000, 500, 6000, 0]);
  const active = await store.getState().savePattern("Test 2", [4000, 500, 6000, 500]);
  store.setState({ screenOff: true });
  await render(editor(inactive));
  expect(screen.queryByText(/too short/)).toBeNull();
  await screen.unmount();
  await render(editor(active));
  expect(screen.getByText(/0.5-second hold after inhale is too short/)).toBeVisible();
  await press("pattern.duplicate");
  expect(screen.getByDisplayValue("Test 3")).toBeVisible();
});
it("shows half-minute targets separately from the end of the last breath", async () => {
  await render(root());
  const value = () => screen.getByTestId("settings.timer.value");
  expect(value()).toHaveTextContent("2 min");
  await press("timer.increase");
  expect(value()).toHaveTextContent("2.5 min");
  expect(screen.getByTestId("settings.planned")).toHaveTextContent("10 breaths · finishes at 2:36");
  await press("timer.decrease");
  await press("timer.decrease");
  expect(value()).toHaveTextContent("1.5 min");
  expect(screen.getByTestId("settings.planned")).toHaveTextContent("6 breaths · finishes at 1:32");
});

it("exposes one adjustable duration with units to a screen reader", async () => {
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
  await render(root());
  const timer = screen.getByRole("adjustable", { name: "Target time" });
  expect(timer.props.accessibilityValue.text).toBe("2 minutes");
  expect(screen.queryByLabelText("Decrease Target time")).toBeNull();
  const adjust = (actionName: string) =>
    fireEvent(timer, "accessibilityAction", { nativeEvent: { actionName } });
  await adjust("decrement");
  expect(timer.props.accessibilityValue.text).toBe("1 minute 30 seconds");
  await adjust("decrement");
  expect(timer.props.accessibilityValue.text).toBe("1 minute");
  await adjust("decrement");
  expect(timer.props.accessibilityValue.text).toBe("30 seconds");
  await adjust("decrement");
  await adjust("decrement");
  expect(timer.props.accessibilityValue.text).toBe("No limit");
  await adjust("increment");
  expect(timer.props.accessibilityValue.text).toBe("30 seconds");
});

it("reports skipped holds and fractional seconds to the screen reader without changing a cancelled draft", async () => {
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
  const id = await store.getState().savePattern("Evening", [5500, 0, 5500, 0]);
  await render(editor(id));
  const hold = screen.getByRole("adjustable", { name: "Hold after exhale" });
  expect(hold.props.accessibilityValue.text).toBe("Off");
  await fireEvent(hold, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
  expect(hold.props.accessibilityValue.text).toBe("0.5 seconds");
  await screen.unmount();
  expect(selectedPattern(store.getState()).steps).toEqual([5500, 0, 5500, 0]);
});
