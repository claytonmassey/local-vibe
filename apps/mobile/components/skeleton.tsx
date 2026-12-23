import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { Animated, Easing, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import { useReduceMotion } from "@/components/motion";

const Sweep = createContext<Animated.AnimatedInterpolation<number> | null>(null);

export function Skeleton({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.timing(progress, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [progress, reduce]);
  const sweep = progress.interpolate({ inputRange: [0, 1], outputRange: [-90, 280] });
  return (
    <Sweep.Provider value={reduce ? null : sweep}>
      <View accessibilityRole="progressbar" accessibilityLabel="Loading" style={style}>{children}</View>
    </Sweep.Provider>
  );
}

export function Bone({ width = "100%", height = 14, radius = 8, style }: { width?: DimensionValue; height?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  const sweep = useContext(Sweep);
  return (
    <View style={[{ width, height, borderRadius: radius, backgroundColor: "#e6dccb", overflow: "hidden" }, style]}>
      {sweep ? <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, width: 70, backgroundColor: "rgba(255,252,246,0.72)", transform: [{ translateX: sweep }] }} /> : null}
    </View>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <View style={{ backgroundColor: "#fbf7f1", borderRadius: 22, padding: 16, gap: 10, borderWidth: 1, borderColor: "rgba(27,42,34,0.12)" }}>{children}</View>;
}

export type SkeletonKind = "home" | "list" | "detail" | "form" | "calendar" | "studio" | "day" | "article" | "events" | "menu";

export function SkeletonScreen({ variant }: { variant: SkeletonKind }) {
  if (variant === "home") {
    return (
      <Skeleton style={{ gap: 16 }}>
        <View style={{ gap: 8 }}>
          <Bone width={92} height={10} />
          <Bone width={180} height={28} radius={10} />
          <Bone width={140} height={12} />
        </View>
        <Card>
          <Bone width={64} height={10} />
          <Bone width="72%" height={26} radius={10} />
          <Bone height={12} />
          <Bone height={12} width="86%" />
          <Bone width={108} height={32} radius={16} />
        </Card>
        <Card>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Bone width={48} height={36} radius={10} />
            <Bone width={48} height={36} radius={10} />
            <Bone width={48} height={36} radius={10} />
          </View>
        </Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          {Array.from({ length: 7 }, (_, index) => <Bone key={index} width={32} height={48} radius={14} />)}
        </View>
        <Card>
          <Bone width="46%" height={16} />
          <Bone height={12} />
          <Bone width="70%" height={12} />
        </Card>
      </Skeleton>
    );
  }
  if (variant === "list") {
    return (
      <Skeleton style={{ gap: 16 }}>
        <Bone height={48} radius={14} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Bone width={72} height={34} radius={17} />
          <Bone width={108} height={34} radius={17} />
          <Bone width={84} height={34} radius={17} />
        </View>
        {Array.from({ length: 4 }, (_, index) => (
          <Card key={index}>
            <Bone width="68%" height={22} radius={8} />
            <Bone width="42%" height={12} />
            <Bone height={12} />
            <Bone width={86} height={22} radius={11} />
          </Card>
        ))}
      </Skeleton>
    );
  }
  if (variant === "detail") {
    return (
      <Skeleton style={{ gap: 16 }}>
        <Bone height={168} radius={18} />
        <Bone width="74%" height={28} radius={10} />
        <Bone width={96} height={22} radius={11} />
        <Bone height={12} />
        <Bone height={12} />
        <Bone width="80%" height={12} />
        <Card>
          <Bone width="40%" height={16} />
          <Bone height={12} />
          <Bone width="88%" height={12} />
        </Card>
      </Skeleton>
    );
  }
  if (variant === "form") {
    return (
      <Skeleton style={{ gap: 18, paddingTop: 24 }}>
        <View style={{ alignItems: "center", gap: 10 }}>
          <Bone width={72} height={72} radius={20} />
          <Bone width={140} height={24} radius={8} />
          <Bone width={200} height={12} />
        </View>
        <Card>
          <Bone width={88} height={10} />
          <Bone width={160} height={26} radius={8} />
          <Bone height={48} radius={14} />
          <Bone height={48} radius={14} />
          <Bone height={48} radius={16} />
        </Card>
      </Skeleton>
    );
  }
  if (variant === "calendar") {
    return (
      <Skeleton style={{ gap: 10 }}>
        {Array.from({ length: 6 }, (_, row) => (
          <View key={row} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {Array.from({ length: 7 }, (_, column) => <Bone key={column} width={36} height={36} radius={10} />)}
          </View>
        ))}
      </Skeleton>
    );
  }
  if (variant === "studio") {
    return (
      <Skeleton style={{ gap: 16 }}>
        <View style={{ gap: 8 }}>
          <Bone width={110} height={10} />
          <Bone width={190} height={28} radius={10} />
          <Bone height={12} />
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Bone width={96} height={34} radius={17} />
          <Bone width={120} height={34} radius={17} />
          <Bone width={88} height={34} radius={17} />
        </View>
        <Bone height={96} radius={14} />
        <Bone height={50} radius={16} />
        <Card>
          <Bone width={64} height={10} />
          <Bone height={120} radius={14} />
        </Card>
      </Skeleton>
    );
  }
  if (variant === "day") {
    return (
      <Skeleton style={{ gap: 16 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Bone height={44} radius={22} /></View>
          <View style={{ flex: 1 }}><Bone height={44} radius={22} /></View>
        </View>
        <Bone width={150} height={28} radius={10} />
        <Bone height={12} width="80%" />
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={index}>
            <Bone width="36%" height={12} />
            <Bone width="70%" height={22} radius={8} />
            <Bone height={12} />
          </Card>
        ))}
      </Skeleton>
    );
  }
  if (variant === "article") {
    return (
      <Skeleton style={{ gap: 12 }}>
        <Bone width={88} height={10} />
        <Bone width="78%" height={28} radius={10} />
        <Bone height={12} />
        <Bone height={12} width="92%" />
        <Bone height={12} width="70%" />
        <Card>
          <Bone width="46%" height={18} />
          <Bone height={12} />
          <Bone height={12} />
          <Bone width="84%" height={12} />
        </Card>
      </Skeleton>
    );
  }
  if (variant === "events") {
    return (
      <Skeleton style={{ gap: 16 }}>
        <View style={{ gap: 8 }}>
          <Bone width={70} height={10} />
          <Bone width={210} height={28} radius={10} />
          <Bone height={12} />
        </View>
        <Bone height={46} radius={23} />
        {Array.from({ length: 3 }, (_, index) => (
          <View key={index} style={{ flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: "#fbf7f1", borderRadius: 18, padding: 12 }}>
            <Bone width={64} height={64} radius={14} />
            <View style={{ flex: 1, gap: 8 }}>
              <Bone width="74%" height={16} />
              <Bone width="48%" height={12} />
            </View>
          </View>
        ))}
      </Skeleton>
    );
  }
  return (
    <Skeleton style={{ gap: 16 }}>
      <View style={{ gap: 8 }}>
        <Bone width={80} height={10} />
        <Bone width={160} height={28} radius={10} />
        <Bone width={180} height={12} />
      </View>
      <Card>
        {Array.from({ length: 4 }, (_, index) => <Bone key={index} height={18} width={index === 3 ? "60%" : "82%"} />)}
      </Card>
      <Card>
        <Bone height={18} width="70%" />
        <Bone height={18} width="54%" />
      </Card>
    </Skeleton>
  );
}
