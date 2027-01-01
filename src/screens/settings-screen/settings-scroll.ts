import { useCallback, useRef } from "react";
import { AccessibilityInfo, Platform, type ScrollView, type View } from "react-native";

// Don't move a visible row under the header just to give it accessibility focus.
export function useSettingsScroll() {
  const container = useRef<View>(null);
  const scroll = useRef<ScrollView>(null);
  const content = useRef<View>(null);
  const reveal = useCallback((target: View | null) => {
    const viewport = scroll.current,
      sheet = content.current;
    if (!target || !sheet || !viewport) return;
    if (Platform.OS === "web") {
      target.focus();
      return;
    }
    container.current?.measureInWindow((_x, top, _width, height) => {
      target.measureInWindow((_left, y, _w, rowHeight) => {
        if (scroll.current !== viewport || content.current !== sheet) return;
        const focus = () => AccessibilityInfo.sendAccessibilityEvent(target, "focus");
        const inset = Platform.OS === "ios" ? 64 : 84;
        if (y >= top + inset && y + rowHeight <= top + height) {
          focus();
          return;
        }
        target.measureLayout(sheet, (_x, offset) => {
          viewport.scrollTo({ y: Math.max(0, offset - 110), animated: false });
          focus();
        });
      });
    });
  }, []);
  return { scroll, content, reveal, container };
}
