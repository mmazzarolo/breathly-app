import { useColorScheme } from "@breathly/design/theme";

// Native-settings background tones for the settings stack. Only Android has
// them (see settings-theme.android.ts); other platforms keep the app theme.
// The parameter must stay so the signature matches the Android variant.
export const useNativeSettingsTheme = (
  _colorScheme: "light" | "dark",
): { background: string } | undefined => undefined;

export function useSettingsColors() {
  const dark = useColorScheme() === "dark";
  return {
    card: dark ? "#1e293b" : "#ffffff",
    text: dark ? "#f8fafc" : "#1c1c1e",
    muted: dark ? "#c1c8d4" : "#605f65",
    accent: dark ? "#84baff" : "#0061cc",
    stroke: dark ? "#455166" : "#d9d9dd",
    button: dark ? "#354256" : "#efeff1",
    buttonText: dark ? "#eef2ff" : "#25252b",
    danger: dark ? "#ff9690" : "#bd241f",
  };
}
