import type { GuidedBreathingMode } from "@breathly/types/guided-breathing-mode";
import type { PatternSteps } from "@breathly/types/pattern-preset";
import { canContinue, shortCueIndex } from "../exercise-screen/guide-plan";
import { phaseNames } from "./timing";

export function shortCue(steps: PatternSteps, voice: GuidedBreathingMode) {
  const index = shortCueIndex(voice, steps);
  if (index < 0) return null;
  const phase = index % 2 && !(steps[1] && steps[3]) ? "hold" : phaseNames[index]!.toLowerCase();
  const sound = voice === "bell" ? "the bell" : "a voice cue";
  return {
    index,
    text: "The " + steps[index]! / 1000 + "-second " + phase + " is too short for " + sound + ".",
  };
}

// Resolve all requirements at once. A missing duration must not hide an
// incompatible sound, and fixing a prerequisite never opts the user in.
export function screenOffGuidance(steps: PatternSteps, voice: GuidedBreathingMode, limit: number) {
  const muted = voice === "disabled";
  const bell = shortCue(steps, "bell");
  const short = shortCue(steps, voice);
  const available = canContinue(voice, limit, steps);
  const reason = [
    !limit && muted
      ? "Choose a duration and a sound."
      : !limit
        ? "Only timed sessions can play in the background."
        : muted && !short
          ? "Background playback needs a voice or bell."
          : "",
    (bell ?? short)?.text,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    available,
    reason,
    needTime: !limit,
    needPattern: !!bell,
    useBell: !bell && !!short,
    chooseSound: muted && !short,
  };
}
