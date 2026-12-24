import { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoid, KeyboardScrollView } from "@/components/keyboard";
import { Button, Chip, colors, Field } from "@/components/ui";

export type BusinessSearchFilters = {
  q: string;
  town: string;
  category: string;
};

export const emptyBusinessSearch: BusinessSearchFilters = { q: "", town: "", category: "" };

export function businessSearchActive(filters: BusinessSearchFilters) {
  return Object.values(filters).some(Boolean);
}

export function BusinessesSearchModal({
  visible,
  filters,
  filterOptions,
  onClose,
  onApply,
}: {
  visible: boolean;
  filters: BusinessSearchFilters;
  filterOptions: { towns: string[]; categories: string[] };
  onClose: () => void;
  onApply: (next: BusinessSearchFilters) => void;
}) {
  const [draft, setDraft] = useState(filters);

  useEffect(() => {
    if (visible) setDraft(filters);
  }, [filters, visible]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
        <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.olive, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase", fontSize: 12 }}>Directory</Text>
            <Text style={{ fontSize: 28, color: colors.ink, fontWeight: "700" }}>Search businesses</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
            <Ionicons name="close" size={22} color={colors.ink} />
          </Pressable>
        </View>
        <KeyboardAvoid>
        <KeyboardScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 40 }}>
          <Field value={draft.q} onChangeText={(q) => setDraft((current) => ({ ...current, q }))} placeholder="Name, service, town, ZIP, or owner" accessibilityLabel="Search businesses" returnKeyType="search" />
          <FilterBlock title="Town" values={filterOptions.towns} selected={draft.town} onSelect={(town) => setDraft((current) => ({ ...current, town: current.town === town ? "" : town }))} />
          <FilterBlock title="Service type" values={filterOptions.categories} selected={draft.category} onSelect={(category) => setDraft((current) => ({ ...current, category: current.category === category ? "" : category }))} />
          <Button label="Show businesses" onPress={() => onApply({ ...draft, q: draft.q.trim() })} />
          <Button label="Clear search" kind="ghost" onPress={() => onApply(emptyBusinessSearch)} />
        </KeyboardScrollView>
        </KeyboardAvoid>
      </SafeAreaView>
    </Modal>
  );
}

function FilterBlock({ title, values, selected, onSelect }: { title: string; values: string[]; selected: string; onSelect: (value: string) => void }) {
  if (values.length === 0) return null;
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: colors.ink, fontWeight: "700" }}>{title}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {values.map((value) => (
          <Chip key={value} label={value} selected={selected === value} onPress={() => onSelect(value)} />
        ))}
      </View>
    </View>
  );
}
