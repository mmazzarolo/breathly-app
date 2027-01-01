import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { StepperControls } from "../settings-controls";

jest.mock("@expo/ui/jetpack-compose", () => ({
  useMaterialColors: () => ({
    secondaryContainer: "#DDDDDD",
    onSecondaryContainer: "#000000",
    onSurface: "#111111",
  }),
}));

jest.mock("@expo/vector-icons/Ionicons", () => () => null);
jest.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: { Light: "light" },
  impactAsync: async () => {},
}));

describe("Android settings stepper", () => {
  it.each(["59.5 min", "60 min", "No limit", "98.5 s", "Off"])(
    "shows %s without clipping to one line",
    async (value) => {
      await render(<StepperControls label="Duration" value={value} testID="timer" />);
      const display = screen.getByTestId("timer.value");
      expect(display).toHaveTextContent(value);
      expect(display.props.numberOfLines).toBeUndefined();
    },
  );

  it("labels both actions and allows a single tap on a fractional hold", async () => {
    const decrease = jest.fn();
    await render(
      <StepperControls
        label="Hold after inhale"
        value={0.5}
        fractionDigits={1}
        onDecrease={decrease}
        testID="hold"
      />,
    );
    expect(screen.getByTestId("hold.value")).toHaveTextContent("0.5");
    expect(screen.getByRole("button", { name: "Increase Hold after inhale" })).toBeVisible();
    await fireEvent.press(screen.getByRole("button", { name: "Decrease Hold after inhale" }));
    expect(decrease).toHaveBeenCalledTimes(1);
  });

  describe("holding a timer button", () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    const tick = () =>
      act(() => {
        jest.advanceTimersByTime(600);
      });

    it("repeats until released", async () => {
      const increase = jest.fn();
      await render(
        <StepperControls label="Exercise timer" value={2} onIncrease={increase} testID="timer" />,
      );
      const button = screen.getByTestId("timer.increase");
      await fireEvent(button, "longPress");
      await tick();
      expect(increase).toHaveBeenCalledTimes(4);
      await fireEvent(button, "pressOut");
      await tick();
      expect(increase).toHaveBeenCalledTimes(4);
    });

    it("stops at a limit even if the release event is lost", async () => {
      const increase = jest.fn();
      const timer = (value: number) => (
        <StepperControls
          label="Exercise timer"
          value={value}
          onIncrease={increase}
          increaseDisabled={value === 60}
          testID="timer"
        />
      );
      await render(timer(59));
      await fireEvent(screen.getByTestId("timer.increase"), "longPress");
      await screen.rerender(timer(60));
      expect(screen.getByTestId("timer.increase")).toBeDisabled();
      await tick();
      expect(increase).toHaveBeenCalledTimes(1);
      await screen.rerender(timer(59));
      await tick();
      expect(increase).toHaveBeenCalledTimes(1);
    });
  });
});
