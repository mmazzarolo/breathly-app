import React, { memo, useMemo } from "react";
import { Animated, Platform, processColor, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Stop, Path } from "react-native-svg";
import type { PatternSteps } from "@breathly/types/pattern-preset";
import { NativeArt, nativeDrift, NativeRibbon, type Pose } from "./native-art";
import { frozenDrift, type Drift } from "./ribbon-drift";
import { ribbonPath } from "./ribbon-geometry";
import { useColorScheme } from "./theme";
import { contour, unfurlColors } from "./unfurl";
import type { Opening } from "./fine-line";

export { ribbonPath };

const palettes = {
  dark: ["#C2AEFF", "#E499AA", "#FFAE8D", "#FFDDA2", "#FFEBD2"],
  light: ["#685483", "#A64064", "#C64B40", "#D5733C", "#D19455"],
};
// Keep the 5/10-stop palette contract of existing native builds. The first
// five stops are the active gradient. Only previous builds read the edge.
const mapped = (colors: string[]) => colors.map((color) => Number(processColor(color)));
const paint = {
  light: mapped([...palettes.light, ...palettes.light]),
  dark: mapped(palettes.dark),
};
const bloom = {
  light: mapped([...unfurlColors.light, ...unfurlColors.light]),
  dark: mapped(unfurlColors.dark),
};
type Size = { width: number; size: number };
type RibbonProps = Size & { steps: PatternSteps };
const decoration = {
  pointerEvents: "none",
  accessible: false,
  importantForAccessibility: "no-hide-descendants",
  accessibilityElementsHidden: true,
} as const;

export const Ribbon = memo(function Ribbon({
  steps,
  width,
  size,
  drift,
}: RibbonProps & { drift: Drift }) {
  const scheme = useColorScheme();
  const sx = width / size,
    sy = (Math.min(0.93, sx * 0.67) * 400) / 278,
    cx = sx * 200;
  const path = useMemo(() => ribbonPath(steps, sx, sy), [steps, sx, sy]);
  if (NativeArt && Platform.OS === "android") {
    return (
      <NativeArt
        {...decoration}
        style={{ width, height: size }}
        palette={paint[scheme]}
        strandPath={path}
        factors={[sx, sy]}
        {...(nativeDrift ? { drift } : {})}
      />
    );
  }
  // Extend the strands on both sides before transforming them, keeping the
  // gradient in the original coordinates and the outer viewport stationary.
  const pad = NativeRibbon ? Math.ceil(width * 0.05) : 0;
  const margin = (pad * 400) / size;
  const strands = (
    <Svg width={width + 2 * pad} height={size} viewBox={`${-margin} 0 ${cx * 2 + margin * 2} 400`}>
      <Defs>
        <LinearGradient
          id="ribbon"
          gradientUnits="userSpaceOnUse"
          x1={cx - 210 * sx}
          x2={cx + 210 * sx}
          y1={200 - 67 * sy}
          y2={200 + 5 * sy}
        >
          {palettes[scheme].map((color, i) => (
            <Stop key={color} offset={i / 4} stopColor={color} />
          ))}
        </LinearGradient>
      </Defs>
      <Path
        d={path}
        fill="none"
        stroke="url(#ribbon)"
        strokeWidth={sx}
        strokeOpacity={scheme === "dark" ? 0.9 : 0.88}
      />
    </Svg>
  );
  return NativeRibbon ? (
    <NativeRibbon
      {...decoration}
      drift={drift}
      style={{ width, height: size, alignItems: "center", overflow: "hidden" }}
    >
      {strands}
    </NativeRibbon>
  ) : (
    <View {...decoration} style={{ width, height: size }}>
      {strands}
    </View>
  );
});

const restingOutline = contour(0, 0, 1);
const FineLine = memo(function FineLine({ size }: { size: number }) {
  const scheme = useColorScheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 512 512">
      <Defs>
        <LinearGradient id="line" gradientUnits="userSpaceOnUse" x1={85} y1={380} x2={426} y2={147}>
          {unfurlColors[scheme].map((color, i) => (
            <Stop key={color} offset={i / 4} stopColor={color} />
          ))}
        </LinearGradient>
      </Defs>
      <Path
        d={restingOutline}
        fill="url(#line)"
        fillOpacity={0.09}
        stroke="url(#line)"
        strokeWidth={(1.35 * 512) / size}
        strokeOpacity={0.72}
      />
    </Svg>
  );
});
const Flower = memo(function Flower({
  size,
  value,
  twist,
  motion,
}: {
  size: number;
  value: number;
  twist: number;
  motion?: Pose;
}) {
  const scheme = useColorScheme();
  if (NativeArt)
    return (
      <NativeArt
        style={{ width: size, height: size }}
        palette={bloom[scheme]}
        pose={motion ?? [value, twist]}
      />
    );
  const curves = Array.from({ length: 32 }, (_, i) => contour(value, twist, i / 31));
  const dark = scheme === "dark";
  return (
    <Svg width={size} height={size} viewBox="0 0 512 512">
      <Defs>
        <LinearGradient
          id="bloom"
          gradientUnits="userSpaceOnUse"
          x1={dark ? 86 : 85}
          y1={dark ? 366 : 380}
          x2={dark ? 439 : 426}
          y2={dark ? 157 : 147}
        >
          {unfurlColors[scheme].map((color, i) => (
            <Stop key={color} offset={i / 4} stopColor={color} />
          ))}
        </LinearGradient>
      </Defs>
      <Path
        d={curves[0]! + curves[31]!}
        fill="url(#bloom)"
        fillRule="evenodd"
        fillOpacity={dark ? 0.36 : 0.23}
      />
      {curves.map((d, i) => (
        <Path
          key={i}
          d={d}
          stroke="url(#bloom)"
          strokeOpacity={0.69}
          strokeWidth={3.15}
          fill="none"
        />
      ))}
    </Svg>
  );
});
export function SessionArt({
  steps,
  width,
  size,
  opening,
  ribbonMs,
  value,
  twist = 0,
  motion,
}: RibbonProps & {
  opening: Opening | null;
  ribbonMs?: number;
  value: number;
  twist?: number;
  motion?: Pose;
}) {
  return (
    <View {...decoration} style={{ width, height: size, alignItems: "center" }}>
      {opening && (
        <Animated.View
          style={[StyleSheet.absoluteFill, { opacity: opening.ribbon }]}
          renderToHardwareTextureAndroid
        >
          <Ribbon steps={steps} width={width} size={size} drift={frozenDrift(ribbonMs)} />
        </Animated.View>
      )}
      {opening && (
        <Animated.View
          style={{ position: "absolute", opacity: opening.line }}
          renderToHardwareTextureAndroid
        >
          <FineLine size={size} />
        </Animated.View>
      )}
      <Animated.View
        style={{ opacity: opening?.fill ?? 1 }}
        renderToHardwareTextureAndroid={opening !== null}
      >
        <Flower size={size} value={value} twist={twist} motion={motion} />
      </Animated.View>
    </View>
  );
}
