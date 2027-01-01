import { useLayoutEffect, useState } from "react";
import { Animated, Easing, Platform } from "react-native";

export const openingMs = 960;

// Sample smoothstep once. Interpolating on the native animation graph lets
// all five layers follow one clock, including when returning mid-countdown.
function fade(start: number, end: number, out = false) {
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const value = t * t * (3 - 2 * t);
    inputRange.push(start + (end - start) * t);
    outputRange.push(out ? 1 - value : value);
  }
  return { inputRange, outputRange, extrapolate: "clamp" as const };
}
const appear = fade(50, 310);
const disappear = fade(400, openingMs, true);

export const fades = {
  ribbon: fade(0, 240, true),
  line: {
    inputRange: [...appear.inputRange, ...disappear.inputRange],
    outputRange: [...appear.outputRange, ...disappear.outputRange],
    extrapolate: "clamp" as const,
  },
  fill: fade(360, openingMs),
  word: fade(0, 170, true),
  count: fade(0, 220),
};

function createOpening(ms: number) {
  const clock = new Animated.Value(ms);
  return {
    clock,
    ribbon: clock.interpolate(fades.ribbon),
    line: clock.interpolate(fades.line),
    fill: clock.interpolate(fades.fill),
    word: clock.interpolate(fades.word),
    count: clock.interpolate(fades.count),
  };
}
export type Opening = ReturnType<typeof createOpening>;

export function useFineLine(ms: number, playing: boolean, enabled: boolean) {
  const [opening] = useState(() => createOpening(ms));
  // The session clock can start before the first frame is presented. Let a
  // running fade finish across the first digit change, even on a slow launch.
  const [inFlight, setInFlight] = useState<number | null>(null);
  const position = !enabled ? null : ms < openingMs ? ms : playing && ms < 2000 ? inFlight : null;
  useLayoutEffect(() => {
    if (position === null) {
      setInFlight(null);
      return;
    }
    opening.clock.setValue(position);
    if (!playing) return;
    const animation = Animated.timing(opening.clock, {
      toValue: openingMs,
      duration: openingMs - position,
      easing: Easing.linear,
      isInteraction: false,
      useNativeDriver: Platform.OS !== "web",
    });
    let active = true;
    setInFlight(position);
    const start = () => {
      if (active) {
        animation.start(() => {
          if (active) setInFlight(null);
        });
      }
    };
    // Let Android draw the new screen and cache the ribbon before starting
    // the native clock. Otherwise a costly first draw eats the short fade.
    // A resumed countdown already has an elapsed position. Seek immediately.
    let frame: number | undefined;
    if (Platform.OS === "android" && position < 50) {
      frame = requestAnimationFrame(() => {
        if (active) frame = requestAnimationFrame(start);
      });
    } else start();
    return () => {
      active = false;
      if (frame !== undefined) cancelAnimationFrame(frame);
      animation.stop();
    };
  }, [opening, playing, position]);
  return position === null ? null : opening;
}
