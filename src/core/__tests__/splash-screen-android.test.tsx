import { render } from "@testing-library/react-native";
import * as SplashScreen from "expo-splash-screen";
import React from "react";
import { Text } from "react-native";
import { SplashScreenManager } from "../splash-screen-manager.android";
import { maximumSplashWaitMs } from "../splash-screen-timing";

let mockReady = false;
jest.mock("@breathly/screens/home-screen/home-screen", () => ({
  useHomeScreenStatusStore: () => mockReady,
}));
jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn().mockResolvedValue(true),
  hideAsync: jest.fn().mockResolvedValue(undefined),
}));

beforeEach(() => {
  jest.useFakeTimers();
  mockReady = false;
  jest.mocked(SplashScreen.hideAsync).mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

function app() {
  return (
    <SplashScreenManager>
      <Text>Home</Text>
    </SplashScreenManager>
  );
}

it("holds the native launch window until Home mounts without a second splash image", async () => {
  expect(SplashScreen.preventAutoHideAsync).toHaveBeenCalledTimes(1);
  const view = await render(app());
  expect(view.getByText("Home")).toBeTruthy();
  expect(view.toJSON()).toMatchObject({ type: "Text", children: ["Home"] });
  expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
  mockReady = true;
  await view.rerender(app());
  expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(maximumSplashWaitMs);
  expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
});

it("releases the splash once if Home is delayed beyond the watchdog", async () => {
  const view = await render(app());
  jest.advanceTimersByTime(maximumSplashWaitMs - 1);
  expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  mockReady = true;
  await view.rerender(app());
  expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
});

it("clears the fallback on unmount", async () => {
  const view = await render(app());
  await view.unmount();
  jest.advanceTimersByTime(maximumSplashWaitMs);
  expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
});
