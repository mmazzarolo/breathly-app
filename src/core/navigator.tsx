import {
  type LinkingOptions,
  type NavigatorScreenParams,
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
  useFocusEffect,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import React, { FC } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { colors } from "@breathly/design/colors";
import { useColorScheme } from "@breathly/design/theme";
import { ExerciseScreen } from "@breathly/screens/exercise-screen/exercise-screen";
import { HomeScreen } from "@breathly/screens/home-screen/home-screen";
import { SettingsPatternEditorScreen } from "@breathly/screens/settings-screen/pattern-editor";
import { SettingsPatternPickerScreen } from "@breathly/screens/settings-screen/pattern-picker";
import { SettingsRootScreen } from "@breathly/screens/settings-screen/settings-screen";
import { useNativeSettingsTheme } from "@breathly/screens/settings-screen/settings-theme";

export type RootStackParamList = {
  Home: undefined;
  Exercise: { silent?: true; ribbonMs?: number } | undefined;
  Settings: NavigatorScreenParams<SettingsStackParamList> | undefined;
};
const RootStack = createNativeStackNavigator<RootStackParamList>();

export type SettingsStackParamList = {
  SettingsRoot: { focusAudio: true } | undefined;
  SettingsPatternPicker: { focusId?: string; fromHome?: boolean } | undefined;
  SettingsPatternEditor: { id?: string };
};

const SettingsStack = createNativeStackNavigator<SettingsStackParamList>();

// Keep internal routes in React Navigation's browser history. All share the
// same document URL, both under /app/ and when running Expo at the root.
// Never parse a URL into routes. Refreshes start at Home, which only reads
// a preset from ?pattern= and checks it against the built-in list.
const linking: LinkingOptions<RootStackParamList> | undefined =
  Platform.OS === "web"
    ? {
        prefixes: [],
        getStateFromPath: () => undefined,
        getPathFromState: () => window.location.pathname + window.location.search,
      }
    : undefined;

// React Navigation hides inactive screens. Restore keyboard focus to the
// control that opened the next screen when it becomes visible again.
function WebFocus({ children }: React.PropsWithChildren) {
  const last = React.useRef<HTMLElement | null>(null);
  useFocusEffect(
    React.useCallback(() => {
      const target = last.current;
      if (!target) return;
      const frame = requestAnimationFrame(() => {
        if (target.isConnected && document.activeElement === document.body) target.focus();
      });
      return () => cancelAnimationFrame(frame);
    }, []),
  );
  return (
    <div style={{ display: "contents" }} onFocus={(event) => (last.current = event.target)}>
      {children}
    </div>
  );
}
const focusLayout =
  Platform.OS === "web"
    ? ({ children }: React.PropsWithChildren) => <WebFocus>{children}</WebFocus>
    : undefined;

export const Navigator: FC = () => {
  const colorScheme = useColorScheme();
  const baseTheme = colorScheme === "dark" ? DarkTheme : DefaultTheme;
  const backgroundColor = colorScheme === "dark" ? "#111d30" : "#fcf8f2";
  // On Android the settings stack matches the stock settings app: window and
  // top bar use the Material window tone instead of the app background.
  const nativeSettingsTheme = useNativeSettingsTheme(colorScheme === "dark" ? "dark" : "light");
  const theme = {
    ...baseTheme,
    dark: colorScheme === "dark",
    colors: {
      ...baseTheme.colors,
      background: backgroundColor,
    },
  };
  return (
    <SafeAreaProvider style={{ backgroundColor }}>
      <NavigationContainer theme={theme} linking={linking}>
        <RootStack.Navigator
          initialRouteName="Home"
          screenOptions={{
            headerShown: false,
          }}
        >
          <RootStack.Screen
            name="Home"
            layout={focusLayout}
            component={HomeScreen}
            options={{
              animation: Platform.OS === "ios" ? "fade" : "simple_push",
            }}
          />
          <RootStack.Screen
            name="Exercise"
            component={ExerciseScreen}
            options={{
              animation: "none",
            }}
          />
          <RootStack.Screen
            name="Settings"
            options={{
              presentation: Platform.select({
                ios: "formSheet",
              }),
            }}
          >
            {() => {
              const settingsBackgroundColor =
                nativeSettingsTheme?.background ??
                (colorScheme === "dark" ? colors["slate-900"] : colors["stone-100"]);
              const commonHeaderSettings = {
                // Android draws its own stock-style title bar inside the screen
                // (SettingsUI.Header); the native-stack header stays hidden there.
                headerShown: Platform.OS !== "android",
                headerShadowVisible: Platform.OS === "ios",
                headerStyle: {
                  backgroundColor: settingsBackgroundColor,
                },
                contentStyle: {
                  backgroundColor: settingsBackgroundColor,
                },
                // Android follows the Material top-app-bar convention: title and
                // navigation icon use the on-surface color, not an accent color.
                headerTintColor:
                  Platform.OS === "ios"
                    ? undefined
                    : colorScheme === "dark"
                      ? "#ffffff"
                      : colors["slate-800"],
              };
              return (
                <SettingsStack.Navigator initialRouteName="SettingsRoot" screenLayout={focusLayout}>
                  <SettingsStack.Screen
                    name="SettingsRoot"
                    component={SettingsRootScreen}
                    options={{
                      ...commonHeaderSettings,
                      // iOS 26 hides the large title when the header has an explicit
                      // background color. React Navigation avoids this by making the
                      // header transparent, but only when the color is unset. The screen
                      // below the header already paints the same color, so the header
                      // looks the same and the title becomes visible again.
                      headerStyle:
                        Platform.OS === "ios" ? undefined : commonHeaderSettings.headerStyle,
                      headerLargeTitleEnabled: true,
                      headerTitle: "Settings",
                      headerLargeTitleShadowVisible: true,
                    }}
                  />
                  <SettingsStack.Screen
                    name="SettingsPatternPicker"
                    component={SettingsPatternPickerScreen}
                    options={{
                      headerTitle: "Patterns",
                      ...commonHeaderSettings,
                    }}
                  />
                  <SettingsStack.Screen
                    name="SettingsPatternEditor"
                    component={SettingsPatternEditorScreen}
                    options={{ ...commonHeaderSettings, headerTitle: "New pattern" }}
                  />
                </SettingsStack.Navigator>
              );
            }}
          </RootStack.Screen>
        </RootStack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
};
