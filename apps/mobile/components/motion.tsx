import { Children, Fragment, isValidElement, ReactNode, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";

export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setReduce(value);
    }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduce;
}

export function usePressScale(to = 0.97) {
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  function onPressIn() {
    if (reduce) return;
    Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 50, bounciness: 0 }).start();
  }
  function onPressOut() {
    if (reduce) return;
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 40, bounciness: 5 }).start();
  }
  return { scale, onPressIn, onPressOut };
}

export function Appear({ children, replayKey = 0, initial = true, fade = true, style }: { children: ReactNode; replayKey?: string | number; initial?: boolean; fade?: boolean; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const opacity = useRef(new Animated.Value(initial && fade ? 0 : 1)).current;
  const translate = useRef(new Animated.Value(initial ? 8 : 0)).current;
  const skip = useRef(!initial);

  useEffect(() => {
    if (reduce) {
      opacity.setValue(1);
      translate.setValue(0);
      return;
    }
    if (skip.current) {
      skip.current = false;
      return;
    }
    opacity.setValue(fade ? 0 : 1);
    translate.setValue(8);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(translate, { toValue: 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [fade, opacity, reduce, replayKey, translate]);

  if (reduce) return <View style={style}>{children}</View>;
  return <Animated.View style={[style, { opacity, transform: [{ translateY: translate }] }]}>{children}</Animated.View>;
}

export function Flow({ children, replayKey = 0, style }: { children: ReactNode; replayKey?: string | number; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const items = flattenFlow(children);
  return (
    <View style={[{ gap: 18, width: "100%" }, style]}>
      {items.map((child, index) => {
        const identity = isValidElement(child) && child.key != null ? String(child.key) : `slot-${index}`;
        return (
          <FlowItem key={`${replayKey}:${identity}`} index={index} reduce={reduce}>
            {child}
          </FlowItem>
        );
      })}
    </View>
  );
}

function flattenFlow(children: ReactNode): ReactNode[] {
  const items: ReactNode[] = [];
  Children.forEach(children, (child) => {
    if (child == null || typeof child === "boolean") return;
    if (isValidElement(child) && child.type === Fragment) {
      items.push(...flattenFlow((child.props as { children?: ReactNode }).children));
      return;
    }
    items.push(child);
  });
  return items;
}

function FlowItem({ index, reduce, children }: { index: number; reduce: boolean; children: ReactNode }) {
  const opacity = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const translate = useRef(new Animated.Value(reduce ? 0 : 16)).current;
  useEffect(() => {
    if (reduce) {
      opacity.setValue(1);
      translate.setValue(0);
      return;
    }
    const delay = Math.min(index, 8) * 52;
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 380, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(translate, { toValue: 0, duration: 420, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [index, opacity, reduce, translate]);
  if (reduce) return <View>{children}</View>;
  return <Animated.View style={{ opacity, transform: [{ translateY: translate }] }}>{children}</Animated.View>;
}

export function Tap({ children, style, grow, disabled, onPressIn, onPressOut, ...props }: Omit<PressableProps, "style" | "children"> & { children: ReactNode; style?: StyleProp<ViewStyle>; grow?: boolean }) {
  const { scale, onPressIn: pressIn, onPressOut: pressOut } = usePressScale();
  return (
    <Pressable
      {...props}
      disabled={disabled}
      onPressIn={(event) => {
        if (!disabled) pressIn();
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        if (!disabled) pressOut();
        onPressOut?.(event);
      }}
      style={grow ? { flex: 1 } : { alignSelf: "stretch" }}
    >
      <Animated.View style={[style, grow && { flex: 1 }, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}
