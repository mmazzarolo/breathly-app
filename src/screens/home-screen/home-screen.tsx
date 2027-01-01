import Ionicons from "@expo/vector-icons/Ionicons";
import { useIsFocused } from "@react-navigation/native";
import React, { useEffect } from "react";
import { Platform, Text, View } from "react-native";
import { create } from "zustand";
import { Pressable } from "@breathly/common/pressable";
import { SettingsRecovery } from "@breathly/common/settings-recovery";
import type { RootStackParamList } from "@breathly/core/navigator";
import { Ribbon } from "@breathly/design/ribbon";
import { useRibbonDrift } from "@breathly/design/ribbon-drift";
import { Action, Stage, useStage } from "@breathly/design/session-stage";
import {
  useSelectedPatternName,
  useSelectedPatternSteps,
  useSettingsStore,
} from "@breathly/stores/settings";
import { useStorageStatus } from "@breathly/stores/settings-storage";
import { guideLabels } from "@breathly/types/guided-breathing-mode";
import { canContinue, guidePlan } from "../exercise-screen/guide-plan";
import { sessionTime } from "../exercise-screen/session-time";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

export const useHomeScreenStatusStore = create<{
  isHomeScreenReady: boolean;
  markHomeScreenAsReady: () => unknown;
}>((set) => ({
  isHomeScreenReady: false,
  markHomeScreenAsReady: () => set({ isHomeScreenReady: true }),
}));

export function HomeScreen({ navigation }: NativeStackScreenProps<RootStackParamList, "Home">) {
  const ready = useHomeScreenStatusStore((s) => s.markHomeScreenAsReady);
  useEffect(() => {
    ready();
  }, [ready]);
  const steps = useSelectedPatternSteps();
  const { drift, snapshot } = useRibbonDrift(useIsFocused());
  const name = useSelectedPatternName();
  const issue = useStorageStatus((state) => state.issue);
  const blocked = issue === "unreadable" || issue === "damaged";
  const {
    guidedBreathingVoice: voice,
    timeLimit: limit,
    screenOff,
    vibrationEnabled,
  } = useSettingsStore();
  const enabled = screenOff && canContinue(voice, limit, steps);
  const { width, size, color, heading, caption } = useStage();
  const time = sessionTime(guidePlan(steps, limit));
  const duration = limit ? time.clock : "No limit";
  const cue = voice === "disabled" ? "Sound off" : guideLabels[voice];
  const text = { ...caption, marginTop: 0 };
  return (
    <Stage
      testID="home.screen"
      top={
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.4}
          style={{ ...heading, fontSize: Math.min(58, width * 0.135), letterSpacing: -2.3 }}
        >
          Breathly
        </Text>
      }
      art={<Ribbon steps={steps} width={width} size={size} drift={drift} />}
      label={
        <>
          <Pressable
            testID="home.pattern"
            disabled={blocked}
            accessibilityRole="button"
            accessibilityLabel={name + ", choose pattern"}
            onPress={() =>
              navigation.navigate("Settings", {
                screen: "SettingsPatternPicker",
                params: { fromHome: true },
              })
            }
            style={{
              minHeight: 44,
              maxWidth: "100%",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              paddingHorizontal: 8,
            }}
          >
            <Text
              style={{
                flexShrink: 1,
                fontSize: 20,
                fontWeight: "600",
                color: color.ink,
                textAlign: "center",
                letterSpacing: -0.45,
              }}
            >
              {name}
            </Text>
            {!blocked && (
              <Ionicons
                accessible={false}
                importantForAccessibility="no"
                name="chevron-forward"
                size={17}
                color={color.dim}
              />
            )}
          </Pressable>
          <View
            accessible
            accessibilityLabel={`${limit ? time.spoken : duration}, ${cue}, vibration ${vibrationEnabled ? "on" : "off"}`}
            style={{
              flexDirection: "row",
              gap: 9,
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={text}>{duration}</Text>
            <Text style={text}>·</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              {voice !== "disabled" && (
                <Ionicons name="volume-medium-outline" color={color.dim} size={19} />
              )}
              <Text style={text}>{cue}</Text>
            </View>
          </View>
          {Platform.OS !== "web" &&
            screenOff &&
            (enabled ? (
              <Text style={{ ...caption, fontSize: 15 }}>
                Audio continues when you lock your phone
              </Text>
            ) : (
              <Pressable
                testID="home.review-audio"
                accessibilityRole="button"
                accessibilityHint="Review audio settings"
                onPress={() =>
                  navigation.navigate("Settings", {
                    screen: "SettingsRoot",
                    params: { focusAudio: true },
                  })
                }
                style={{ minHeight: 44, justifyContent: "center" }}
              >
                <Text
                  style={{
                    ...text,
                    fontSize: 15,
                    color: color.ink,
                    textDecorationLine: "underline",
                  }}
                >
                  Keep Breathly open
                </Text>
              </Pressable>
            ))}
        </>
      }
      actions={
        <>
          <Action
            testID="home.start-session"
            label="Start session"
            icon="play"
            onPress={() => navigation.navigate("Exercise", { ribbonMs: snapshot() })}
          />
          <SettingsRecovery />
          {!blocked && (
            <Action
              testID="home.customize"
              label="Settings"
              icon="options-outline"
              variant="quiet"
              onPress={() => navigation.navigate("Settings")}
            />
          )}
        </>
      }
    />
  );
}
