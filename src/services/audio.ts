import { Asset } from "expo-asset";
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioSource,
} from "expo-audio";
import { Platform } from "react-native";
import { endingBell, guideCues } from "@breathly/assets/sounds";
import { GuidedBreathingMode } from "@breathly/types/guided-breathing-mode";
import { GuidedBreathingStep } from "@breathly/types/guided-breathing-step";

const configureAudioMode = () =>
  setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: false,
    interruptionMode: Platform.OS === "android" ? "duckOthers" : "mixWithOthers",
  });

type StepCue = GuidedBreathingStep | "shortBell";
type Cue = StepCue | "endingBell";
let currentPlayer: AudioPlayer | undefined;

let players: Partial<Record<Cue, AudioPlayer>> = {};
let audioOperation = Promise.resolve();
let requestedAudioGeneration = 0;
let playbackRequest = 0;

const enqueueAudioOperation = (operation: () => void | Promise<void>) => {
  const result = audioOperation.then(operation, operation);
  audioOperation = result.catch(() => undefined);
  return result;
};

const disposeCurrentAudio = () => {
  const previous = players;
  players = {};
  currentPlayer = undefined;
  for (const player of Object.values(previous)) {
    try {
      player.remove();
    } catch {
      // One failed native release must not strand the other players.
    }
  }
};

const prepareAudioSource = async (source: AudioSource): Promise<AudioSource> => {
  if (typeof source !== "number") return source;

  // Materialize bundled audio before creating the native player. This gives setup
  // an awaitable readiness boundary and avoids Android resource-URI loading races.
  const asset = Asset.fromModule(source);
  await asset.downloadAsync();

  return {
    assetId: source,
    uri: asset.localUri ?? asset.uri,
  };
};

export function setupGuidedBreathingAudio(
  guidedBreathingMode: GuidedBreathingMode,
  shortBell = false,
) {
  // Disabled also silences completion. Release old players without taking audio focus.
  if (guidedBreathingMode === "disabled") return releaseGuidedBreathingAudio();

  const audioGeneration = ++requestedAudioGeneration;
  const stepAudioSources = guideCues[guidedBreathingMode];

  return enqueueAudioOperation(async () => {
    disposeCurrentAudio();
    if (audioGeneration !== requestedAudioGeneration) return;

    await configureAudioMode();
    const [endingBellSource, breatheInSource, breatheOutSource, holdSource, shortSource] =
      await Promise.all([
        prepareAudioSource(endingBell),
        prepareAudioSource(stepAudioSources.breatheIn),
        prepareAudioSource(stepAudioSources.breatheOut),
        prepareAudioSource(stepAudioSources.hold),
        shortBell ? prepareAudioSource(guideCues.bell.hold) : undefined,
      ]);
    if (audioGeneration !== requestedAudioGeneration) return;

    try {
      players.endingBell = createAudioPlayer(endingBellSource);
      players.breatheIn = createAudioPlayer(breatheInSource);
      players.breatheOut = createAudioPlayer(breatheOutSource);
      players.hold = createAudioPlayer(holdSource);
      if (shortSource !== undefined) players.shortBell = createAudioPlayer(shortSource);
    } catch (error) {
      disposeCurrentAudio();
      throw error;
    }
  });
}

export const releaseGuidedBreathingAudio = () => {
  requestedAudioGeneration++;
  playbackRequest++;
  return enqueueAudioOperation(disposeCurrentAudio);
};

export const stopGuidedBreathingAudio = () => {
  playbackRequest++;
  currentPlayer = undefined;
  for (const player of Object.values(players)) {
    try {
      player.pause();
    } catch {
      // Backgrounding must still pause the session if a native player fails.
    }
  }
};

const playCue = async (cue: Cue) => {
  const player = players[cue];
  if (!player) return;
  const request = ++playbackRequest;
  try {
    // A previous cue may have started late. Stop it even if the new seek
    // completes immediately, including when switching to the ending bell.
    currentPlayer?.pause();
    currentPlayer = undefined;
    await player.seekTo(0);
    // A pause, release or newer cue can arrive while the native seek is pending.
    if (request === playbackRequest && player === players[cue]) {
      player.play();
      currentPlayer = player;
    }
  } catch {
    // Audio cues are optional; keep the visual exercise running if a native player fails.
  }
};

export const playGuidedBreathingSound = (step: StepCue) => playCue(step);

export const playEndingBellSound = () => playCue("endingBell");
