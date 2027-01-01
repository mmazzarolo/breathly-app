import Ionicons from "@expo/vector-icons/Ionicons";
import { usePreventRemove } from "@react-navigation/native";
import { useKeepAwake } from "expo-keep-awake";
import React, { useEffect, useState } from "react";
import { Animated, Platform, Text, View } from "react-native";
import type { RootStackParamList } from "@breathly/core/navigator";
import { useFineLine } from "@breathly/design/fine-line";
import { SessionArt } from "@breathly/design/ribbon";
import { Action, Stage, useStage } from "@breathly/design/session-stage";
import { isVoice } from "@breathly/types/guided-breathing-mode";
import { useReduceMotion } from "@breathly/utils/use-accessibility-preferences";
import { phaseNames, seconds } from "../settings-screen/timing";
import {
  announceLiveRegionUpdate,
  getInterludeAccessibilityLabel,
  getStepAccessibilityLabel,
} from "./accessibility-announcements";
import { phaseAt, preparation, voiceCueMs } from "./guide-plan";
import { sessionTime } from "./session-time";
import { labels, useSessionClock } from "./use-session-clock";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

function Awake() {
  // Browsers can deny the optional screen lock. Expo still releases its tag on pause.
  useKeepAwake(undefined, { suppressDeactivateWarnings: Platform.OS === "web" });
  return null;
}

