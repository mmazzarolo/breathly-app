import { MenuView } from "@expo/ui/community/menu";
import React, { useState } from "react";
import { Switch, Text, View } from "react-native";
import {
  ChoiceLabel,
  LinkItem,
  RadioButtonItem,
  Section,
  StepperItem,
  ToggleRow,
  touchSize,
} from "./settings-controls";
import { useSettingsColors } from "./settings-theme";
import type { PickerItemProps, SettingsUIModule, SwitchItemProps } from "./settings-ui.types";

function PickerItem({ label, value, options, onValueChange, testID, actionOnly }: PickerItemProps) {
  const c = useSettingsColors();
  const [width, setWidth] = useState(0);
  const title =
    options.find((option) => option.value === value)?.label ?? (value || "Custom timing");
  return (
    <View style={{ minHeight: touchSize }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <MenuView
        testID={testID}
        actions={options.map((option) => ({
          id: option.value,
          title: option.label,
          state: option.value === value ? "on" : "off",
        }))}
        onPressAction={(e) => onValueChange(e.nativeEvent.event)}
      >
        <View
          style={{ width: width || undefined, justifyContent: "center", minHeight: touchSize }}
          accessible
          accessibilityLabel={actionOnly ? label : label + ", " + title}
          accessibilityRole="button"
        >
          {actionOnly ? (
            <Text style={{ fontSize: 16, color: c.accent, fontWeight: "500" }}>{label}</Text>
          ) : (
            <ChoiceLabel label={label} value={title} />
          )}
        </View>
      </MenuView>
    </View>
  );
}

function SwitchItem(props: SwitchItemProps) {
  return (
    <ToggleRow {...props}>
      <Switch disabled={props.disabled} value={props.value} />
    </ToggleRow>
  );
}

export const SettingsUI: SettingsUIModule = {
  Header: () => null,
  Section,
  LinkItem,
  PickerItem,
  SwitchItem,
  StepperItem,
  RadioButtonItem,
};
