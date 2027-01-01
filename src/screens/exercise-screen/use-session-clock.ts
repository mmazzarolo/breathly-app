import { requireOptionalNativeModule } from "expo";
import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { nativeArt, type Pose } from "@breathly/design/native-art";
import {
  playEndingBellSound,
  playGuidedBreathingSound,
  releaseGuidedBreathingAudio,
  setupGuidedBreathingAudio,
  stopGuidedBreathingAudio,
} from "@breathly/services/audio";
import { useSelectedPatternSteps, useSettingsStore } from "@breathly/stores/settings";
import { isVoice } from "@breathly/types/guided-breathing-mode";
import {
  announceForScreenReader,
  announceLiveRegionUpdate,
  getInterludeAccessibilityLabel,
  getStepAccessibilityLabel,
  sessionCompleteAnnouncement,
  sessionPausedAnnouncement,
} from "./accessibility-announcements";
import {
  canContinue,
  guidePlan,
  nextTick,
  phaseAt,
  preparation,
  score,
  shortCueIndex,
  voiceCueMs,
} from "./guide-plan";
import { useExerciseHaptics } from "./use-exercise-haptics";

type Status = "preparing" | "playing" | "paused" | "completed" | "failed" | "stopped";
type Sample = { state: Status; ms: number; motion?: Pose };
type Command = "play" | "pause" | "stop";
interface SessionModule {
  start: (id: string, voice: string, times: number[], indices: number[]) => Promise<void>;
  snapshot: (id: string) => Promise<Sample>;
  control: (id: string, action: Command) => Promise<void>;
}
const native = requireOptionalNativeModule<SessionModule>("BreathlySession");
const sounds = ["breatheIn", "hold", "breatheOut", "hold"] as const;
export const labels = ["Inhale", "Hold", "Exhale", "Hold"] as const;

