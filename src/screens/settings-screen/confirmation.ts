import { Alert, Platform } from "react-native";

export type Confirmation = {
  title: string;
  detail?: string;
  cancel: string;
  accept: string;
  onConfirm: () => void;
};

export function useConfirmation() {
  function ask({ title, detail, cancel, accept, onConfirm }: Confirmation) {
    if (Platform.OS === "web") {
      if (window.confirm([title, detail].filter(Boolean).join(" "))) onConfirm();
      return;
    }
    Alert.alert(title, detail, [
      { text: cancel, style: "cancel" },
      { text: accept, style: "destructive", onPress: onConfirm },
    ]);
  }
  return { ask, dialog: null };
}
