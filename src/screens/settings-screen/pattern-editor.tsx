import { usePreventRemove } from "@react-navigation/native";
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AccessibilityInfo, Keyboard, Platform, Text, TextInput, View } from "react-native";
import { patternPresets } from "@breathly/assets/pattern-presets";
import type { SettingsStackParamList } from "@breathly/core/navigator";
import { useSettingsStore } from "@breathly/stores/settings";
import {
  availableName,
  duplicateName,
  matchesRevision,
  nameKey,
  customPatternDurationLimits,
  customPatternStepSizeMs,
  selectedPattern,
  selectedPreset,
  setCustomPatternStepValue,
} from "@breathly/stores/settings-state";
import { useStorageStatus } from "@breathly/stores/settings-storage";
import type { PatternSteps } from "@breathly/types/pattern-preset";
import { useConfirmation } from "./confirmation";
import { shortCue } from "./screen-off-guidance";
import { HeaderAction, ActionRow, Group, gutter } from "./settings-controls";
import { SettingsPage } from "./settings-screen";
import { useSettingsScroll } from "./settings-scroll";
import { useSettingsColors } from "./settings-theme";
import { SettingsUI } from "./settings-ui";
import { phaseNames, seconds } from "./timing";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

type Draft = {
  name: string;
  steps: PatternSteps;
  initial: { name: string; steps: PatternSteps };
  source: string;
  error?: string;
};
const dirty = (d: Draft) =>
  d.name !== d.initial.name || d.steps.some((step, i) => step !== d.initial.steps[i]);
function draftFor(name: string, steps: PatternSteps, source: string): Draft {
  return { name, steps, source, initial: { name, steps } };
}

