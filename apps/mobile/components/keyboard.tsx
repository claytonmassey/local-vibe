import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  findNodeHandle,
  InputAccessoryView,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type KeyboardEvent,
  type ScrollViewProps,
  type TextInputProps,
} from "react-native";

export const KEYBOARD_DONE_ID = "posternia-keyboard-done";

export const keyboardInputProps = Platform.OS === "ios" ? { inputAccessoryViewID: KEYBOARD_DONE_ID } : {};

type FocusEvent = Parameters<NonNullable<TextInputProps["onFocus"]>>[0];

type KeyboardScrollHandle = {
  scrollResponderScrollNativeHandleToKeyboard?: (nodeHandle: number, additionalOffset?: number, preventNegativeScrollOffset?: boolean) => void;
};

const KeyboardScrollContext = createContext<RefObject<KeyboardScrollHandle | null> | null>(null);

function keyboardOverlap(event: KeyboardEvent) {
  return Math.max(0, event.endCoordinates.height);
}

export function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (event) => {
      setHeight(keyboardOverlap(event));
    });
    const change = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillChangeFrame" : "keyboardDidShow", (event) => {
      setHeight(keyboardOverlap(event));
    });
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => {
      setHeight(0);
    });
    return () => {
      show.remove();
      change.remove();
      hide.remove();
    };
  }, []);
  return height;
}

export function useScrollFocusedIntoView() {
  const scrollRef = useContext(KeyboardScrollContext);
  return (event: FocusEvent) => {
    const handle = findNodeHandle(event.target as never);
    const scroll = scrollRef?.current;
    if (!handle || !scroll?.scrollResponderScrollNativeHandleToKeyboard) return;
    const lift = () => {
      scroll.scrollResponderScrollNativeHandleToKeyboard?.(handle, 96, true);
    };
    requestAnimationFrame(lift);
    setTimeout(lift, 280);
  };
}

export function KeyboardDoneBar() {
  if (Platform.OS !== "ios") return null;
  return (
    <InputAccessoryView nativeID={KEYBOARD_DONE_ID}>
      <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10, backgroundColor: "#f4f4f5", borderTopWidth: 1, borderTopColor: "rgba(17,17,17,0.1)" }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Done" onPress={Keyboard.dismiss} hitSlop={8} style={{ minHeight: 32, justifyContent: "center" }}>
          <Text style={{ color: "#1877F2", fontWeight: "700", fontSize: 17 }}>Done</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

export function KeyboardAvoid({ children, offset = 0 }: { children: ReactNode; offset?: number }) {
  const keyboardHeight = useKeyboardHeight();
  const pad = keyboardHeight > 0 ? keyboardHeight + offset : 0;
  return (
    <View style={{ flex: 1, paddingBottom: pad }}>
      {children}
      <KeyboardDoneBar />
    </View>
  );
}

export function KeyboardScrollView({ children, ...props }: ScrollViewProps) {
  const ref = useRef<KeyboardScrollHandle | null>(null);
  return (
    <KeyboardScrollContext.Provider value={ref}>
      <ScrollView
        ref={ref as never}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets={false}
        {...props}
      >
        {children}
      </ScrollView>
    </KeyboardScrollContext.Provider>
  );
}
