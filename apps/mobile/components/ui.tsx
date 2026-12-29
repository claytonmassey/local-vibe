import { ReactNode, useEffect, useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, TextInput, View, type ScrollViewProps, type TextInputProps } from "react-native";
import { Appear, Flow, Tap, usePressScale, useReduceMotion } from "@/components/motion";
import { KeyboardAvoid, KeyboardScrollView, keyboardInputProps, useKeyboardHeight, useScrollFocusedIntoView } from "@/components/keyboard";
import { SkeletonScreen, type SkeletonKind } from "@/components/skeleton";

export { SkeletonScreen };
export type { SkeletonKind };

export { Appear, Flow, Tap };

export function PageScroll({ children, replayKey, contentContainerStyle, ...props }: ScrollViewProps & { replayKey?: string | number }) {
  const keyboardHeight = useKeyboardHeight();
  return (
    <KeyboardAvoid>
      <KeyboardScrollView
        {...props}
        style={[{ flex: 1 }, props.style]}
        keyboardShouldPersistTaps={props.keyboardShouldPersistTaps ?? "handled"}
        keyboardDismissMode={props.keyboardDismissMode ?? "interactive"}
        automaticallyAdjustKeyboardInsets={false}
        contentContainerStyle={[page, contentContainerStyle, keyboardHeight ? { paddingBottom: 48 } : null]}
      >
        <Flow replayKey={replayKey}>{children}</Flow>
      </KeyboardScrollView>
    </KeyboardAvoid>
  );
}

export const serif = Platform.select({ ios: "System", android: "sans-serif", default: "System" });

export const page = {
  paddingHorizontal: 20,
  paddingTop: 8,
  paddingBottom: 36,
  gap: 18,
} as const;

export const colors = {
  cream: "#ffffff",
  paper: "#ffffff",
  ink: "#111111",
  forest: "#111111",
  forestDeep: "#000000",
  muted: "#737373",
  line: "rgba(17,17,17,0.1)",
  gold: "#525252",
  clay: "#b42318",
  olive: "#525252",
  wash: "#f4f4f5",
  blue: "#1877F2",
};

export function Screen({ children }: { children: ReactNode }) {
  return <View style={styles.screen}>{children}</View>;
}

