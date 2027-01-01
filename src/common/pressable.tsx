import * as Haptics from "expo-haptics";
import React, { FC, useEffect, useState } from "react";
import {
  GestureResponderEvent,
  Platform,
  TouchableOpacity,
  TouchableOpacityProps,
} from "react-native";
import { useInterval } from "@breathly/utils/use-interval";

interface PressableProps extends TouchableOpacityProps {
  onLongPressInterval?: () => unknown;
  longPressIntervalDelay?: number;
}

export const Pressable: FC<PressableProps> = ({
  children,
  onLongPressInterval,
  longPressIntervalDelay = 200,
  ...otherProps
}) => {
  const [currentlyLongPressed, setCurrentlyLongPressed] = useState(false);
  // Reaching a stepper limit can disable the control before press-out arrives.
  // Do not resume that old gesture when the user steps back from the limit.
  useEffect(() => {
    if (otherProps.disabled) setCurrentlyLongPressed(false);
  }, [otherProps.disabled]);
  // Increase the hitslop a bit for accessibility purposes.
  const hitSlop = {
    top: 4,
    bottom: 4,
    left: 4,
    right: 4,
  };
  // On iOS, I feel most "touch" events in the app work better with a light haptic feedback.
  const handlePressIn = (event: GestureResponderEvent) => {
    if (Platform.OS === "ios" && !otherProps.disabled) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    }
    otherProps.onPressIn?.(event);
  };
  // Invoke a callback every n ms while the button is being long pressed
  useInterval(
    () => {
      if (otherProps.disabled) return;
      if (Platform.OS === "ios") {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      }
      onLongPressInterval?.();
    },
    currentlyLongPressed && onLongPressInterval && !otherProps.disabled
      ? longPressIntervalDelay
      : null,
  );
  const handleLongPress = (event: GestureResponderEvent) => {
    otherProps.onLongPress?.(event);
    setCurrentlyLongPressed(true);
  };
  const handlePressOut = (event: GestureResponderEvent) => {
    otherProps.onPressOut?.(event);
    setCurrentlyLongPressed(false);
  };

  return (
    // The wrapper handlers must stay after the props spread so a caller-supplied
    // handler can't replace them; each one delegates to the caller's handler.
    <TouchableOpacity
      hitSlop={hitSlop}
      {...otherProps}
      onPressIn={handlePressIn}
      onLongPress={handleLongPress}
      onPressOut={handlePressOut}
    >
      {children}
    </TouchableOpacity>
  );
};
