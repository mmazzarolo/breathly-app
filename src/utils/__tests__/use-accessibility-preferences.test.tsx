import { act, render, screen } from "@testing-library/react-native";
import React from "react";
import { AccessibilityInfo, Text } from "react-native";
import { ReduceMotionProvider, useReduceMotion } from "../use-accessibility-preferences";

const Session = () => <Text>{useReduceMotion() ? "reduced" : "full"}</Text>;

const listenForChanges = () => {
  // Narrow the React Native mock to the boolean event overload.
  const listener = jest.mocked(
    AccessibilityInfo.addEventListener as (
      event: "reduceMotionChanged",
      handler: (enabled: boolean) => void,
    ) => { remove: () => void },
  );
  const remove = jest.fn();
  listener.mockReturnValue({ remove });
  return {
    remove,
    change: (enabled: boolean) =>
      act(() => {
        const handler = listener.mock.calls.find(([event]) => event === "reduceMotionChanged")?.[1];
        if (!handler) throw new Error("Missing Reduce Motion listener");
        handler(enabled);
      }),
  };
};

afterEach(() => {
  jest.clearAllMocks();
});

it.each([false, true])(
  "tracks Reduce Motion changes between sessions starting at %s",
  async (initial) => {
    const query = jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(initial);
    const { change, remove } = listenForChanges();
    const session = (
      <ReduceMotionProvider>
        <Session />
      </ReduceMotionProvider>
    );
    await render(session);
    expect(screen.getByText(initial ? "reduced" : "full")).toBeTruthy();

    await change(!initial);
    expect(screen.getByText(initial ? "full" : "reduced")).toBeTruthy();
    await screen.rerender(<ReduceMotionProvider />);
    await screen.rerender(session);
    expect(screen.getByText(initial ? "full" : "reduced")).toBeTruthy();

    await screen.rerender(<ReduceMotionProvider />);
    await change(initial);
    await screen.rerender(session);
    expect(screen.getByText(initial ? "reduced" : "full")).toBeTruthy();
    expect(query).toHaveBeenCalledTimes(1);
    await screen.unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  },
);

it("ignores an initial answer older than a change event", async () => {
  let answer!: (value: boolean) => void;
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockReturnValue(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  const { change } = listenForChanges();
  await render(
    <ReduceMotionProvider>
      <Session />
    </ReduceMotionProvider>,
  );
  expect(screen.getByText("reduced")).toBeTruthy();
  await change(false);
  await act(() => answer(true));
  expect(screen.getByText("full")).toBeTruthy();
});
