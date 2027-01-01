jest.mock("expo-audio", () => ({
  createAudioPlayer: jest.fn(),
  setAudioModeAsync: jest.fn(),
}));

jest.mock("expo-asset", () => ({
  Asset: {
    fromModule: jest.fn(),
  },
}));

jest.mock("@breathly/assets/sounds", () => ({
  endingBell: 1,
  guideCues: {
    laura: { breatheIn: 2, breatheOut: 3, hold: 4 },
    paul: { breatheIn: 5, breatheOut: 6, hold: 7 },
    bell: { breatheIn: 8, breatheOut: 9, hold: 10 },
    maya: { breatheIn: 11, breatheOut: 12, hold: 13 },
    theo: { breatheIn: 14, breatheOut: 15, hold: 16 },
  },
}));

import { Asset } from "expo-asset";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { Platform } from "react-native";
import {
  playEndingBellSound,
  playGuidedBreathingSound,
  releaseGuidedBreathingAudio,
  setupGuidedBreathingAudio,
  stopGuidedBreathingAudio,
} from "../audio";

const mockCreateAudioPlayer = createAudioPlayer as jest.Mock;
const mockSetAudioModeAsync = setAudioModeAsync as jest.Mock;
const mockAssetFromModule = Asset.fromModule as jest.Mock;
const mockPlayers: Array<{
  source: unknown;
  pause: jest.Mock;
  play: jest.Mock;
  remove: jest.Mock;
  seekTo: jest.Mock;
}> = [];
const originalPlatform = Platform.OS;

beforeAll(() => {
  Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
});

beforeEach(() => {
  mockSetAudioModeAsync.mockResolvedValue(undefined);
  mockCreateAudioPlayer.mockImplementation((source: unknown) => {
    const player = {
      source,
      pause: jest.fn(),
      play: jest.fn(),
      remove: jest.fn(),
      seekTo: jest.fn().mockResolvedValue(undefined),
    };
    mockPlayers.push(player);
    return player;
  });
  mockAssetFromModule.mockImplementation((assetId: number) => {
    const asset: {
      uri: string;
      localUri: string | null;
      downloadAsync: jest.Mock;
    } = {
      uri: `asset://${assetId}`,
      localUri: null,
      downloadAsync: jest.fn(),
    };
    asset.downloadAsync.mockImplementation(async () => {
      asset.localUri = `file:///audio/${assetId}.mp3`;
      return asset;
    });
    return asset;
  });
});

afterEach(async () => {
  await releaseGuidedBreathingAudio();
  mockPlayers.length = 0;
  jest.clearAllMocks();
});

afterAll(() => {
  Object.defineProperty(Platform, "OS", { configurable: true, value: originalPlatform });
});

