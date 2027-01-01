import type React from "react";
import type { PropsWithChildren } from "react";
import type { View } from "react-native";

export interface SectionProps {
  label: string;
  // Web only. iOS and Android ignore it — they draw their own section separators. The name
  // carries the platform because a TypeScript contract cannot make the other two obey it.
  hideBottomBorderWeb?: boolean;
}

interface CommonItemProps {
  label?: string;
  secondaryLabel?: string;
  focusRef?: React.Ref<View>;
  testID?: string;
  accessibilityLabel?: string;
}

export interface LinkItemProps extends CommonItemProps {
  value: string;
  onPress: () => unknown;
}

export interface PickerItemProps extends CommonItemProps {
  value: string;
  options: { label: string; value: string }[];
  actionOnly?: boolean;
  onValueChange: (value: string) => unknown;
}

export interface SwitchItemProps extends CommonItemProps {
  disabled?: boolean;
  value: boolean;
  onValueChange?: (newValue: boolean) => void;
}

export interface StepperItemProps extends CommonItemProps {
  value?: number | string;
  increaseDisabled?: boolean;
  decreaseDisabled?: boolean;
  onIncrease?: () => unknown;
  onDecrease?: () => unknown;
  fractionDigits?: number;
  spokenValue?: string;
}

export interface HeaderProps {
  title: string;
  onBack: () => void;
  action?: React.ReactNode;
}

export interface RadioButtonItemProps extends CommonItemProps {
  selected?: boolean;
  onPress?: () => void;
  disabled?: boolean;
}

// The contract each platform implementation has to satisfy. Annotating the exported
// `SettingsUI` object with this in every implementation is what makes the compiler compare
// them; the declaration alone never did, which is how three of them drifted apart.
export interface SettingsUIModule {
  Section: React.FC<PropsWithChildren<SectionProps>>;
  Header: React.FC<HeaderProps>;
  LinkItem: React.FC<LinkItemProps>;
  PickerItem: React.FC<PickerItemProps>;
  SwitchItem: React.FC<SwitchItemProps>;
  StepperItem: React.FC<StepperItemProps>;
  RadioButtonItem: React.FC<RadioButtonItemProps>;
}
