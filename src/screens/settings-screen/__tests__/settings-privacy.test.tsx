import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { Alert, Clipboard, Linking } from "react-native";
import { SettingsRootScreen } from "../settings-screen";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock("@expo/vector-icons/Ionicons", () => () => null);

const policyURL = "https://breathly.app/android-privacy-policy.html";
const props = {
  navigation: { setOptions: jest.fn(), goBack: jest.fn() },
  route: { key: "settings", name: "SettingsRoot" },
} as unknown as React.ComponentProps<typeof SettingsRootScreen>;

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

it("opens the public policy only when requested", async () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  await render(<SettingsRootScreen {...props} />);
  expect(open).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText("Privacy policy"));
  expect(open).toHaveBeenCalledWith(policyURL);
});

it("copies the policy address on request when the device cannot open a browser", async () => {
  jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("No browser"));
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  await render(<SettingsRootScreen {...props} />);
  await fireEvent.press(screen.getByTestId("settings.privacy"));
  const copy = jest.spyOn(Clipboard, "setString").mockImplementation(() => {});
  const [, message, actions] = alert.mock.calls[0]!;
  expect(message).toBe("Copy the link and open it in your browser.");
  expect(actions?.map((a) => a.text)).toEqual(["Cancel", "Copy link"]);
  expect(copy).not.toHaveBeenCalled();
  actions![1]!.onPress?.();
  expect(copy).toHaveBeenCalledWith(policyURL);
});
