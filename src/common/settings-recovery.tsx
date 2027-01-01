import React from "react";
import { Pressable, Text, View } from "react-native";
import { useStage } from "@breathly/design/session-stage";
import { retrySettings, restoreSettings } from "@breathly/stores/settings";
import { useStorageStatus } from "@breathly/stores/settings-storage";

export function SettingsRecovery() {
  const { color } = useStage();
  const issue = useStorageStatus((state) => state.issue);
  if (!issue) return null;
  const damaged = issue === "damaged";
  const text = damaged
    ? "Your settings file is damaged. You can keep a backup and start with defaults."
    : issue === "unreadable"
      ? "Couldn’t load your settings. You can still breathe with the defaults."
      : "Couldn’t save your changes. Try again before closing Breathly.";
  return (
    <View style={{ paddingHorizontal: 16, alignItems: "center", marginTop: 12 }}>
      <Text
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{ fontSize: 16, color: color.ink, textAlign: "center" }}
      >
        {text}
      </Text>
      <Pressable
        testID="settings.retry-storage"
        accessibilityRole="button"
        onPress={() => void (damaged ? restoreSettings(true) : retrySettings())}
        style={{ minHeight: 48, justifyContent: "center" }}
      >
        <Text
          style={{
            fontSize: 16,
            color: color.ink,
            fontWeight: "600",
            textAlign: "center",
            textDecorationLine: "underline",
          }}
        >
          {damaged ? "Back up and use defaults" : "Try again"}
        </Text>
      </Pressable>
    </View>
  );
}
