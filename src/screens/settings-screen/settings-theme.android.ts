import { useMaterialColors } from "@expo/ui/jetpack-compose";
import { useColorScheme } from "@breathly/design/theme";

// Matches the stock Android settings app, measured on a Pixel emulator: the
// window (and top app bar) uses `surfaceContainer` in both color schemes, so
// the brighter `surfaceBright` preference cards read as elevated.
export const useNativeSettingsTheme = (
  colorScheme: "light" | "dark",
): { background: string } | undefined => {
  const colors = useMaterialColors({ colorScheme });
  return { background: colors.surfaceContainer };
};

export function useSettingsColors() {
  const palette = useMaterialColors({ colorScheme: useColorScheme() });
  return {
    card: palette.surfaceBright,
    text: palette.onSurface,
    muted: palette.onSurfaceVariant,
    accent: palette.primary,
    stroke: palette.outlineVariant,
    button: palette.secondaryContainer,
    buttonText: palette.onSecondaryContainer,
    danger: palette.error,
  };
}
