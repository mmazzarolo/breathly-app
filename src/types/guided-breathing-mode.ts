export const guideLabels = {
  laura: "Laura",
  paul: "Paul",
  maya: "Maya",
  theo: "Theo",
  bell: "Bell",
  disabled: "Off",
};

export type GuidedBreathingMode = keyof typeof guideLabels;
export const guidedBreathingModes = Object.keys(guideLabels) as GuidedBreathingMode[];
export const isVoice = (mode: GuidedBreathingMode) => mode !== "disabled" && mode !== "bell";
