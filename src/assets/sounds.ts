import type { GuidedBreathingMode } from "@breathly/types/guided-breathing-mode";
import type { GuidedBreathingStep } from "@breathly/types/guided-breathing-step";

export const endingBell = require("../../assets/audio/endingbell1.mp3");

// Metro resolves these static imports when bundling the app for offline use.
export const guideCues: Record<
  Exclude<GuidedBreathingMode, "disabled">,
  Record<GuidedBreathingStep, number>
> = {
  laura: {
    breatheIn: require("../../assets/audio/laurainhale.mp3"),
    breatheOut: require("../../assets/audio/lauraexhale.mp3"),
    hold: require("../../assets/audio/laurahold.mp3"),
  },
  paul: {
    breatheIn: require("../../assets/audio/paulinhale.mp3"),
    breatheOut: require("../../assets/audio/paulexhale.mp3"),
    hold: require("../../assets/audio/paulhold.mp3"),
  },
  maya: {
    breatheIn: require("../../assets/audio/mayainhale.mp3"),
    breatheOut: require("../../assets/audio/mayaexhale.mp3"),
    hold: require("../../assets/audio/mayahold.mp3"),
  },
  theo: {
    breatheIn: require("../../assets/audio/theoinhale.mp3"),
    breatheOut: require("../../assets/audio/theoexhale.mp3"),
    hold: require("../../assets/audio/theohold.mp3"),
  },
  bell: {
    breatheIn: require("../../assets/audio/cuebell1.mp3"),
    breatheOut: require("../../assets/audio/cuebell2.mp3"),
    hold: require("../../assets/audio/holdbell.mp3"),
  },
};
