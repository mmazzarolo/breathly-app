import { AlertDialog, Host, Text, TextButton, useMaterialColors } from "@expo/ui/jetpack-compose";
import React, { useState } from "react";
import { useColorScheme } from "@breathly/design/theme";
import type { Confirmation } from "./confirmation";

export function useConfirmation() {
  const [prompt, ask] = useState<Confirmation | null>(null);
  const colorScheme = useColorScheme();
  const colors = useMaterialColors({ colorScheme });
  const close = () => ask(null);
  const dialog = prompt && (
    <Host colorScheme={colorScheme} style={{ position: "absolute", width: 1, height: 1 }}>
      <AlertDialog onDismissRequest={close}>
        <AlertDialog.Title>
          <Text>{prompt.title}</Text>
        </AlertDialog.Title>
        {prompt.detail && (
          <AlertDialog.Text>
            <Text>{prompt.detail}</Text>
          </AlertDialog.Text>
        )}
        <AlertDialog.DismissButton>
          <TextButton onClick={close}>
            <Text>{prompt.cancel}</Text>
          </TextButton>
        </AlertDialog.DismissButton>
        <AlertDialog.ConfirmButton>
          <TextButton
            onClick={() => {
              close();
              prompt.onConfirm();
            }}
          >
            <Text color={colors.error}>{prompt.accept}</Text>
          </TextButton>
        </AlertDialog.ConfirmButton>
      </AlertDialog>
    </Host>
  );
  return { ask, dialog };
}
