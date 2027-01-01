import Ionicons from "@expo/vector-icons/Ionicons";
import { usePreventRemove } from "@react-navigation/native";
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import { patternPresets } from "@breathly/assets/pattern-presets";
import type { SettingsStackParamList } from "@breathly/core/navigator";
import { useSettingsStore } from "@breathly/stores/settings";
import { selectedPattern } from "@breathly/stores/settings-state";
import type { PatternPreset, PatternSteps } from "@breathly/types/pattern-preset";
import { HeaderAction, ActionRow, feedback, Group, gutter, Heading } from "./settings-controls";
import { SettingsPage } from "./settings-screen";
import { useSettingsScroll } from "./settings-scroll";
import { useSettingsColors } from "./settings-theme";
import { describePattern, describeTimings } from "./timing";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

const android = Platform.OS === "android";
const web = Platform.OS === "web";
const headings = ["In", "Hold", "Out", "Hold"];

function Times({
  steps,
  stacked = false,
  cell,
}: {
  steps?: PatternSteps;
  stacked?: boolean;
  cell: number;
}) {
  const c = useSettingsColors();
  if (stacked && steps) {
    const pair = (i: 0 | 2) =>
      (i === 0 ? "Inhale " : "Exhale ") +
      steps[i] / 1000 +
      " s" +
      (steps[i + 1] ? ", hold " + steps[i + 1]! / 1000 + " s" : "");
    return (
      <View style={{ paddingLeft: 29, gap: 3 }}>
        {([0, 2] as const).map((i) => (
          <Text key={i} style={{ color: c.muted, fontSize: 15, fontVariant: ["tabular-nums"] }}>
            {pair(i)}
          </Text>
        ))}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", width: cell * 4 }}>
      {headings.map((label, i) => {
        const value = steps?.[i];
        return (
          <Text
            key={i}
            style={{
              width: cell,
              textAlign: "center",
              fontSize: steps ? 16 : 13,
              fontVariant: ["tabular-nums"],
              fontWeight: steps ? "400" : "500",
              color: value ? c.text : c.muted,
            }}
          >
            {steps ? (value ? value / 1000 : "–") : label}
          </Text>
        );
      })}
    </View>
  );
}

type PickerProps = NativeStackScreenProps<SettingsStackParamList, "SettingsPatternPicker">;
export function SettingsPatternPickerScreen({ navigation, route }: PickerProps) {
  const { customPatterns, selectPattern } = useSettingsStore();
  const active = useSettingsStore(selectedPattern);
  const c = useSettingsColors();
  const { fontScale, width } = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  const cell = Math.ceil(38 * Math.max(1, fontScale));
  const stacked = fontScale > 1.22 || (measured || width - 32) < cell * 4 + (web ? 168 : 136);
  const [editing, setEditing] = useState(false);
  const [fromHome] = useState(!!route.params?.fromHome);
  const position = useSettingsScroll();
  const { reveal } = position;
  const focus = useRef<View>(null);
  const focusId = route.params?.focusId;
  const library = !!customPatterns.length;
  const fallback = !!focusId && patternPresets.some((p) => p.id === focusId);
  const manage = editing && library && !fallback;
  const title = manage ? "Edit patterns" : "Patterns";
  const finishEdit = useCallback(() => setEditing(false), []);
  usePreventRemove(manage, finishEdit);
  const action = useCallback(
    () =>
      manage ? (
        <HeaderAction title="Done" testID="settings.patterns.done" onPress={finishEdit} />
      ) : fromHome && Platform.OS !== "android" ? (
        <HeaderAction title="Done" testID="settings.patterns.close" onPress={navigation.goBack} />
      ) : null,
    [manage, finishEdit, fromHome, navigation],
  );
  useLayoutEffect(() => {
    if (Platform.OS !== "android")
      navigation.setOptions({
        headerTitle: title,
        headerBackVisible: !manage,
        headerRight: action,
      });
  }, [navigation, action, title, manage]);
  useEffect(() => {
    if (!library || fallback) setEditing(false);
    if (!focusId) return;
    const timeout = setTimeout(() => {
      reveal(focus.current);
      navigation.setParams({ focusId: undefined });
    }, 400);
    return () => clearTimeout(timeout);
  }, [focusId, reveal, navigation, library, fallback]);

  function openEditor(id?: string) {
    navigation.navigate("SettingsPatternEditor", { id });
  }
  const add = (
    <ActionRow
      add
      label="New pattern"
      testID="settings.custom-pattern"
      onPress={() => openEditor()}
    />
  );
  function section(personal: boolean) {
    const patterns = personal ? customPatterns : patternPresets;
    const sectionTitle = personal ? "My patterns" : "Presets";
    return (
      <View style={{ marginTop: 20 }}>
        <View
          style={{
            marginHorizontal: gutter,
            marginBottom: 8,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Heading>{sectionTitle}</Heading>
          {personal && !manage ? (
            <HeaderAction
              title="Edit"
              testID="settings.patterns.edit"
              onPress={() => setEditing(true)}
            />
          ) : (
            !stacked && <Times cell={cell} />
          )}
        </View>
        {personal && !manage && !stacked && (
          <View
            style={{
              marginHorizontal: gutter,
              marginBottom: 8,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text style={{ color: c.muted, fontSize: 14 }}>Seconds</Text>
            <Times cell={cell} />
          </View>
        )}
        <Group>
          {patterns.map((pattern: PatternPreset) => {
            const selected = pattern.id === active.id;
            const choose = () => {
              if (manage) {
                openEditor(pattern.id);
                return;
              }
              selectPattern(pattern.id);
              navigation.goBack();
            };
            const fullLine = !stacked && pattern.name.length > 15;
            return (
              <Pressable
                key={pattern.id}
                ref={pattern.id === focusId ? focus : undefined}
                accessibilityRole={manage ? "button" : android ? "radio" : "button"}
                accessibilityState={manage ? {} : android ? { checked: selected } : { selected }}
                {...(web
                  ? {
                      "aria-describedby": "timing-" + pattern.id,
                      "aria-pressed": manage ? undefined : selected,
                    }
                  : { accessibilityLabel: (manage ? "Edit " : "") + describePattern(pattern) })}
                onPress={choose}
                testID={"settings.pattern." + pattern.id}
                android_ripple={{ color: c.stroke }}
                style={feedback}
              >
                <View
                  style={{
                    paddingHorizontal: gutter,
                    paddingVertical: stacked ? 16 : 10,
                    minHeight: android ? 62 : 54,
                    flexDirection: stacked || fullLine ? "column" : "row",
                    alignItems: stacked || fullLine ? "stretch" : "center",
                    justifyContent: "center",
                    gap: stacked ? 12 : 6,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      flex: stacked || fullLine ? undefined : 1,
                    }}
                  >
                    <View aria-hidden={web || undefined} style={{ width: 21 }}>
                      {(manage || selected || android) && (
                        <Ionicons
                          accessible={false}
                          importantForAccessibility="no"
                          name={
                            manage
                              ? "pencil-outline"
                              : android
                                ? selected
                                  ? "radio-button-on"
                                  : "radio-button-off"
                                : "checkmark-sharp"
                          }
                          size={21}
                          color={manage || selected ? c.accent : c.muted}
                        />
                      )}
                    </View>
                    <Text
                      style={{
                        flex: 1,
                        ...(web ? { minWidth: 0, overflowWrap: "anywhere" } : {}),
                        fontSize: android ? 16 : 17,
                        color: c.text,
                        fontWeight: selected && !manage ? "600" : "400",
                      }}
                    >
                      {pattern.name}
                    </Text>
                  </View>
                  <View
                    aria-hidden={web || undefined}
                    style={fullLine ? { alignSelf: "flex-end" } : undefined}
                  >
                    <Times cell={cell} stacked={stacked} steps={pattern.steps} />
                  </View>
                  {web && (
                    <Text nativeID={"timing-" + pattern.id} style={{ display: "none" }}>
                      {(manage ? "Edit pattern. " : "") + describeTimings(pattern)}
                    </Text>
                  )}
                </View>
              </Pressable>
            );
          })}
          {personal && !manage && add}
        </Group>
      </View>
    );
  }
  return (
    <SettingsPage
      title={title}
      position={position}
      onBack={navigation.goBack}
      action={action()}
      testID="settings.patterns.screen"
    >
      <View onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
        {!library && !stacked && (
          <Text style={{ marginTop: 16, marginHorizontal: gutter, fontSize: 14, color: c.muted }}>
            Times are in seconds.
          </Text>
        )}
        {library && section(true)}
        {!manage && section(false)}
        {!library && (
          <View style={{ marginTop: 20 }}>
            <Group>{add}</Group>
          </View>
        )}
      </View>
    </SettingsPage>
  );
}
