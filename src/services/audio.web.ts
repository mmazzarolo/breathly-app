import { Asset } from "expo-asset";
import { endingBell, guideCues } from "@breathly/assets/sounds";
import type { GuidedBreathingMode } from "@breathly/types/guided-breathing-mode";
import type { GuidedBreathingStep } from "@breathly/types/guided-breathing-step";

type Cue = GuidedBreathingStep | "shortBell" | "endingBell";
let context: AudioContext | undefined;
let source: AudioBufferSourceNode | undefined;
let pending: Promise<void> | undefined;
let download: AbortController | undefined;
let sounds: Partial<Record<Cue, AudioBuffer>> = {};
let generation = 0;

// Safari needs the audio context resumed directly inside the Start gesture.
// Use a single output for all cues. A late download must never replay a step.
export function unlockSound() {
  try {
    if (!context || context.state === "closed") context = new AudioContext();
    pending = context.resume();
    void pending.catch(() => {});
  } catch {
    context = undefined;
  }
}

// Returning to Safari after locking a phone can suspend the audio context.
// Resume within the same gesture as Resume, Retry or Repeat.
function resumeSound() {
  if (context && context.state !== "running") unlockSound();
}

export function stopGuidedBreathingAudio() {
  source?.stop();
  source?.disconnect();
  source = undefined;
}

export async function releaseGuidedBreathingAudio() {
  generation++;
  download?.abort();
  document.removeEventListener("pointerup", resumeSound, true);
  document.removeEventListener("keydown", resumeSound, true);
  stopGuidedBreathingAudio();
  sounds = {};
}

export async function setupGuidedBreathingAudio(voice: GuidedBreathingMode, shortBell = false) {
  if (voice === "disabled") return releaseGuidedBreathingAudio();
  const id = ++generation;
  const output = context;
  if (!output) throw Error("Audio unavailable");
  document.addEventListener("pointerup", resumeSound, true);
  document.addEventListener("keydown", resumeSound, true);
  const controller = new AbortController();
  download = controller;
  const list = {
    ...guideCues[voice],
    endingBell,
    ...(shortBell ? { shortBell: guideCues.bell.hold } : {}),
  };
  const next: typeof sounds = {};
  const files = Object.entries(list).map(async ([cue, asset]) => {
    const response = await fetch(Asset.fromModule(asset).uri, { signal: controller.signal });
    if (!response.ok) throw Error("Missing cue");
    next[cue as Cue] = await output.decodeAudioData(await response.arrayBuffer());
  });
  // Both downloading a file and resuming a blocked context can stall.
  // Hand control back to the existing Retry / Start without sound screen.
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const cancelled = new Promise<never>((_, reject) => {
      controller.signal.addEventListener("abort", () => reject(Error("Audio unavailable")), {
        once: true,
      });
    });
    await Promise.race([Promise.all([pending, ...files]), cancelled]);
    if (id === generation) sounds = next;
  } finally {
    clearTimeout(timeout);
    controller.abort();
    if (download === controller) download = undefined;
  }
}
function play(cue: Cue) {
  stopGuidedBreathingAudio();
  const buffer = sounds[cue];
  if (!context || !buffer || context.state !== "running") return;
  source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
}
export const playGuidedBreathingSound = (cue: GuidedBreathingStep | "shortBell") => play(cue);
export const playEndingBellSound = () => play("endingBell");
