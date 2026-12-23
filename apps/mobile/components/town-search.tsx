import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { api } from "@/lib/api";
import { colors, Field } from "@/components/ui";

export function TownSearch({
  label,
  value,
  placeholder = "Search a town",
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  const [query, setQuery] = useState(value);
  const [items, setItems] = useState<Array<{ label: string }>>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || q === value) {
      setItems([]);
      return;
    }
    const timer = setTimeout(() => {
      api.towns(q).then((result) => {
        setItems(result.items);
        setError(null);
      }).catch((err: unknown) => {
        setItems([]);
        setError(err instanceof Error ? err.message : "Town search failed.");
      });
    }, 180);
    return () => clearTimeout(timer);
  }, [query, value]);

  return (
    <View style={{ gap: 8 }}>
      <Field
        label={label}
        value={query}
        placeholder={placeholder}
        autoCapitalize="words"
        accessibilityLabel={label}
        onChangeText={(next) => {
          setQuery(next);
          if (value) onChange("");
        }}
      />
      {items.map((item) => (
        <Pressable
          key={item.label}
          accessibilityRole="button"
          onPress={() => {
            onChange(item.label);
            setQuery(item.label);
            setItems([]);
          }}
          style={{ minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, justifyContent: "center", paddingHorizontal: 14 }}
        >
          <Text style={{ color: colors.ink, fontWeight: "700" }}>{item.label}</Text>
        </Pressable>
      ))}
      {error ? <Text style={{ color: colors.clay }}>{error}</Text> : null}
    </View>
  );
}
