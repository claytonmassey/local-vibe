import { joinReminderTime, splitReminderTime } from "@marketmap/domain";
import { Pressable, Text, View } from "react-native";
import { colors } from "@/components/ui";

function Counter({
  label,
  value,
  disabled,
  onDecrease,
  onIncrease,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={{ color: colors.ink, fontSize: 13, fontWeight: "700" }}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, overflow: "hidden" }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${label.toLowerCase()}`} disabled={disabled} onPress={onDecrease} style={{ width: 44, minHeight: 52, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: colors.forest, fontSize: 24, fontWeight: "700" }}>−</Text>
        </Pressable>
        <Text style={{ flex: 1, textAlign: "center", color: colors.ink, fontSize: 22, fontWeight: "700" }}>{value}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${label.toLowerCase()}`} disabled={disabled} onPress={onIncrease} style={{ width: 44, minHeight: 52, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: colors.forest, fontSize: 24, fontWeight: "700" }}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function ReminderTimeFields({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const clock = splitReminderTime(value);

  function commit(nextHour = clock.hour, nextMinute = clock.minute, period = clock.period) {
    if (disabled) return;
    onChange(joinReminderTime(nextHour, nextMinute, period));
  }

  function stepHour(delta: number) {
    const next = clock.hour + delta;
    commit(next > 12 ? 1 : next < 1 ? 12 : next, clock.minute);
  }

  function stepMinute(delta: number) {
    commit(clock.hour, (clock.minute + delta + 60) % 60);
  }

  return (
    <View style={{ gap: 10, opacity: disabled ? 0.5 : 1 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
        <Counter label="Hour" value={String(clock.hour)} disabled={disabled} onDecrease={() => stepHour(-1)} onIncrease={() => stepHour(1)} />
        <Text style={{ color: colors.muted, fontSize: 24, fontWeight: "700", paddingBottom: 12 }}>:</Text>
        <Counter label="Minutes" value={String(clock.minute).padStart(2, "0")} disabled={disabled} onDecrease={() => stepMinute(-1)} onIncrease={() => stepMinute(1)} />
      </View>
      <View style={{ flexDirection: "row", backgroundColor: "#f4f4f5", borderRadius: 14, padding: 4, gap: 4 }}>
        {(["AM", "PM"] as const).map((period) => {
          const on = clock.period === period;
          return (
            <Pressable
              key={period}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: !!disabled }}
              disabled={disabled}
              onPress={() => commit(clock.hour, clock.minute, period)}
              style={{ flex: 1, minHeight: 44, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: on ? colors.forest : "transparent" }}
            >
              <Text style={{ color: on ? "#ffffff" : colors.ink, fontWeight: "700" }}>{period}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
