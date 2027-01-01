import React, { useLayoutEffect, useRef, useEffect, useState, type PropsWithChildren } from "react";
import {
  Alert,
  Clipboard,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SettingsRecovery } from "@breathly/common/settings-recovery";
import type { SettingsStackParamList } from "@breathly/core/navigator";
import { useSettingsStore } from "@breathly/stores/settings";
import { maximumTimeLimitMs, selectedPattern, type Theme } from "@breathly/stores/settings-state";
import {
  guidedBreathingModes,
  guideLabels,
  isVoice,
  type GuidedBreathingMode,
} from "@breathly/types/guided-breathing-mode";
import { guidePlan } from "../exercise-screen/guide-plan";
import { formatDuration, plannedDuration } from "../exercise-screen/session-time";
import { screenOffGuidance } from "./screen-off-guidance";
import { HeaderAction, feedback, touchSize, Row, gutter } from "./settings-controls";
import { useSettingsScroll } from "./settings-scroll";
import { useSettingsColors } from "./settings-theme";
import { SettingsUI } from "./settings-ui";
import { describePattern, describeTimings } from "./timing";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

const privacyPolicyURL =
  Platform.OS === "web" ? "/privacy/" : "https://breathly.app/android-privacy-policy.html";

const openPrivacyPolicy = () => {
  void Linking.openURL(privacyPolicyURL).catch(() => {
    Alert.alert("Couldn't open the privacy policy", "Copy the link and open it in your browser.", [
      { text: "Cancel", style: "cancel" },
      { text: "Copy link", onPress: () => Clipboard.setString(privacyPolicyURL) },
    ]);
  });
};

export function SettingsPage({
  children,
  title,
  onBack,
  testID,
  action,
  position,
}: PropsWithChildren<{
  title: string;
  onBack: () => void;
  testID: string;
  action?: React.ReactNode;
  position?: ReturnType<typeof useSettingsScroll>;
}>) {
  const { bottom } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  return (
    <View ref={position?.container} collapsable={false} style={{ flex: 1 }}>
      <SettingsUI.Header title={title} onBack={onBack} action={action} />
      <ScrollView
        ref={position?.scroll}
        testID={testID}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 32 }}
      >
        <View
          ref={position?.content}
          collapsable={false}
          style={{ width: "100%", maxWidth: 620, alignSelf: "center" }}
          key={Platform.OS === "ios" ? fontScale : undefined}
        >
          {children}
        </View>
      </ScrollView>
    </View>
  );
}

const sounds = guidedBreathingModes.map((value) => ({
  value,
  label: isVoice(value) ? guideLabels[value] + " (voice)" : guideLabels[value],
}));

function Fix({
  label,
  onPress,
  testID = "settings.fix",
}: {
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  const c = useSettingsColors();
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      style={(pressed) => [
        feedback(pressed),
        { minHeight: touchSize, justifyContent: "center", alignSelf: "flex-start" },
      ]}
    >
      <Text style={{ color: c.accent, fontSize: 16, fontWeight: "500" }}>{label}</Text>
    </Pressable>
  );
}
const playbackLabel = "Play audio with the screen off";

