import { joinReminderTime, splitReminderTime } from "@marketmap/domain";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Field, colors } from "@/components/ui";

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
  const [hour, setHour] = useState(String(clock.hour));

  useEffect(() => {
    setHour(String(splitReminderTime(value).hour));
  }, [value]);

  function commit(nextHour = hour, nextMinute = clock.minute, period = clock.period) {
    if (disabled) return;
    onChange(joinReminderTime(Number(nextHour), nextMinute, period));
  }

  function stepMinute(delta: number) {
    commit(hour, (clock.minute + delta + 60) % 60);
  }

  return (
    <View style={{ gap: 10, opacity: disabled ? 0.5 : 1 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Hour"
            value={hour}
            editable={!disabled}
            keyboardType="number-pad"
            onChangeText={(text) => {
              const next = text.replace(/\D/g, "").slice(0, 2);
              setHour(next);
              if (next) commit(next, clock.minute);
            }}
            onBlur={() => commit()}
          />
        </View>
        <Text style={{ color: colors.muted, fontSize: 24, fontWeight: "700", paddingBottom: 12 }}>:</Text>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={{ color: colors.ink, fontSize: 13, fontWeight: "700" }}>Minutes</Text>
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, overflow: "hidden" }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Decrease minutes" disabled={disabled} onPress={() => stepMinute(-1)} style={{ width: 44, minHeight: 50, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: colors.forest, fontSize: 24, fontWeight: "700" }}>−</Text>
            </Pressable>
            <Text style={{ flex: 1, textAlign: "center", color: colors.ink, fontSize: 22, fontWeight: "700" }}>{String(clock.minute).padStart(2, "0")}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Increase minutes" disabled={disabled} onPress={() => stepMinute(1)} style={{ width: 44, minHeight: 50, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: colors.forest, fontSize: 24, fontWeight: "700" }}>+</Text>
            </Pressable>
          </View>
        </View>
      </View>
      <View style={{ flexDirection: "row", backgroundColor: "#efe6d6", borderRadius: 14, padding: 4, gap: 4 }}>
        {(["AM", "PM"] as const).map((period) => {
          const on = clock.period === period;
          return (
            <Pressable
              key={period}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: !!disabled }}
              disabled={disabled}
              onPress={() => commit(hour, clock.minute, period)}
              style={{ flex: 1, minHeight: 42, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: on ? colors.forest : "transparent" }}
            >
              <Text style={{ color: on ? "#f6f1e7" : colors.ink, fontWeight: "700" }}>{period}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
