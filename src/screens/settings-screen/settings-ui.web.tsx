import React from "react";
import { Switch, View, useWindowDimensions } from "react-native";
import {
  LinkItem,
  RadioButtonItem,
  Row,
  Section,
  StepperControls,
  ToggleRow,
} from "./settings-controls";
import { useSettingsColors } from "./settings-theme";
import type {
  PickerItemProps,
  SettingsUIModule,
  StepperItemProps,
  SwitchItemProps,
} from "./settings-ui.types";

function PickerItem({ label, options, value, onValueChange, testID }: PickerItemProps) {
  const c = useSettingsColors();
  return (
    <Row label={label}>
      <select
        aria-label={label}
        data-testid={testID}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        style={{
          minHeight: 44,
          maxWidth: "60%",
          fontSize: 16,
          border: 0,
          color: c.accent,
          background: c.card,
          cursor: "pointer",
          textAlign: "right",
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} label={option.label} />
        ))}
      </select>
    </Row>
  );
}
function StepperItem(props: StepperItemProps) {
  const { width } = useWindowDimensions();
  return (
    <View testID={props.testID}>
      <Row label={props.label} stack={width < 375}>
        <StepperControls {...props} />
      </Row>
    </View>
  );
}
function SwitchItem(props: SwitchItemProps) {
  return (
    <ToggleRow {...props}>
      <Switch value={props.value} disabled={props.disabled} />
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