type EditorProps = NativeStackScreenProps<SettingsStackParamList, "SettingsPatternEditor">;
export function SettingsPatternEditorScreen({ navigation, route }: EditorProps) {
  const state = useSettingsStore();
  const { customPatterns } = state;
  const id = route.params.id;
  const original = customPatterns.find((p) => p.id === id);
  const active = selectedPattern(state);
  const [draft, setDraft] = useState(() =>
    draftFor(
      original?.name ?? availableName("My pattern", customPatterns),
      original?.steps ?? active.steps,
      active.id,
    ),
  );
  const [parent, setParent] = useState<Draft | null>(null);
  const { name, steps, error, source } = draft;
  const editing = !!id && !parent;
  const revision = Platform.OS === "web" && editing ? draft.initial : undefined;
  const input = useRef<TextInput>(null);
  const leaving = useRef(false);
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [storageError, setStorageError] = useState("");
  const position = useSettingsScroll();
  useLayoutEffect(() => {
    if (!storageError) return;
    position.scroll.current?.scrollTo({ y: 0, animated: false });
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(storageError);
  }, [storageError, position.scroll]);
  const c = useSettingsColors();
  const { ask, dialog } = useConfirmation();
  const title = parent ? "Duplicate pattern" : editing ? "Edit pattern" : "New pattern";
  const patterns = [...customPatterns, ...patternPresets];
  const total = steps.reduce((a, b) => a + b, 0);
  const warning =
    (!editing || id === active.id) && state.guidedBreathingVoice !== "disabled"
      ? shortCue(steps, state.guidedBreathingVoice)
      : null;

  // The navigation guard handles Back. A tab close or reload goes straight
  // to the browser, including when a duplicate sits above an edited draft.
  const unsaved = saving || dirty(draft) || (!!parent && dirty(parent));
  useEffect(() => {
    if (Platform.OS !== "web" || !unsaved) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (leaving.current) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  // A duplicate is a draft above the existing editor. Protect both even if
  // the user swipes the entire iOS sheet away or presses Android Back.
  usePreventRemove(saving || !!parent || dirty(draft), ({ data }) => {
    if (busy.current) return;
    if (leaving.current) {
      navigation.dispatch(data.action);
      return;
    }
    const discard = () => {
      if (parent) {
        setDraft(parent);
        setParent(null);
        Keyboard.dismiss();
      } else navigation.dispatch(data.action);
    };
    if (!dirty(draft)) discard();
    else
      ask({
        title: "Discard changes?",
        cancel: "Keep editing",
        accept: "Discard",
        onConfirm: discard,
      });
  });
  const finish = useCallback(
    (focusId: string) => {
      leaving.current = true;
      Keyboard.dismiss();
      navigation.popTo("SettingsPatternPicker", { focusId });
    },
    [navigation],
  );
  const save = useCallback(async () => {
    if (busy.current || leaving.current) return;
    busy.current = true;
    setSaving(true);
    setStorageError("");
    const target = editing ? id : undefined;
    const saved = name.trim() && (await state.savePattern(name.trim(), steps, target, revision));
    busy.current = false;
    setSaving(false);
    if (!saved) {
      const current = useSettingsStore.getState().customPatterns;
      if (
        revision &&
        !matchesRevision(
          current.find((p) => p.id === target),
          revision,
        )
      ) {
        setStorageError("This pattern changed in another tab. Duplicate it to keep your edits.");
        return;
      }
      const conflict = [...current, ...patternPresets].find(
        (p) => p.id !== target && nameKey(p.name) === nameKey(name),
      );
      if (name.trim() && !conflict && useStorageStatus.getState().issue) {
        setStorageError(
          "Couldn’t save this pattern. Your edits are still here. Tap Save to retry.",
        );
        return;
      }
      const message = !name.trim()
        ? "Enter a name."
        : conflict
          ? "A pattern named “" + conflict.name + "” already exists."
          : "This pattern no longer exists.";
      setDraft((d) => ({ ...d, error: message }));
      input.current?.focus();
      input.current?.setSelection?.(0, name.length);
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(message);
      return;
    }
    if (parent && dirty(parent)) {
      Keyboard.dismiss();
      setDraft(parent);
      setParent(null);
      AccessibilityInfo.announceForAccessibility("Saved " + name.trim() + ".");
      return;
    }
    finish(saved);
  }, [state, name, steps, editing, id, finish, parent, revision]);
  const saveButton = useCallback(
    () => <HeaderAction title="Save" testID="settings.pattern.save" onPress={() => void save()} />,
    [save],
  );
  useLayoutEffect(() => {
    if (Platform.OS !== "android")
      navigation.setOptions({
        headerTitle: title,
        headerBackVisible: false,
        headerLeft: () => (
          <HeaderAction
            title="Cancel"
            onPress={navigation.goBack}
            testID="settings.pattern.cancel"
          />
        ),
        headerRight: saveButton,
      });
  }, [navigation, title, saveButton]);

  function duplicate() {
    setStorageError("");
    setParent(draft);
    setDraft(draftFor(duplicateName(name, customPatterns), steps, ""));
  }
  useLayoutEffect(() => {
    if (!parent) return;
    const frame = requestAnimationFrame(() => {
      input.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [parent]);
  function remove() {
    if (!original) return;
    const selected = original.id === active.id;
    const fallback = selectedPreset(state);
    const confirmDeletion = async () => {
      if (busy.current || leaving.current) return;
      busy.current = true;
      setSaving(true);
      const deleted = await state.deletePattern(original.id, revision);
      busy.current = false;
      setSaving(false);
      if (!deleted) {
        const current = useSettingsStore
          .getState()
          .customPatterns.find((p) => p.id === original.id);
        setStorageError(
          revision && !matchesRevision(current, revision)
            ? "This pattern changed in another tab. Reopen it before deleting."
            : "Couldn’t delete this pattern. Try again.",
        );
        return;
      }
      finish(
        selected
          ? fallback.id
          : (customPatterns.find((p) => p.id !== original.id)?.id ?? active.id),
      );
    };
    ask({
      title: "Delete “" + original.name + "”?",
      detail: selected ? "Your next session will use " + fallback.name + "." : undefined,
      cancel: "Cancel",
      accept: "Delete",
      onConfirm: () => void confirmDeletion(),
    });
  }
  return (
    <SettingsPage
      title={title}
      onBack={navigation.goBack}
      action={saveButton()}
      position={position}
      testID="settings.editor"
    >
      {storageError && (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          style={{ color: c.danger, fontSize: 16, marginTop: 12 }}
        >
          {storageError}
        </Text>
      )}
      <View pointerEvents={saving ? "none" : "auto"}>
        <SettingsUI.Section label="Name">
          <TextInput
            testID="settings.pattern.name"
            accessibilityLabel="Pattern name"
            ref={input}
            key={parent ? "duplicate" : "original"}
            accessibilityHint={error}
            onSubmitEditing={Keyboard.dismiss}
            returnKeyType="done"
            value={name}
            editable={!saving}
            selectTextOnFocus
            onChangeText={(value) => {
              setDraft((d) => ({ ...d, name: value, error: undefined }));
            }}
            autoCapitalize="sentences"
            autoCorrect={false}
            style={{
              fontSize: 17,
              minHeight: 54,
              paddingVertical: 12,
              paddingHorizontal: gutter,
              color: c.text,
            }}
          />
        </SettingsUI.Section>
        {error && (
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={{ marginHorizontal: gutter, marginTop: 8, color: c.danger, fontSize: 15 }}
          >
            {error}
          </Text>
        )}
        <SettingsUI.Section label="Timing">
          {!editing && !parent && (
            <SettingsUI.PickerItem
              label="Start from"
              value={source}
              testID="settings.pattern.template"
              options={patterns.map((p) => ({ label: p.name, value: p.id }))}
              onValueChange={(value) => {
                const pattern = patterns.find((p) => p.id === value);
                if (pattern) setDraft((d) => ({ ...d, source: value, steps: pattern.steps }));
              }}
            />
          )}

          {steps.map((step, i) => {
            const [min, max] = customPatternDurationLimits[i]!;
            const adjust = (by: number) => {
              setDraft((d) => ({
                ...d,
                steps: setCustomPatternStepValue(d.steps, i, d.steps[i]! + by),
              }));
            };
            return (
              <View key={i}>
                <SettingsUI.StepperItem
                  label={phaseNames[i]}
                  testID={"settings.custom-pattern.step." + i}
                  value={step ? step / 1000 + " s" : "Off"}
                  spokenValue={step ? seconds(step) : "Off"}
                  onIncrease={() => adjust(customPatternStepSizeMs)}
                  onDecrease={() => adjust(-customPatternStepSizeMs)}
                  decreaseDisabled={step <= min}
                  increaseDisabled={step >= max}
                />
                {warning?.index === i && (
                  <Text
                    accessibilityLiveRegion="polite"
                    style={{
                      marginHorizontal: gutter,
                      marginBottom: 12,
                      color: c.danger,
                      fontSize: 14,
                    }}
                  >
                    {warning.text +
                      (state.guidedBreathingVoice === "bell"
                        ? ""
                        : " A short bell marks it instead.")}
                  </Text>
                )}
              </View>
            );
          })}
        </SettingsUI.Section>
        <Text
          accessibilityLiveRegion="polite"
          style={{ marginHorizontal: gutter, marginVertical: 12, color: c.muted, fontSize: 15 }}
        >
          {seconds(total) + " per breath"}
        </Text>
        {editing && (
          <>
            <Group>
              <ActionRow
                label="Duplicate"
                onPress={duplicate}
                testID="settings.pattern.duplicate"
              />
            </Group>
            {original && (
              <View style={{ marginTop: 32 }}>
                <Group>
                  <ActionRow
                    label="Delete pattern"
                    danger
                    onPress={remove}
                    testID="settings.pattern.delete"
                  />
                </Group>
              </View>
            )}
          </>
        )}
      </View>
      {dialog}
    </SettingsPage>
  );
}