export function useSessionClock(silent = false) {
  const steps = useSelectedPatternSteps();
  const { timeLimit, screenOff, guidedBreathingVoice, vibrationEnabled } = useSettingsStore();
  // Freeze the plan across re-renders, appearance changes and interruptions.
  const [config] = useState(() => ({
    plan: guidePlan(steps, timeLimit),
    voice: silent ? ("disabled" as const) : guidedBreathingVoice,
    vibration: vibrationEnabled,
    guided:
      !silent &&
      Platform.OS !== "web" &&
      screenOff &&
      canContinue(guidedBreathingVoice, timeLimit, steps),
  }));
  const haptic = useExerciseHaptics(config.vibration);
  const [sample, setSample] = useState<Sample>({ state: "preparing", ms: 0 });
  const command = useRef<(action: Command) => void>(() => {});
  useEffect(() => {
    const { plan, voice, guided } = config;
    const player = guided ? native : null;
    const id = Date.now().toString() + "-" + Math.random().toString(36).slice(2);
    let live = true,
      visible = AppState.currentState !== "background";
    // Browser cues arrive over the network. Start the countdown only when
    // they are decoded so even the first inhale gets its cue.
    const waitForCues = Platform.OS === "web" && voice !== "disabled";
    let state: Status = guided || waitForCues ? "preparing" : "playing";
    let base = 0,
      stamp = performance.now(),
      frame = 0,
      lastPaint = -Infinity;
    let revision = 0,
      seen = -10,
      skipCue = false,
      ready = false;
    let poll: ReturnType<typeof setTimeout> | undefined;
    let audioSetup: ReturnType<typeof setTimeout> | undefined;
    let audioTimeout: ReturnType<typeof setTimeout> | undefined;
    let tick: ReturnType<typeof setTimeout> | undefined;
    let motion: Pose | undefined;
    let publishedAt = 0;
    const now = () => base + (state === "playing" ? Math.max(0, performance.now() - stamp) : 0);
    const publish = (force = false) => {
      if (!live || !visible) return;
      const ms = now();
      publishedAt = ms;
      // Keep Android's deferred player setup off the opening frame, but
      // never consume Inhale or shorten it while we're waiting for sound.
      if (state === "playing" && !guided && voice !== "disabled" && !ready && ms >= preparation) {
        state = "preparing";
        base = preparation;
        setSample({ state, ms: base });
        return;
      }
      const done = ms >= preparation + plan.end;
      if (done && state === "playing" && !guided) {
        state = "completed";
        if (ready) void playEndingBellSound();
      }
      if (state === "completed" || (done && state === "playing")) {
        if (seen !== Infinity) announceForScreenReader(sessionCompleteAnnouncement);
        seen = Infinity;
        setSample({ state: "completed", ms: plan.end + preparation });
        return;
      }
      if (state === "playing") {
        const phase = phaseAt(plan, ms);
        const token = phase?.token ?? -Math.ceil((preparation - ms) / 1000);
        // The native fades run independently. Publish countdown digits once,
        // but always publish an explicit seek, pause or return from background.
        if (!force && ms < preparation && token === seen) return;
        if (nativeArt && (force || token !== seen)) {
          motion =
            phase && (phase.index === 0 || phase.index === 2)
              ? [phase.index === 0 ? 0 : 1, phase.duration, Date.now() - phase.elapsed]
              : undefined;
        }
        if (token !== seen) {
          seen = token;
          if (phase) {
            const { index, duration } = phase;
            const brief = isVoice(voice) && duration < voiceCueMs;
            if (!skipCue) {
              if (ready) void playGuidedBreathingSound(brief ? "shortBell" : sounds[index]!);
              haptic();
            }
            if (!isVoice(voice) || brief)
              announceLiveRegionUpdate(getStepAccessibilityLabel(labels[index]!, duration));
          } else announceLiveRegionUpdate(getInterludeAccessibilityLabel(-token));
        }
        skipCue = false;
      }
      setSample({ state, ms, motion: state === "playing" ? motion : undefined });
    };
    const draw = () => {
      if (!live || !visible || state !== "playing" || seen === Infinity) return;
      const t = performance.now();
      if (t - lastPaint >= 15) {
        lastPaint = t;
        publish();
      }
      frame = requestAnimationFrame(draw);
    };
    const redraw = () => {
      cancelAnimationFrame(frame);
      clearTimeout(tick);
      tick = undefined;
      publish(true);
      if (visible && state === "playing" && seen !== Infinity) {
        if (nativeArt) scheduleTick();
        else frame = requestAnimationFrame(draw);
      }
    };
    const scheduleTick = () => {
      tick = setTimeout(
        () => {
          if (!live || !visible || state !== "playing") return;
          publish();
          if (state === "playing" && seen !== Infinity) scheduleTick();
        },
        // A React commit can straddle the next deadline. Calculate it from
        // the sample just published so a short phase isn't skipped.
        Math.max(1, nextTick(plan, publishedAt) - (now() - publishedAt)),
      );
    };
    const fail = () => {
      if (!live) return;
      revision++;
      state = "failed";
      clearTimeout(poll);
      if (player) void player.control(id, "stop").catch(() => {});
      redraw();
    };
    // While hidden the native player owns the complete session. On return
    // discard any snapshot taken before the interruption or a remote command.
    const sync = async () => {
      if (!player || !live || !visible) return;
      if (state === "completed" || state === "failed" || state === "stopped") {
        redraw();
        return;
      }
      const request = ++revision;
      clearTimeout(poll);
      try {
        const next = await player.snapshot(id);
        if (!live || !visible || request !== revision) return;
        const was = state;
        const drift = next.ms - now();
        base = next.ms;
        stamp = performance.now();
        state = next.state;
        // A queued pause can land just after the final breath. The bell
        // needs no Resume screen. Release it and ignore the resulting stop.
        if (state === "paused" && base >= plan.end + preparation) {
          state = "completed";
          void player.control(id, "stop").catch(() => {});
        }
        if (state === "paused" && was !== "paused")
          announceForScreenReader(
            base < preparation ? "Countdown paused" : sessionPausedAnnouncement,
          );
        if (
          was !== state ||
          state !== "playing" ||
          (!frame && tick === undefined) ||
          base >= plan.end + preparation ||
          (nativeArt && Math.abs(drift) > 80)
        )
          redraw();
        if (state === "playing" || state === "preparing" || state === "paused") {
          poll = setTimeout(
            () => void sync(),
            state === "paused" ? 350 : state === "preparing" ? 60 : 180,
          );
        }
      } catch {
        if (request === revision) fail();
      }
    };
    const control = (action: Command) => {
      if (!live) return;
      if (player) {
        revision++;
        clearTimeout(poll);
        void player.control(id, action).then(sync).catch(fail);
      } else if (!guided) {
        if (action === "pause" && state === "playing") {
          base = now();
          state = "paused";
          if (ready) stopGuidedBreathingAudio();
          if (visible)
            announceForScreenReader(
              base < preparation ? "Countdown paused" : sessionPausedAnnouncement,
            );
        } else if (action === "play" && state === "paused") {
          stamp = performance.now();
          state = "playing";
        } else if (action === "stop") {
          state = "stopped";
          if (ready) stopGuidedBreathingAudio();
        }
        redraw();
      }
    };
    command.current = control;
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "background") {
        visible = false;
        cancelAnimationFrame(frame);
        frame = 0;
        clearTimeout(tick);
        tick = undefined;
        clearTimeout(poll);
        revision++;
        if (!guided) {
          control("pause");
          if (ready) stopGuidedBreathingAudio();
        }
      } else if (next === "active" && !visible) {
        visible = true;
        if (player) {
          skipCue = true;
          void sync();
        } else {
          if (ready) stopGuidedBreathingAudio();
          if (state === "paused")
            announceForScreenReader(
              base < preparation ? "Countdown paused" : sessionPausedAnnouncement,
            );
          redraw();
        }
      }
    });
    if (guided) {
      if (player) {
        const { times, indices } = score(plan);
        void player.start(id, voice, times, indices).then(sync).catch(fail);
      } else fail();
    } else {
      if (voice !== "disabled") {
        const needsBell = isVoice(voice) && shortCueIndex(voice, plan.steps) >= 0;
        const setup = () => {
          audioTimeout = setTimeout(fail, 15000);
          void (
            needsBell ? setupGuidedBreathingAudio(voice, true) : setupGuidedBreathingAudio(voice)
          )
            .then(() => {
              clearTimeout(audioTimeout);
              if (!live || state === "failed" || state === "stopped") return;
              ready = true;
              if (state === "preparing") {
                stamp = performance.now();
                state = visible ? "playing" : "paused";
                redraw();
              }
            })
            .catch(() => {
              clearTimeout(audioTimeout);
              fail();
            });
        };
        // On Android, creating four media players competes with the first
        // screen draw. Use the still part of the countdown before Inhale.
        if (Platform.OS === "android") audioSetup = setTimeout(setup, 1100);
        else setup();
      }
      redraw();
    }
    return () => {
      live = false;
      clearTimeout(audioSetup);
      clearTimeout(audioTimeout);
      clearTimeout(tick);
      subscription.remove();
      clearTimeout(poll);
      cancelAnimationFrame(frame);
      if (player) void player.control(id, "stop").catch(() => {});
      if (!guided && voice !== "disabled") void releaseGuidedBreathingAudio();
    };
  }, [config, haptic]);
  return { ...config, ...sample, control: (a: Command) => command.current(a) };
}
