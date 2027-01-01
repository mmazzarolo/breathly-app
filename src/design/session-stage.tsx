import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import {
  Platform,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
  type TextStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pressable } from "@breathly/common/pressable";
import { sessionColors as colors } from "./session-colors";
import { useColorScheme } from "./theme";
import { fontFamilies } from "./typography";

export function useStage() {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const color = colors[useColorScheme()];
  const available = height - insets.top - insets.bottom;
  const landscape = Platform.OS === "web" && width >= 480 && available < 520;
  const artWidth = landscape ? Math.floor(width * 0.46) : width;
  const size = Math.round(
    landscape
      ? Math.min(artWidth * 0.9, available * 0.7, 324)
      : Math.max(
          124,
          Math.min(
            width * 0.745,
            available * 0.395,
            324,
            available - 365 * Math.min(1.45, fontScale),
          ),
        ),
  );
  const heading: TextStyle = {
    fontFamily: fontFamilies.serifSemibold,
    fontSize: landscape ? 30 : 38,
    letterSpacing: -1.6,
    textAlign: "center",
    color: color.ink,
  };
  const caption: TextStyle = { fontSize: 17, textAlign: "center", color: color.dim, marginTop: 8 };
  return { color, width: artWidth, size, heading, caption, insets, landscape };
}
type StageProps = {
  testID: string;
  top?: React.ReactNode;
  art: React.ReactNode;
  label: React.ReactNode;
  actions: React.ReactNode;
};
export function Stage({ testID, top, art, label, actions }: StageProps) {
  const { color, insets, landscape, width } = useStage();
  const { fontScale } = useWindowDimensions();

  // In a landscape browser the vertical stack puts Pause below the fold.
  // Keep the visual cue and its controls in view together at phone heights.
  if (landscape) {
    return (
      <ScrollView
        testID={testID}
        style={{ flex: 1, backgroundColor: color.bg }}
        contentContainerStyle={{
          flexGrow: 1,
          flexDirection: "row",
          alignItems: "center",
          paddingVertical: 8,
        }}
      >
        <View style={{ width, alignItems: "center" }}>
          {top}
          {art}
        </View>
        <View style={{ flex: 1, alignItems: "center", gap: 16, paddingHorizontal: 14 }}>
          <View style={{ alignItems: "center" }}>{label}</View>
          <View style={{ width: "100%", maxWidth: 360, alignItems: "center", gap: 8 }}>
            {actions}
          </View>
        </View>
      </ScrollView>
    );
  }
  // Fabric can retain the old text bounds when Dynamic Type changes. Rebuild
  // only the presentation. ExerciseScreen owns the uninterrupted clock.

  return (
    <ScrollView
      key={Platform.OS === "ios" ? fontScale : undefined}
      testID={testID}
      style={{ flex: 1, backgroundColor: color.bg }}
      contentContainerStyle={{
        flexGrow: 1,
        alignItems: "center",
        paddingTop: insets.top + 8,
        paddingBottom: Math.max(insets.bottom, 12) + 12,
      }}
      bounces={false}
      contentInsetAdjustmentBehavior="never"
    >
      <View style={{ flexGrow: 1, justifyContent: "center", alignItems: "center", width: "100%" }}>
        <View
          style={{
            minHeight: 96,
            width: "100%",
            paddingHorizontal: 22,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          {top}
        </View>
        {art}
        <View
          style={{
            minHeight: 116,
            paddingHorizontal: 20,
            alignItems: "center",
            justifyContent: "flex-start",
            paddingTop: 12,
          }}
        >
          {label}
        </View>
      </View>
      <View
        style={{
          width: "100%",
          maxWidth: 436,
          minHeight: 126,
          gap: 8,
          paddingHorizontal: 26,
          alignItems: "center",
          justifyContent: "flex-end",
        }}
      >
        {actions}
      </View>
    </ScrollView>
  );
}
type ActionProps = {
  testID: string;
  label: string;
  onPress: () => void;
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  variant?: "quiet" | "main" | "soft";
};
export function Action({ testID, label, onPress, icon, variant = "main" }: ActionProps) {
  const { color } = useStage();
  const ink = variant === "main" ? color.on : color.ink;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        backgroundColor:
          variant === "main" ? color.main : variant === "soft" ? color.wash : "transparent",
        minHeight: variant === "main" ? 58 : 54,
        borderRadius: 36,
        width: variant === "soft" ? undefined : "100%",
        minWidth: 144,
        paddingHorizontal: 20,
        paddingVertical: 12,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: 10,
      }}
    >
      {icon && <Ionicons name={icon} size={19} color={ink} accessible={false} />}
      <Text
        style={{
          fontWeight: variant === "quiet" ? "500" : "600",
          fontSize: 17,
          color: ink,
          flexShrink: 1,
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
