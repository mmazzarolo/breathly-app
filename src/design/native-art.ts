import { requireNativeView, requireOptionalNativeModule } from "expo";
import { Platform, type ViewProps } from "react-native";
import type { Drift } from "./ribbon-drift";

// Web and development builds predating this renderer keep the original SVG.
const renderer =
  Platform.OS === "web"
    ? null
    : requireOptionalNativeModule<{ flowerView?: boolean; ribbonDrift?: boolean }>(
        "BreathlySession",
      );
export const nativeArt = renderer?.flowerView === true;
export const nativeDrift = renderer?.ribbonDrift === true;
export const NativeRibbon =
  nativeDrift && Platform.OS === "ios"
    ? requireNativeView<ViewProps & { drift: Drift }>("BreathlySession", "RibbonView")
    : null;
export type Pose =
  | [value: number]
  | [value: number, drift: number]
  | [from: 0 | 1, durationMs: number, startEpochMs: number];
export const NativeArt = nativeArt
  ? requireNativeView<
      ViewProps & {
        palette: number[];
        pose?: Pose;
        // Android can reuse the home bitmap.
        strandPath?: string;
        factors?: number[];
        drift?: Drift;
      }
    >("BreathlySession")
  : null;
