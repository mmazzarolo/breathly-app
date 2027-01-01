import React, {
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useState,
} from "react";
import { AccessibilityInfo } from "react-native";

const ReduceMotionContext = createContext(true);

// Keep one listener above navigation. The preference can change between sessions,
// while none of the animated components are mounted.
export function ReduceMotionProvider({ children }: PropsWithChildren) {
  // Avoid a frame of motion before the system answers.
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    let acceptInitialAnswer = true;
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      acceptInitialAnswer = false;
      setEnabled(value);
    });

    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (acceptInitialAnswer) setEnabled(value);
      })
      .catch(() => {
        // Keep the conservative default until the system sends a change.
      });

    return () => {
      acceptInitialAnswer = false;
      subscription?.remove();
    };
  }, []);

  return <ReduceMotionContext.Provider value={enabled}>{children}</ReduceMotionContext.Provider>;
}

export const useReduceMotion = () => useContext(ReduceMotionContext);
