import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Image, View } from "react-native";
import { useReduceMotion } from "@/components/motion";

const DAY_IMAGES = [
  require("../assets/days/0.jpg"),
  require("../assets/days/1.jpg"),
  require("../assets/days/2.jpg"),
  require("../assets/days/3.jpg"),
  require("../assets/days/4.jpg"),
  require("../assets/days/5.jpg"),
  require("../assets/days/6.jpg"),
];

export function DayArt({ weekday, size = 88, compact = false, fill = false }: { weekday: number; size?: number; inverted?: boolean; compact?: boolean; fill?: boolean }) {
  const reduce = useReduceMotion();
  const float = useRef(new Animated.Value(0)).current;
  const radius = compact ? 10 : fill ? 0 : 18;
  const inset = compact ? 3 : 0;
  const art = size - inset * 2;
  const zoom = fill ? 1.12 : 1;
  const [fillHeight, setFillHeight] = useState(size);

  useEffect(() => {
    if (reduce || compact || fill) {
      float.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [compact, fill, float, reduce]);

  if (fill) {
    return (
      <View
        onLayout={(event) => setFillHeight(event.nativeEvent.layout.height)}
        style={{ width: size, alignSelf: "stretch", minHeight: size, overflow: "hidden", backgroundColor: "#f7f1e6", alignItems: "center", justifyContent: "center" }}
      >
        <Image
          source={DAY_IMAGES[weekday] ?? DAY_IMAGES[3]}
          style={{ width: size, height: fillHeight, transform: [{ scale: zoom }] }}
          resizeMode="contain"
        />
      </View>
    );
  }

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: "hidden",
        backgroundColor: fill ? "#f7f1e6" : "#ffffff",
        alignItems: "center",
        justifyContent: "center",
        transform: [
          { translateY: compact || fill ? 0 : float.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
          { scale: compact || fill ? 1 : float.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) },
        ],
      }}
    >
      <Image
        source={DAY_IMAGES[weekday] ?? DAY_IMAGES[3]}
        style={{ width: art, height: art, transform: [{ scale: zoom }] }}
        resizeMode="contain"
      />
    </Animated.View>
  );
}
