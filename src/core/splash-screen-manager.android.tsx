import * as SplashScreen from "expo-splash-screen";
import React, { PropsWithChildren, useEffect, useRef } from "react";
import { maximumSplashWaitMs } from "@breathly/core/splash-screen-timing";
import { useHomeScreenStatusStore } from "@breathly/screens/home-screen/home-screen";

// Android draws the lettering in the launch window. Keep that one surface until
// Home mounts, then let the system fade it out. A React image would arrive late.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export function SplashScreenManager({ children }: PropsWithChildren) {
  const ready = useHomeScreenStatusStore((state) => state.isHomeScreenReady);
  const hidden = useRef(false);

  useEffect(() => {
    function reveal() {
      if (hidden.current) return;
      hidden.current = true;
      void SplashScreen.hideAsync().catch(() => undefined);
    }

    if (ready) return reveal();
    const watchdog = setTimeout(reveal, maximumSplashWaitMs);
    return () => clearTimeout(watchdog);
  }, [ready]);

  return <>{children}</>;
}
