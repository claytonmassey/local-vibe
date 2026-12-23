import { useEffect, useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Redirect, Tabs } from "expo-router";
import { Animated, Easing, Pressable, View } from "react-native";
import { colors } from "@/components/ui";
import { useReduceMotion } from "@/components/motion";
import { useSession } from "@/lib/session";

type IconName = keyof typeof Ionicons.glyphMap;

const tabs: Record<string, { on: IconName; off: IconName }> = {
  index: { on: "home", off: "home-outline" },
  calendar: { on: "calendar", off: "calendar-outline" },
  events: { on: "location", off: "location-outline" },
  studio: { on: "create", off: "create-outline" },
  groups: { on: "people", off: "people-outline" },
  more: { on: "ellipsis-horizontal-circle", off: "ellipsis-horizontal" },
};

type BarProps = {
  state: { index: number; routes: { key: string; name: string }[] };
  descriptors: Record<string, { options: { title?: string } }>;
  insets: { bottom: number };
  onPress: (key: string, focused: boolean) => void;
  onLongPress: (key: string) => void;
};

function TabItem({ label, index, position, focused, icons, onPress, onLongPress }: { label: string; index: number; position: Animated.Value; focused: boolean; icons: { on: IconName; off: IconName }; onPress: () => void; onLongPress: () => void }) {
  const active = position.interpolate({ inputRange: [index - 1, index, index + 1], outputRange: [0, 1, 0], extrapolate: "clamp" });
  const inactive = position.interpolate({ inputRange: [index - 1, index, index + 1], outputRange: [1, 0, 1], extrapolate: "clamp" });
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={{ flex: 1, alignItems: "center", justifyContent: "center", height: 44 }}
    >
      <View style={{ width: 24, height: 24 }}>
        <Animated.View style={{ position: "absolute", opacity: inactive }}>
          <Ionicons name={icons.off} size={24} color={colors.muted} />
        </Animated.View>
        <Animated.View style={{ position: "absolute", opacity: active }}>
          <Ionicons name={icons.on} size={24} color={colors.forest} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

function TabBar({ state, descriptors, insets, onPress, onLongPress }: BarProps) {
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const position = useRef(new Animated.Value(state.index)).current;
  useEffect(() => {
    if (reduce) {
      position.setValue(state.index);
      return;
    }
    Animated.timing(position, { toValue: state.index, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [position, reduce, state.index]);

  const count = Math.max(state.routes.length, 1);
  const slot = width / count;
  const travel = position.interpolate({
    inputRange: [0, Math.max(count - 1, 1)],
    outputRange: [0, slot * Math.max(count - 1, 1)],
  });

  return (
    <View style={{ backgroundColor: colors.cream, paddingHorizontal: 16, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 12) }}>
      <View
        style={{
          backgroundColor: colors.paper,
          borderRadius: 26,
          borderWidth: 1,
          borderColor: colors.line,
          padding: 4,
          shadowColor: "#1b2a22",
          shadowOpacity: 0.06,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 4,
        }}
      >
      <View
        accessibilityRole="tablist"
        onLayout={(event) => {
          const next = event.nativeEvent.layout.width;
          if (next !== width) setWidth(next);
        }}
        style={{ flexDirection: "row", alignItems: "center", height: 44 }}
      >
        {slot > 0 ? (
          <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: slot, height: 44, transform: [{ translateX: travel }] }}>
            <View style={{ flex: 1, marginHorizontal: 2, borderRadius: 16, backgroundColor: "#e4efe7" }} />
          </Animated.View>
        ) : null}
        {state.routes.map((route, index) => {
          const label = descriptors[route.key]?.options.title ?? route.name;
          return (
            <TabItem
              key={route.key}
              label={label}
              index={index}
              position={position}
              focused={state.index === index}
              icons={tabs[route.name] ?? tabs.more}
              onPress={() => onPress(route.key, state.index === index)}
              onLongPress={() => onLongPress(route.key)}
            />
          );
        })}
      </View>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { ready, me } = useSession();
  const reduce = useReduceMotion();
  if (!ready) return null;
  if (!me) return <Redirect href="/" />;
  const staff = me.user.role === "publisher" || me.user.role === "admin" || me.user.role === "super_admin";
  if (!me.business && !staff) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: reduce ? "none" : "fade",
        transitionSpec: reduce ? undefined : { animation: "timing", config: { duration: 180, easing: Easing.out(Easing.cubic) } },
        sceneStyleInterpolator: reduce ? undefined : ({ current }) => ({
          sceneStyle: {
            opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
          },
        }),
      }}
      tabBar={(props) => (
        <TabBar
          state={props.state}
          descriptors={props.descriptors}
          insets={props.insets}
          onPress={(key, focused) => {
            const event = props.emitter.emit({ type: "tabPress", target: key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) props.navigateToTab(key);
          }}
          onLongPress={(key) => props.emitter.emit({ type: "tabLongPress", target: key })}
        />
      )}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="calendar" options={{ title: "Calendar" }} />
      <Tabs.Screen name="events" options={{ title: "Events" }} />
      <Tabs.Screen name="studio" options={{ title: "Studio" }} />
      <Tabs.Screen name="groups" options={{ title: "Groups" }} />
      <Tabs.Screen name="more" options={{ title: "More" }} />
    </Tabs>
  );
}