export function SettingsRootScreen({
  navigation,
  route,
}: NativeStackScreenProps<SettingsStackParamList, "SettingsRoot">) {
  const state = useSettingsStore();
  const pattern = selectedPattern(state);
  const c = useSettingsColors();
  const { guidedBreathingVoice, timeLimit } = state;
  const position = useSettingsScroll();
  const { reveal } = position;
  const timer = useRef<View>(null);
  const audio = useRef<View>(null);
  const [expanded, setExpanded] = useState(false);
  const explanation = plannedDuration(guidePlan(pattern.steps, timeLimit));
  const { available, reason, needTime, needPattern, useBell, chooseSound } = screenOffGuidance(
    pattern.steps,
    guidedBreathingVoice,
    timeLimit,
  );
  const brief = useBell && isVoice(guidedBreathingVoice);
  const showFix = !available && (state.screenOff || expanded || brief);
  const focusAudio = route.params?.focusAudio;
  const repaired = useRef(false);
  useEffect(() => {
    if (available) setExpanded(false);
    if (repaired.current) {
      repaired.current = false;
      reveal(audio.current);
    }
  }, [available, reveal, guidedBreathingVoice, state.screenOff]);
  useEffect(() => {
    if (!focusAudio) return;
    const timeout = setTimeout(() => reveal(audio.current), 400);
    return () => clearTimeout(timeout);
  }, [focusAudio, reveal]);
  const changeSound = (value: string) => {
    repaired.current = true;
    state.setGuidedBreathingVoice(value as GuidedBreathingMode);
  };
  const hint = available
    ? state.screenOff
      ? "Other audio may pause." +
        (state.vibrationEnabled ? " Vibration stops when you lock your phone or switch apps." : "")
      : "Turn this on to keep listening when you lock your phone or switch apps. Other audio may pause."
    : showFix
      ? reason + (brief ? " A short bell marks it while Breathly is open." : "")
      : "";
  const openPatterns = () => navigation.navigate("SettingsPatternPicker");
  useLayoutEffect(() => {
    if (Platform.OS === "ios")
      navigation.setOptions({
        headerRight: () => (
          <HeaderAction onPress={navigation.goBack} title="Done" testID="settings.done" />
        ),
      });
  }, [navigation]);

  return (
    <SettingsPage
      title="Settings"
      position={position}
      onBack={navigation.goBack}
      testID="settings.screen"
    >
      <SettingsRecovery />
      <SettingsUI.Section label="Session">
        <SettingsUI.LinkItem
          label="Pattern"
          value={pattern.name}
          onPress={openPatterns}
          accessibilityLabel={"Pattern, " + describePattern(pattern)}
          secondaryLabel={Platform.OS === "web" ? describeTimings(pattern) : undefined}
          testID="settings.pattern"
        />
        <SettingsUI.StepperItem
          label="Target time"
          focusRef={timer}
          value={timeLimit ? timeLimit / 60_000 + " min" : "No limit"}
          spokenValue={timeLimit ? formatDuration(timeLimit / 1000).spoken : "No limit"}
          onIncrease={state.increaseTimeLimit}
          onDecrease={state.decreaseTimeLimit}
          decreaseDisabled={!timeLimit}
          increaseDisabled={timeLimit >= maximumTimeLimitMs}
          testID="settings.timer"
        />
      </SettingsUI.Section>
      {explanation && (
        <Text
          testID="settings.planned"
          accessibilityLabel={explanation.spoken}
          style={{ marginHorizontal: gutter, marginTop: 8, color: c.muted, fontSize: 14 }}
        >
          {explanation.text}
        </Text>
      )}
      <SettingsUI.Section label="Guidance">
        <SettingsUI.PickerItem
          label="Sound"
          value={guidedBreathingVoice}
          options={sounds}
          onValueChange={(value) => state.setGuidedBreathingVoice(value as GuidedBreathingMode)}
          testID="settings.voice"
        />
        {Platform.OS !== "web" && (
          <SettingsUI.SwitchItem
            label="Vibrate at each step"
            value={state.vibrationEnabled}
            onValueChange={state.setVibrationEnabled}
            testID="settings.vibration"
          />
        )}
        {Platform.OS !== "web" &&
          (available ? (
            <SettingsUI.SwitchItem
              label={playbackLabel}
              focusRef={audio}
              value={state.screenOff}
              onValueChange={state.setScreenOff}
              testID="settings.screen-off"
            />
          ) : (
            <Pressable
              ref={audio}
              testID="settings.screen-off.unavailable"
              accessibilityRole="button"
              accessibilityLabel={playbackLabel + ", " + reason}
              accessibilityState={{ expanded: showFix }}
              style={feedback}
              onPress={() => {
                if (state.screenOff) reveal(audio.current);
                else setExpanded(!expanded);
              }}
            >
              <Row label={playbackLabel}>
                <Text style={{ color: c.muted, fontSize: 16 }}>
                  {showFix ? "Unavailable" : "See why"}
                </Text>
              </Row>
            </Pressable>
          ))}
      </SettingsUI.Section>
      {Platform.OS !== "web" && !!hint && (
        <View style={{ marginHorizontal: gutter, marginTop: 9 }}>
          <Text accessibilityLiveRegion="polite" style={{ fontSize: 14, color: c.muted }}>
            {hint}
          </Text>
          {showFix && (
            <>
              {needTime && (
                <Fix
                  testID="settings.choose-duration"
                  label="Choose duration"
                  onPress={() => reveal(timer.current)}
                />
              )}
              {needPattern && <Fix label="Choose pattern" onPress={openPatterns} />}
              {chooseSound && (
                <SettingsUI.PickerItem
                  actionOnly
                  label="Choose sound"
                  testID="settings.fix"
                  value={guidedBreathingVoice}
                  options={sounds.filter((o) => o.value !== "disabled")}
                  onValueChange={changeSound}
                />
              )}
              {useBell && <Fix label="Use bell" onPress={() => changeSound("bell")} />}
              {(!brief || state.screenOff) && (
                <Fix
                  label={state.screenOff ? "Keep off" : "Cancel"}
                  testID="settings.keep-off"
                  onPress={() => {
                    setExpanded(false);
                    if (state.screenOff) {
                      repaired.current = true;
                      state.setScreenOff(false);
                    } else reveal(audio.current);
                  }}
                />
              )}
            </>
          )}
        </View>
      )}
      <SettingsUI.Section label="Appearance" hideBottomBorderWeb>
        <SettingsUI.PickerItem
          label="Theme"
          value={state.shouldFollowSystemDarkMode ? "system" : state.theme}
          options={[
            { value: "system", label: "System" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
          onValueChange={(choice) =>
            choice === "system"
              ? state.setShouldFollowSystemDarkMode(true)
              : state.setTheme(choice as Theme)
          }
          testID="settings.theme"
        />
      </SettingsUI.Section>
      <Pressable
        onPress={openPrivacyPolicy}
        testID="settings.privacy"
        accessibilityRole="link"
        accessibilityLabel="Privacy policy"
        style={(pressed) => [
          feedback(pressed),
          {
            marginHorizontal: 16,
            marginTop: 14,
            minHeight: touchSize,
            justifyContent: "center",
            flexDirection: "row",
            alignItems: "center",
            alignSelf: "flex-start",
          },
        ]}
      >
        <Text style={{ fontSize: 16, color: c.accent }}>Privacy policy</Text>
        <Text accessible={false} style={{ fontSize: 16, color: c.accent }}>
          {" "}
          ↗
        </Text>
      </Pressable>
    </SettingsPage>
  );
}
