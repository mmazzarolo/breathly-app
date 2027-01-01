import {
  AlertDialog,
  Column,
  Host,
  RadioButton,
  Row,
  Switch,
  Text,
  TextButton,
  useMaterialColors,
} from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  padding,
  selectable,
  testID as tag,
  verticalScroll,
} from "@expo/ui/jetpack-compose/modifiers";
import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useState } from "react";
import { Pressable, Text as NativeText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "@breathly/design/theme";
import {
  ChoiceLabel,
  feedback,
  LinkItem,
  RadioButtonItem,
  Section,
  StepperItem,
  ToggleRow,
  touchSize,
} from "./settings-controls";
import type {
  HeaderProps,
  PickerItemProps,
  SettingsUIModule,
  SwitchItemProps,
} from "./settings-ui.types";

function Header({ title, onBack, action }: HeaderProps) {
  const colors = useMaterialColors({ colorScheme: useColorScheme() });
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingTop: insets.top + 12,
        paddingHorizontal: 16,
        paddingBottom: 8,
      }}
    >
      <Pressable
        onPress={onBack}
        testID="settings.header.back"
        accessibilityRole="button"
        accessibilityLabel="Back"
        android_ripple={{ color: colors.outlineVariant, borderless: true, radius: 24 }}
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: colors.surfaceContainerHighest,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
      </Pressable>
      <NativeText
        accessibilityRole="header"
        maxFontSizeMultiplier={1.5}
        style={{ flex: 1, fontSize: 24, color: colors.onSurface }}
      >
        {title}
      </NativeText>
      {action}
    </View>
  );
}

function PickerItem({ label, value, options, onValueChange, testID, actionOnly }: PickerItemProps) {
  const [open, setOpen] = useState(false);
  const colorScheme = useColorScheme();
  const colors = useMaterialColors({ colorScheme });
  const title =
    options.find((option) => option.value === value)?.label ?? (value || "Custom timing");
  const close = () => setOpen(false);
  return (
    <>
      <Pressable
        accessibilityLabel={actionOnly ? label : label + ", " + title}
        accessibilityRole="button"
        testID={testID}
        onPress={() => setOpen(true)}
        style={feedback}
      >
        {actionOnly ? (
          <View style={{ minHeight: touchSize, justifyContent: "center" }}>
            <NativeText style={{ fontSize: 16, color: colors.primary, fontWeight: "500" }}>
              {label}
            </NativeText>
          </View>
        ) : (
          <ChoiceLabel label={label} value={title} />
        )}
      </Pressable>
      {open && (
        <Host colorScheme={colorScheme} style={{ position: "absolute", width: 1, height: 1 }}>
          <AlertDialog onDismissRequest={close}>
            <AlertDialog.Title>
              <Text>{label ?? ""}</Text>
            </AlertDialog.Title>
            <AlertDialog.Text>
              <Column modifiers={[fillMaxWidth(), verticalScroll()]}>
                {options.map((option) => (
                  <Row
                    key={option.value}
                    verticalAlignment="center"
                    modifiers={[
                      fillMaxWidth(),
                      selectable(
                        option.value === value,
                        () => {
                          close();
                          onValueChange(option.value);
                        },
                        "radioButton",
                      ),
                      tag(testID + ".option." + option.value),
                      padding(0, 14, 0, 14),
                    ]}
                  >
                    <RadioButton selected={option.value === value} />
                    <Text modifiers={[padding(10, 0, 0, 0)]}>{option.label}</Text>
                  </Row>
                ))}
              </Column>
            </AlertDialog.Text>
            <AlertDialog.DismissButton>
              <TextButton onClick={close}>
                <Text>Cancel</Text>
              </TextButton>
            </AlertDialog.DismissButton>
          </AlertDialog>
        </Host>
      )}
    </>
  );
}

function SwitchItem(props: SwitchItemProps) {
  return (
    <ToggleRow {...props}>
      <Host colorScheme={useColorScheme()} style={{ width: 52, height: 34 }}>
        <Switch enabled={!props.disabled} value={props.value} />
      </Host>
    </ToggleRow>
  );
}

export const SettingsUI: SettingsUIModule = {
  Header,
  Section,
  LinkItem,
  PickerItem,
  SwitchItem,
  StepperItem,
  RadioButtonItem,
};
