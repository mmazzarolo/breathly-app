import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useState, type PropsWithChildren } from "react";
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Pressable as Repeatable } from "@breathly/common/pressable";
import { useSettingsColors } from "./settings-theme";
import type {
  LinkItemProps,
  RadioButtonItemProps,
  SectionProps,
  StepperItemProps,
  SwitchItemProps,
} from "./settings-ui.types";

const android = Platform.OS === "android";
export const touchSize = android ? 48 : 44;
export const gutter = 16;

export function Heading({ children }: PropsWithChildren) {
  const c = useSettingsColors();
  return (
    <Text
      accessibilityRole="header"
      style={{
        fontWeight: "500",
        fontSize: android ? 14 : 15,
        color: android ? c.accent : c.muted,
      }}
    >
      {children}
    </Text>
  );
}

export function Group({ children }: PropsWithChildren) {
  const c = useSettingsColors();
  const items = React.Children.toArray(children);
  return (
    <View
      style={{
        gap: android ? 2 : 0,
        borderRadius: android ? 20 : 15,
        overflow: "hidden",
        backgroundColor: android ? "transparent" : c.card,
      }}
    >
      {items.map((child, i) => (
        <View
          key={React.isValidElement(child) ? child.key : i}
          style={{ backgroundColor: c.card, borderRadius: android ? 5 : 0 }}
        >
          {!android && i > 0 && (
            <View
              style={{
                height: StyleSheet.hairlineWidth,
                backgroundColor: c.stroke,
                marginLeft: gutter,
              }}
            />
          )}
          {child}
        </View>
      ))}
    </View>
  );
}

export function Section({ label, children }: PropsWithChildren<SectionProps>) {
  return (
    <View style={{ marginTop: 20 }}>
      <View style={{ marginHorizontal: gutter, marginBottom: 8 }}>
        <Heading>{label}</Heading>
      </View>
      <Group>{children}</Group>
    </View>
  );
}

export function Row({
  label,
  children,
  stack = false,
}: PropsWithChildren<{ label?: string; stack?: boolean }>) {
  const c = useSettingsColors();
  const { fontScale } = useWindowDimensions();
  const vertical = stack || fontScale > 1.45;
  return (
    <View style={[styles.row, vertical && styles.stack]}>
      <Text style={{ fontSize: android ? 16 : 17, color: c.text, flexShrink: vertical ? 0 : 1 }}>
        {label}
      </Text>
      {children}
    </View>
  );
}

export function ChoiceLabel({
  label,
  value,
  link = false,
}: {
  label?: string;
  value: string;
  link?: boolean;
}) {
  const c = useSettingsColors();
  const { fontScale } = useWindowDimensions();
  return (
    <Row label={label}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
        <Text
          style={{
            fontSize: android ? 16 : 17,
            flexShrink: 1,
            color: link || android ? c.muted : c.accent,
            textAlign: fontScale > 1.45 ? "left" : "right",
          }}
        >
          {value}
        </Text>
        <Ionicons
          aria-hidden={Platform.OS === "web" || undefined}
          accessible={false}
          importantForAccessibility="no"
          name={link ? "chevron-forward" : android ? "chevron-down" : "chevron-expand"}
          size={17}
          color={c.muted}
        />
      </View>
    </Row>
  );
}

export function LinkItem({
  label,
  value,
  onPress,
  testID,
  accessibilityLabel,
  secondaryLabel,
}: LinkItemProps) {
  const descriptionId = React.useId();
  return (
    <Pressable
      testID={testID}
      {...(Platform.OS === "web" && secondaryLabel
        ? { "aria-describedby": descriptionId }
        : { accessibilityLabel: accessibilityLabel ?? [label, value].join(", ") })}
      accessibilityRole="button"
      onPress={onPress}
      style={feedback}
    >
      <ChoiceLabel label={label} value={value} link />
      {Platform.OS === "web" && secondaryLabel && (
        <Text nativeID={descriptionId} style={{ display: "none" }}>
          {secondaryLabel}
        </Text>
      )}
    </Pressable>
  );
}

export function ToggleRow({
  label,
  testID,
  value,
  onValueChange,
  disabled,
  children,
  focusRef,
}: PropsWithChildren<SwitchItemProps>) {
  const c = useSettingsColors();
  return (
    <Pressable
      ref={focusRef}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={label}
      testID={testID}
      disabled={disabled}
      onPress={() => onValueChange?.(!value)}
      style={feedback}
    >
      <View style={styles.row}>
        <Text
          style={{ color: disabled ? c.muted : c.text, flexShrink: 1, fontSize: android ? 16 : 17 }}
        >
          {label}
        </Text>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
        >
          {children}
        </View>
      </View>
    </Pressable>
  );
}

export function RadioButtonItem({
  label,
  onPress,
  testID,
  disabled,
  selected,
}: RadioButtonItemProps) {
  const c = useSettingsColors();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      style={feedback}
    >
      <Row label={label}>
        {selected && <Ionicons accessible={false} name="checkmark" size={22} color={c.accent} />}
      </Row>
    </Pressable>
  );
}

