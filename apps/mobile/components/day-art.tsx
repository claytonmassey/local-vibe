import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Image, View } from "react-native";
import { useReduceMotion } from "@/components/motion";

const DAY_STILLS = [
  require("../assets/days/0.jpg"),
  require("../assets/days/1.jpg"),
  require("../assets/days/2.jpg"),
  require("../assets/days/3.jpg"),
  require("../assets/days/4.jpg"),
  require("../assets/days/5.jpg"),
  require("../assets/days/6.jpg"),
];

const DAY_CLIPS = [
  require("../assets/days/0.gif"),
  require("../assets/days/1.gif"),
  require("../assets/days/2.gif"),
  require("../assets/days/3.gif"),
  require("../assets/days/4.gif"),
  require("../assets/days/5.gif"),
  require("../assets/days/6.gif"),
];

const DAY_WHITE = [
  require("../assets/days/0-white.png"),
  require("../assets/days/1-white.png"),
  require("../assets/days/2-white.png"),
  require("../assets/days/3-white.png"),
  require("../assets/days/4-white.png"),
  require("../assets/days/5-white.png"),
  require("../assets/days/6-white.png"),
];

const FILL_CONTENT = [
  { w: 0.85, h: 0.43 },
  { w: 0.51, h: 0.49 },
  { w: 0.43, h: 0.76 },
  { w: 0.58, h: 0.76 },
  { w: 0.92, h: 0.52 },
  { w: 0.54, h: 0.82 },
  { w: 0.65, h: 0.62 },
];

export function DayArt({ weekday, size = 88, compact = false, fill = false, inverted = false }: { weekday: number; size?: number; inverted?: boolean; compact?: boolean; fill?: boolean }) {
  const reduce = useReduceMotion();
  const float = useRef(new Animated.Value(0)).current;
  const radius = compact ? 10 : fill ? 0 : 18;
  const inset = compact ? 1 : fill ? 4 : 0;
  const art = size - inset * 2;
  const source = inverted
    ? (DAY_WHITE[weekday] ?? DAY_WHITE[3])
    : compact || reduce
      ? (DAY_STILLS[weekday] ?? DAY_STILLS[3])
      : (DAY_CLIPS[weekday] ?? DAY_CLIPS[3]);
  const [fillBox, setFillBox] = useState({ width: size, height: size });

  useEffect(() => {
    if (reduce || compact || fill || inverted) {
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
  }, [compact, fill, float, inverted, reduce]);

  if (fill) {
    const content = FILL_CONTENT[weekday] ?? FILL_CONTENT[3];
    const boxW = Math.max(fillBox.width - 8, 1);
    const boxH = Math.max(fillBox.height - 8, 1);
    const contain = Math.min(boxW, boxH);
    const scale = Math.min((boxW * 0.98) / (contain * content.w), (boxH * 0.98) / (contain * content.h));
    const imageSize = contain * Math.max(scale, 1);
    return (
      <View
        onLayout={(event) => setFillBox({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
        style={{ flex: 1, alignSelf: "stretch", minWidth: size, minHeight: size, overflow: "hidden", backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" }}
      >
        <Image
          source={source}
          style={{ width: imageSize, height: imageSize }}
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
        borderRadius: inverted ? 0 : radius,
        overflow: "hidden",
        backgroundColor: inverted ? "transparent" : "#ffffff",
        alignItems: "center",
        justifyContent: "center",
        transform: [
          { translateY: compact || fill || inverted ? 0 : float.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
          { scale: compact || fill || inverted ? 1 : float.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) },
        ],
      }}
    >
      <Image
        source={source}
        style={{ width: inverted ? size : art, height: inverted ? size : art }}
        resizeMode="contain"
      />
    </Animated.View>
  );
}