export function Title({ kicker, children }: { kicker?: string; children: string }) {
  return (
    <View style={styles.titleBlock}>
      {kicker ? <Text style={styles.kicker}>{kicker}</Text> : null}
      <Text style={styles.title}>{children}</Text>
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function Button({ label, onPress, kind = "primary", disabled }: { label: string; onPress: () => void; kind?: "primary" | "ghost"; disabled?: boolean }) {
  const { scale, onPressIn, onPressOut } = usePressScale();
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} onPressIn={disabled ? undefined : onPressIn} onPressOut={disabled ? undefined : onPressOut} style={{ alignSelf: "stretch" }}>
      <Animated.View style={[styles.button, kind === "ghost" && styles.ghost, disabled && styles.disabled, { transform: [{ scale }] }]}>
        <Text style={[styles.buttonText, kind === "ghost" && { color: colors.forest }]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function Field({ label, style, reveal, secureTextEntry, ...props }: TextInputProps & { label?: string; reveal?: boolean }) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const concealed = reveal ? hidden : secureTextEntry;
  const scrollIntoView = useScrollFocusedIntoView();
  return (
    <View style={styles.fieldWrap}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View>
        <TextInput
          placeholderTextColor={colors.muted}
          {...keyboardInputProps}
          {...props}
          secureTextEntry={concealed}
          returnKeyType={props.returnKeyType ?? (props.multiline ? "default" : "done")}
          blurOnSubmit={props.blurOnSubmit ?? !props.multiline}
          onFocus={(event) => {
            setFocused(true);
            scrollIntoView(event);
            props.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            props.onBlur?.(event);
          }}
          style={[styles.field, props.multiline && styles.fieldMulti, focused && styles.fieldFocus, reveal && styles.fieldReveal, style]}
        />
        {reveal ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? "Show password" : "Hide password"}
            hitSlop={8}
            onPress={() => setHidden((value) => !value)}
            style={styles.reveal}
          >
            <Ionicons name={hidden ? "eye-outline" : "eye-off-outline"} size={20} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function Chip({ label, selected, onPress, disabled }: { label: string; selected?: boolean; onPress: () => void; disabled?: boolean }) {
  const reduce = useReduceMotion();
  const { scale: press, onPressIn, onPressOut } = usePressScale(0.96);
  const pop = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!selected || reduce) return;
    pop.setValue(0.94);
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 6 }).start();
  }, [pop, reduce, selected]);
  const scale = Animated.multiply(pop, press);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!selected, disabled: !!disabled }} disabled={disabled} onPress={onPress} onPressIn={disabled ? undefined : onPressIn} onPressOut={disabled ? undefined : onPressOut}>
      <Animated.View style={[styles.chip, selected && styles.chipOn, disabled && styles.disabled, { transform: [{ scale }] }]}>
        <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void }) {
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  const progress = useRef(new Animated.Value(index)).current;
  const placed = useRef(false);
  useEffect(() => {
    if (!placed.current || reduce) {
      progress.setValue(index);
      placed.current = true;
      return;
    }
    Animated.timing(progress, { toValue: index, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [index, progress, reduce]);
  const segment = width > 0 ? (width - 8) / options.length : 0;
  const translateX = progress.interpolate({
    inputRange: [0, Math.max(options.length - 1, 1)],
    outputRange: [0, segment * Math.max(options.length - 1, 1)],
  });
  return (
    <View
      accessibilityRole="tablist"
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width;
        if (next !== width) setWidth(next);
      }}
      style={styles.segment}
    >
      {segment > 0 ? <Animated.View pointerEvents="none" style={[styles.segmentThumb, { width: segment, transform: [{ translateX }] }]} /> : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable key={option.value} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => onChange(option.value)} style={styles.segmentItem}>
            <Text style={[styles.segmentText, selected && styles.segmentTextOn]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function goBack(fallback: Href = "/(tabs)") {
  if (router.canDismiss()) {
    router.dismiss();
    return;
  }
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(fallback);
}

export function BackLink({ label = "Back", fallback = "/(tabs)", onPress }: { label?: string; fallback?: Href; onPress?: () => void }) {
  const { scale, onPressIn, onPressOut } = usePressScale(0.96);
  return (
    <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress ?? (() => goBack(fallback))} onPressIn={onPressIn} onPressOut={onPressOut} style={styles.back}>
      <Animated.View style={{ flexDirection: "row", alignItems: "center", transform: [{ scale }] }}>
        <Ionicons name="chevron-back" size={18} color={colors.forest} />
        <Text style={styles.backText}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function Menu({ children }: { children: ReactNode }) {
  return <View style={styles.menu}>{children}</View>;
}

export function MenuRow({ label, detail, onPress, last, destructive }: { label: string; detail?: string; onPress?: () => void; last?: boolean; destructive?: boolean }) {
  const reduce = useReduceMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onPressIn={() => {
        if (!reduce) Animated.timing(opacity, { toValue: 0.55, duration: 80, useNativeDriver: true }).start();
      }}
      onPressOut={() => {
        if (!reduce) Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
      }}
      style={[styles.menuRow, !last && styles.menuRule]}
    >
      <Animated.View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, opacity }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.menuLabel, destructive && { color: colors.clay }]}>{label}</Text>
          {detail ? <Text style={styles.menuDetail}>{detail}</Text> : null}
        </View>
        {onPress && !destructive ? <Ionicons name="chevron-forward" size={16} color={colors.muted} /> : null}
      </Animated.View>
    </Pressable>
  );
}

export function CheckRow({ label, checked, disabled, onPress }: { label: string; checked: boolean; disabled?: boolean; onPress: () => void }) {
  const reduce = useReduceMotion();
  const pop = useRef(new Animated.Value(checked ? 1 : 0)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      pop.setValue(checked ? 1 : 0);
      return;
    }
    if (reduce) {
      pop.setValue(checked ? 1 : 0);
      return;
    }
    Animated.spring(pop, { toValue: checked ? 1 : 0, useNativeDriver: true, speed: 20, bounciness: checked ? 7 : 0 }).start();
  }, [checked, pop, reduce]);
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked, disabled: !!disabled }} disabled={disabled} onPress={onPress} style={[styles.checkRow, disabled && styles.disabled]}>
      <View style={[styles.box, checked && styles.boxOn]}>
        <Animated.View style={{ opacity: pop, transform: [{ scale: pop }] }}>
          <Ionicons name="checkmark" size={14} color="#ffffff" />
        </Animated.View>
      </View>
      <Text style={styles.menuLabel}>{label}</Text>
    </Pressable>
  );
}