export function StepperControls({
  label,
  testID,
  value,
  increaseDisabled,
  decreaseDisabled,
  onIncrease,
  onDecrease,
}: StepperItemProps) {
  const c = useSettingsColors();
  const { fontScale } = useWindowDimensions();
  const large = fontScale > 1.13;
  function button(up: boolean) {
    const press = up ? onIncrease : onDecrease;
    const disabled = up ? increaseDisabled : decreaseDisabled;
    return (
      <Repeatable
        accessibilityLabel={(up ? "Increase " : "Decrease ") + (label ?? "value")}
        accessibilityRole="button"
        disabled={disabled}
        onPress={press}
        onLongPress={press}
        onLongPressInterval={press}
        testID={testID && testID + (up ? ".increase" : ".decrease")}
        style={{
          width: large ? 56 : touchSize,
          height: large ? 54 : touchSize,
          alignItems: "center",
          justifyContent: "center",
          opacity: disabled ? 0.35 : 1,
        }}
      >
        <View
          style={{
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.button,
            width: large ? 48 : android ? 48 : 42,
            height: large ? 44 : android ? 48 : 34,
            borderRadius: android ? 24 : 11,
          }}
        >
          <Ionicons
            accessible={false}
            name={up ? "add" : "remove"}
            size={large ? 29 : 21}
            color={c.buttonText}
          />
        </View>
      </Repeatable>
    );
  }
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        ...(large ? { width: "100%", justifyContent: "space-between" } : {}),
      }}
    >
      {button(false)}
      <Text
        testID={testID && testID + ".value"}
        style={{
          textAlign: "center",
          minWidth: 62,
          flexShrink: 1,
          color: c.text,
          fontSize: 16,
          fontVariant: ["tabular-nums"],
        }}
      >
        {value}
      </Text>
      {button(true)}
    </View>
  );
}

export function StepperItem(props: StepperItemProps) {
  const {
    label,
    value,
    testID,
    spokenValue,
    decreaseDisabled,
    increaseDisabled,
    onIncrease,
    onDecrease,
  } = props;
  const { fontScale, width } = useWindowDimensions();
  const [reader, setReader] = useState(false);
  useEffect(() => {
    let current = true;
    const sub = AccessibilityInfo.addEventListener("screenReaderChanged", (enabled) => {
      current = false;
      setReader(enabled);
    });
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
      if (current) setReader(enabled);
    });
    return () => {
      current = false;
      sub.remove();
    };
  }, []);
  // Keep the value and both buttons in the same columns across all phases.
  // Reserve space for the longest label, including Android's larger targets.
  const stack = fontScale > 1.13 || width < (android ? 384 : 375);
  return (
    <View
      testID={testID}
      ref={props.focusRef}
      accessible={reader}
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: spokenValue ?? String(value) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        if (actionName === "increment" && !increaseDisabled) onIncrease?.();
        if (actionName === "decrement" && !decreaseDisabled) onDecrease?.();
      }}
    >
      <View
        accessibilityElementsHidden={reader}
        importantForAccessibility={reader ? "no-hide-descendants" : "auto"}
      >
        <Row label={label} stack={stack}>
          <StepperControls {...props} />
        </Row>
      </View>
    </View>
  );
}

export function ActionRow({
  label,
  onPress,
  testID,
  danger = false,
  add = false,
}: {
  label: string;
  onPress: () => void;
  testID: string;
  danger?: boolean;
  add?: boolean;
}) {
  const c = useSettingsColors();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityRole="button"
      style={feedback}
    >
      <View style={[styles.row, { justifyContent: "flex-start", gap: 6 }]}>
        {add && <Ionicons name="add" size={23} accessible={false} color={c.accent} />}
        <Text style={{ fontSize: 17, flexShrink: 1, color: danger ? c.danger : c.accent }}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export const feedback = ({ pressed }: { pressed: boolean }) => ({ opacity: pressed ? 0.55 : 1 });
const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: gutter,
    paddingVertical: android ? 10 : 7,
    minHeight: android ? 62 : 52,
  },
  stack: { flexDirection: "column", alignItems: "flex-start", gap: 6, paddingVertical: 12 },
});

// Navigation bars have a fixed height even at accessibility sizes. Keep the
// target full size and let content in the scroll view scale without a ceiling.
export function HeaderAction({
  title,
  onPress,
  testID,
}: {
  title: string;
  onPress: () => void;
  testID: string;
}) {
  const c = useSettingsColors();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={(pressed) => [
        feedback(pressed),
        {
          minHeight: touchSize,
          minWidth: touchSize,
          paddingHorizontal: android ? 12 : 5,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 24,
          overflow: "hidden",
        },
      ]}
      android_ripple={{ color: c.stroke }}
    >
      <Text
        maxFontSizeMultiplier={android ? 1.5 : 1.2}
        style={{
          color: c.accent,
          fontSize: android ? 16 : 17,
          fontWeight: android ? "500" : "600",
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