export function ExerciseScreen({
  navigation,
  route,
}: NativeStackScreenProps<RootStackParamList, "Exercise">) {
  const { width, size, color, heading, caption } = useStage();
  const { state, ms, plan, guided, control, motion, voice } = useSessionClock(route.params?.silent);
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    if (state !== "preparing") return;
    const timeout = setTimeout(() => {
      setDelayed(true);
      announceLiveRegionUpdate("Preparing audio");
    }, 400);
    return () => clearTimeout(timeout);
  }, [state]);
  const preparing = state === "preparing";
  const waiting = ms < preparation;
  usePreventRemove(state === "playing" && !waiting, () => control("pause"));
  const reduce = useReduceMotion();
  const opening = useFineLine(
    ms,
    state === "playing",
    !reduce && (state === "playing" || state === "preparing"),
  );
  const time = sessionTime(plan, ms);
  const close = () => {
    navigation.goBack();
  };
  const again = () =>
    navigation.replace("Exercise", route.params?.silent ? { silent: true } : undefined);
  const steps = plan.steps;
  const paused = state === "paused";
  const done = state === "completed";
  const phase = phaseAt(plan, ms);
  const suffix = plan.limit ? " left" : " elapsed";
  // Keep the entire cue and Pause visible together on narrow screens. Leave
  // room for the longest word at each heading size, including “unavailable”.
  const labelWidth = Math.max(1, width - 48);
  const cueScale = Math.max(1, labelWidth / 144);
  if (paused || done || state === "failed" || state === "stopped") {
    const title = paused
      ? waiting
        ? "Countdown paused"
        : "Paused"
      : done
        ? "Session complete"
        : state === "failed"
          ? "Audio unavailable"
          : "Session ended";
    return (
      <Stage
        testID={paused ? "exercise.paused" : done ? "exercise.complete" : "exercise.ended"}
        art={
          <SessionArt
            steps={steps}
            width={width}
            size={size * 0.55}
            opening={null}
            twist={reduce ? 0 : phase?.twist}
            value={reduce ? 0.86 : (phase?.value ?? 0.72)}
          />
        }
        label={
          <>
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={Math.max(1, labelWidth / 218)}
              style={heading}
            >
              {title}
            </Text>
            {paused && phase && (
              <Text
                style={caption}
                accessibilityLabel={phaseNames[phase.index] + ", " + time.spoken + suffix}
              >
                {phaseNames[phase.index] + " · " + time.clock + suffix}
              </Text>
            )}
            {state === "failed" && <Text style={caption}>You can still follow the circle.</Text>}
          </>
        }
        actions={
          paused ? (
            <>
              <Action
                testID="exercise.close"
                label={waiting ? "Cancel" : "End session"}
                variant="quiet"
                onPress={close}
              />
              <Action
                variant="soft"
                testID="exercise.resume"
                label="Resume"
                icon="play"
                onPress={() => control("play")}
              />
            </>
          ) : state === "failed" ? (
            <>
              <Action
                testID="exercise.retry"
                label="Try again"
                icon="refresh"
                onPress={() => navigation.replace("Exercise")}
              />
              <Action
                testID="exercise.silent"
                label="Start without sound"
                variant="quiet"
                onPress={() => navigation.replace("Exercise", { silent: true })}
              />
              <Action testID="exercise.close" label="Done" variant="quiet" onPress={close} />
            </>
          ) : (
            <>
              <Action testID="exercise.close" label="Done" onPress={close} />
              <Action
                testID="exercise.repeat"
                label={done ? "Repeat session" : "Start again"}
                variant="quiet"
                icon="refresh"
                onPress={again}
              />
            </>
          )
        }
      />
    );
  }
  const count = Math.max(1, Math.ceil((preparation - ms) / 1000));
  const title = phase ? labels[phase.index]! : String(count);
  const spoken = phase
    ? getStepAccessibilityLabel(title, phase.duration)
    : getInterludeAccessibilityLabel(count);
  return (
    <Stage
      testID="exercise.screen"
      top={
        <View
          style={{
            width: "100%",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            minHeight: 54,
          }}
        >
          {!guided && <Awake />}
          {opening && (
            <Animated.Text
              accessible={false}
              importantForAccessibility="no"
              maxFontSizeMultiplier={1.4}
              style={{
                ...heading,
                fontSize: Math.min(58, width * 0.135),
                letterSpacing: -2.3,
                opacity: opening.word,
              }}
            >
              Breathly
            </Animated.Text>
          )}
          {phase && (
            <>
              <Ionicons name="timer-outline" size={21} color={color.ink} accessible={false} />
              <Text
                testID="exercise.timer"
                accessibilityLabel={time.spoken + suffix}
                style={{
                  color: color.ink,
                  fontSize: 20,
                  fontVariant: ["tabular-nums"],
                  fontWeight: "500",
                  marginLeft: 6,
                }}
              >
                {time.clock}
              </Text>
            </>
          )}
        </View>
      }
      art={
        <SessionArt
          steps={steps}
          width={width}
          size={size}
          opening={opening}
          ribbonMs={route.params?.ribbonMs}
          motion={reduce ? undefined : motion}
          twist={reduce ? 0 : phase?.twist}
          value={reduce ? 0.86 : (phase?.value ?? 0)}
        />
      }
      label={
        preparing ? (
          delayed ? (
            <Text accessibilityLiveRegion="polite" style={caption} testID="exercise.preparing">
              Preparing audio
            </Text>
          ) : null
        ) : (
          <Animated.View
            testID={waiting ? "exercise.interlude" : "exercise.running"}
            collapsable={false}
            style={{ alignItems: "center", opacity: opening?.count ?? 1 }}
          >
            <Text
              testID={waiting ? "exercise.countdown" : "exercise.step"}
              maxFontSizeMultiplier={cueScale}
              numberOfLines={1}
              adjustsFontSizeToFit
              accessibilityRole="header"
              accessibilityLiveRegion={
                phase && isVoice(voice) && phase.duration >= voiceCueMs ? "none" : "polite"
              }
              accessibilityLabel={spoken}
              style={{
                ...heading,
                ...(waiting ? { fontSize: 54, lineHeight: 72 } : { fontSize: 39 }),
              }}
            >
              {title}
            </Text>
            <Text
              accessible={false}
              importantForAccessibility="no"
              maxFontSizeMultiplier={cueScale}
              style={caption}
            >
              {phase ? "for " + seconds(phase.duration) : "Get ready"}
            </Text>
          </Animated.View>
        )
      }
      actions={
        waiting ? (
          <Action testID="exercise.close" label="Cancel" variant="soft" onPress={close} />
        ) : (
          <Action
            testID="exercise.pause"
            label="Pause"
            icon="pause"
            variant="soft"
            onPress={() => control("pause")}
          />
        )
      }
    />
  );
}