describe("guided breathing audio", () => {
  it("configures audio and materializes every bundled sound before creating players", async () => {
    await setupGuidedBreathingAudio("laura");

    expect(mockSetAudioModeAsync).toHaveBeenCalledWith({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: "duckOthers",
    });
    expect(mockAssetFromModule).toHaveBeenCalledTimes(4);
    expect(mockCreateAudioPlayer.mock.calls.map(([source]) => source)).toEqual([
      { assetId: 1, uri: "file:///audio/1.mp3" },
      { assetId: 2, uri: "file:///audio/2.mp3" },
      { assetId: 3, uri: "file:///audio/3.mp3" },
      { assetId: 4, uri: "file:///audio/4.mp3" },
    ]);
  });

  it("rewinds a prepared cue before playing it", async () => {
    await setupGuidedBreathingAudio("bell");

    await playGuidedBreathingSound("breatheIn");

    expect(mockPlayers[1]!.seekTo).toHaveBeenCalledWith(0);
    expect(mockPlayers[1]!.play).toHaveBeenCalledTimes(1);
  });

  it.each(["step", "completion"])(
    "cancels a pending %s cue when the session pauses",
    async (cue) => {
      await setupGuidedBreathingAudio("bell");
      const pending =
        cue === "step" ? playGuidedBreathingSound("breatheIn") : playEndingBellSound();
      stopGuidedBreathingAudio();
      await pending;
      for (const player of mockPlayers) expect(player.play).not.toHaveBeenCalled();

      await playGuidedBreathingSound("breatheOut");
      expect(mockPlayers[2]!.play).toHaveBeenCalledTimes(1);
    },
  );

  it("releases partially created players on a native setup failure", async () => {
    const remove = jest.fn();
    mockCreateAudioPlayer.mockReturnValueOnce({ remove }).mockImplementationOnce(() => {
      throw new Error("Player unavailable");
    });
    await expect(setupGuidedBreathingAudio("bell")).rejects.toThrow("Player unavailable");
    expect(remove).toHaveBeenCalledTimes(1);
    await setupGuidedBreathingAudio("paul");
    await playGuidedBreathingSound("breatheIn");
    expect(mockPlayers[1]!.play).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["bell", [8, 10, 9, 10, 8]],
    ["maya", [11, 13, 12, 13, 11]],
    ["theo", [14, 16, 15, 16, 14]],
  ] as const)(
    "uses distinct direction cues and repeats the hold with %s",
    async (mode, expected) => {
      await setupGuidedBreathingAudio(mode);

      const played: number[] = [];
      for (const player of mockPlayers) {
        player.play.mockImplementation(() =>
          played.push((player.source as { assetId: number }).assetId),
        );
      }
      for (const cue of ["breatheIn", "hold", "breatheOut", "hold", "breatheIn"] as const) {
        await playGuidedBreathingSound(cue);
      }
      expect(played).toEqual(expected);
    },
  );

  it("alternates only the direction bells when the holds are skipped", async () => {
    await setupGuidedBreathingAudio("bell");
    const [, breatheIn, breatheOut, hold] = mockPlayers;

    for (const cue of ["breatheIn", "breatheOut", "breatheIn"] as const) {
      await playGuidedBreathingSound(cue);
    }

    expect(breatheIn!.play).toHaveBeenCalledTimes(2);
    expect(breatheOut!.play).toHaveBeenCalledTimes(1);
    expect(hold!.play).not.toHaveBeenCalled();
  });

  it("leaves other audio alone and stays silent through completion when disabled", async () => {
    await setupGuidedBreathingAudio("disabled");
    await playGuidedBreathingSound("breatheIn");
    await playEndingBellSound();

    expect(mockSetAudioModeAsync).not.toHaveBeenCalled();
    expect(mockAssetFromModule).not.toHaveBeenCalled();
    expect(mockCreateAudioPlayer).not.toHaveBeenCalled();
  });

  it("releases the previous voice and completion bell when switching to disabled", async () => {
    await setupGuidedBreathingAudio("paul");
    await setupGuidedBreathingAudio("disabled");
    await playGuidedBreathingSound("hold");
    await playEndingBellSound();

    expect(mockPlayers).toHaveLength(4);
    for (const player of mockPlayers) {
      expect(player.remove).toHaveBeenCalledTimes(1);
      expect(player.play).not.toHaveBeenCalled();
    }
  });

  it.each(["laura", "paul", "maya", "theo", "bell"] as const)(
    "keeps the completion bell for %s",
    async (mode) => {
      await setupGuidedBreathingAudio(mode);
      await playEndingBellSound();
      expect(mockPlayers[0]!.play).toHaveBeenCalledTimes(1);
    },
  );
});

it("stops a late spoken cue before the short bell, the next cue and completion", async () => {
  await setupGuidedBreathingAudio("paul", true);
  const [ending, inhale, exhale, , short] = mockPlayers.slice(-5);
  await playGuidedBreathingSound("breatheIn");
  await playGuidedBreathingSound("shortBell");
  expect(inhale!.pause).toHaveBeenCalled();
  expect(short!.play).toHaveBeenCalled();
  await playGuidedBreathingSound("breatheOut");
  expect(short!.pause).toHaveBeenCalled();
  await playEndingBellSound();
  expect(exhale!.pause).toHaveBeenCalled();
  expect(ending!.play).toHaveBeenCalled();
});