export function Pill({ label, tone, inverted = false }: { label: string; tone: string; inverted?: boolean }) {
  const background = inverted ? "rgba(255,255,255,0.14)" : tone === "confirmed_allowed" ? "#f4f4f5" : tone === "restricted" ? "#f4f4f5" : tone === "not_allowed" ? "#f4f4f5" : "#f4f4f5";
  const color = inverted ? "#ffffff" : tone === "confirmed_allowed" ? "#111111" : tone === "restricted" ? "#404040" : tone === "not_allowed" ? "#404040" : "#525252";
  return (
    <View style={[styles.pill, { backgroundColor: background }]}>
      <Text style={{ color, fontWeight: "700", fontSize: 12 }}>{label}</Text>
    </View>
  );
}

export function Status({ loading, error, onRetry, skeleton = "list" }: { loading?: boolean; error?: string | null; onRetry?: () => void; skeleton?: SkeletonKind }) {
  if (loading) return <SkeletonScreen variant={skeleton} />;
  if (error) {
    return (
      <View style={styles.status}>
        <Text style={styles.error}>{error}</Text>
        {onRetry ? <Button label="Try again" kind="ghost" onPress={onRetry} /> : null}
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cream },
  kicker: { color: colors.olive, letterSpacing: 1.4, fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  titleBlock: { gap: 4 },
  title: { fontSize: 32, lineHeight: 36, color: colors.ink, letterSpacing: -0.6, fontWeight: "700" },
  card: {
    backgroundColor: colors.paper,
    borderRadius: 22,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    gap: 10,
  },
  button: { minHeight: 50, borderRadius: 16, backgroundColor: colors.forest, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  ghost: { backgroundColor: colors.paper, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  disabled: { opacity: 0.45 },
  buttonText: { color: "#ffffff", fontWeight: "700", fontSize: 16 },
  fieldWrap: { gap: 6 },
  fieldLabel: { color: colors.ink, fontSize: 13, fontWeight: "700" },
  field: {
    backgroundColor: colors.paper,
    borderRadius: 14,
    minHeight: 50,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    color: colors.ink,
    fontSize: 16,
  },
  fieldMulti: { minHeight: 96, paddingTop: 12, textAlignVertical: "top" },
  fieldFocus: { borderColor: colors.forest, borderWidth: 1.5 },
  fieldReveal: { paddingRight: 46 },
  reveal: { position: "absolute", right: 8, top: 0, bottom: 0, width: 36, alignItems: "center", justifyContent: "center" },
  chip: {
    paddingHorizontal: 14,
    minHeight: 38,
    justifyContent: "center",
    borderRadius: 999,
    backgroundColor: colors.paper,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  chipOn: { backgroundColor: colors.forest, borderColor: colors.forest },
  chipText: { color: colors.ink, fontWeight: "600", fontSize: 14 },
  chipTextOn: { color: "#ffffff" },
  segment: { flexDirection: "row", backgroundColor: "#f4f4f5", borderRadius: 999, padding: 4 },
  segmentThumb: { position: "absolute", top: 4, bottom: 4, left: 4, borderRadius: 999, backgroundColor: colors.forest },
  segmentItem: { flex: 1, minHeight: 42, alignItems: "center", justifyContent: "center" },
  segmentText: { color: colors.ink, fontWeight: "700", fontSize: 14, textAlign: "center" },
  segmentTextOn: { color: "#ffffff" },
  back: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", minHeight: 32, marginLeft: -6 },
  backText: { color: colors.forest, fontWeight: "600", fontSize: 16 },
  menu: { backgroundColor: colors.paper, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, overflow: "hidden" },
  menuRow: { minHeight: 54, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 10 },
  menuRule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  menuLabel: { color: colors.ink, fontSize: 16, fontWeight: "600" },
  menuDetail: { color: colors.muted, fontSize: 13 },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: colors.forest, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper },
  boxOn: { backgroundColor: colors.forest },
  pill: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  status: { paddingVertical: 24, gap: 8 },
  muted: { color: colors.muted },
  error: { color: colors.clay, lineHeight: 20 },
});
