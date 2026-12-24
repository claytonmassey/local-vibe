import { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoid, KeyboardScrollView } from "@/components/keyboard";
import { TownSearch } from "@/components/town-search";
import { Button, colors, Field } from "@/components/ui";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const STATUSES = [
  { value: "confirmed_allowed", label: "Allowed" },
  { value: "restricted", label: "Restricted" },
  { value: "not_allowed", label: "Not allowed" },
  { value: "unknown", label: "Not checked" },
];
const SIZES = [
  { value: "under-5000", label: "Under 5,000" },
  { value: "5000-15000", label: "5,000–15,000" },
  { value: "15000-plus", label: "15,000+" },
];
const RADII = [
  { value: "5", label: "5 miles" },
  { value: "10", label: "10 miles" },
  { value: "15", label: "15 miles" },
  { value: "25", label: "25 miles" },
  { value: "50", label: "50 miles" },
  { value: "any", label: "Any distance" },
];

export type GroupSearchFilters = {
  q: string;
  city: string;
  radius: string;
  category: string;
  audience: string;
  status: string;
  membership: string;
  day: string;
  chip: string;
};

export const emptyGroupSearch: GroupSearchFilters = {
  q: "",
  city: "",
  radius: "",
  category: "",
  audience: "",
  status: "",
  membership: "",
  day: "",
  chip: "",
};

export function groupSearchActive(filters: GroupSearchFilters) {
  return Object.values(filters).some(Boolean);
}

export function GroupsSearchModal({
  visible,
  filters,
  filterOptions,
  defaultTown = "",
  onClose,
  onApply,
}: {
  visible: boolean;
  filters: GroupSearchFilters;
  filterOptions: { cities: string[]; categories: string[]; audiences: string[] };
  defaultTown?: string;
  onClose: () => void;
  onApply: (next: GroupSearchFilters) => void;
}) {
  const [draft, setDraft] = useState(filters);
  const activeCount = Object.values(draft).filter(Boolean).length;

  useEffect(() => {
    if (visible) setDraft({ ...filters, city: filters.city || defaultTown, radius: filters.radius || (filters.city || defaultTown ? "25" : "any") });
  }, [defaultTown, filters, visible]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
        <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.olive, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase", fontSize: 12 }}>Facebook groups</Text>
            <Text style={{ fontSize: 28, color: colors.ink, fontWeight: "700" }}>Search groups</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
            <Ionicons name="close" size={22} color={colors.ink} />
          </Pressable>
        </View>
        <KeyboardAvoid>
        <KeyboardScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 28 }}>
          <Field
            label="Keyword"
            value={draft.q}
            onChangeText={(q) => setDraft((current) => ({ ...current, q }))}
            placeholder="Name, town, ZIP, category, or rule"
            accessibilityLabel="Search groups"
            returnKeyType="search"
          />
          <TownSearch
            label="Town"
            value={draft.city}
            placeholder="Search a town"
            onChange={(city) => setDraft((current) => ({ ...current, city, radius: city ? current.radius || "25" : current.radius }))}
          />
          <FilterBlock
            title="Radius"
            values={RADII.map((item) => item.label)}
            selected={RADII.find((item) => item.value === (draft.radius || "any"))?.label ?? "Any distance"}
            onSelect={(label) => {
              const value = RADII.find((item) => item.label === label)?.value ?? "any";
              setDraft((current) => ({ ...current, radius: value }));
            }}
          />
          <FilterBlock
            title="Posting status"
            values={["Any status", ...STATUSES.map((item) => item.label)]}
            selected={STATUSES.find((item) => item.value === draft.status)?.label ?? "Any status"}
            onSelect={(label) => {
              const value = STATUSES.find((item) => item.label === label)?.value ?? "";
              setDraft((current) => ({ ...current, status: label === "Any status" || current.status === value ? "" : value }));
            }}
          />
          <FilterBlock
            title="Business category"
            values={["Any category", ...filterOptions.categories]}
            selected={draft.category || "Any category"}
            onSelect={(category) => setDraft((current) => ({ ...current, category: category === "Any category" || current.category === category ? "" : category }))}
          />
          <FilterBlock
            title="Community"
            values={["Any community", ...filterOptions.audiences.map(labelAudience)]}
            selected={draft.audience ? labelAudience(draft.audience) : "Any community"}
            onSelect={(label) => {
              const value = filterOptions.audiences.find((audience) => labelAudience(audience) === label) ?? "";
              setDraft((current) => ({ ...current, audience: label === "Any community" || current.audience === value ? "" : value }));
            }}
          />
          <FilterBlock
            title="Members"
            values={["Any size", ...SIZES.map((item) => item.label)]}
            selected={SIZES.find((item) => item.value === draft.membership)?.label ?? "Any size"}
            onSelect={(label) => {
              const value = SIZES.find((item) => item.label === label)?.value ?? "";
              setDraft((current) => ({ ...current, membership: label === "Any size" || current.membership === value ? "" : value }));
            }}
          />
          <FilterBlock
            title="Posting day"
            values={["Any day", ...DAYS]}
            selected={draft.day === "" ? "Any day" : DAYS[Number(draft.day)] ?? "Any day"}
            onSelect={(label) => {
              const value = label === "Any day" ? "" : String(DAYS.indexOf(label));
              setDraft((current) => ({ ...current, day: label === "Any day" || current.day === value ? "" : value }));
            }}
          />
          <FilterBlock
            title="Joined"
            values={["All groups", "Only groups I joined"]}
            selected={draft.chip === "favorites" ? "Only groups I joined" : "All groups"}
            onSelect={(label) => setDraft((current) => ({ ...current, chip: label === "Only groups I joined" ? "favorites" : "" }))}
          />
        </KeyboardScrollView>
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 10, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.cream }}>
          <Text style={{ color: colors.muted }}>{activeCount ? `${activeCount} ${activeCount === 1 ? "filter" : "filters"} selected` : "No filters selected"}</Text>
          <Button label="Show groups" onPress={() => onApply({ ...draft, q: draft.q.trim() })} />
          <Button label="Clear search" kind="ghost" onPress={() => onApply(emptyGroupSearch)} />
        </View>
        </KeyboardAvoid>
      </SafeAreaView>
    </Modal>
  );
}

function labelAudience(value: string) {
  return value.replaceAll("_", " ").replace(/^\w/, (char) => char.toUpperCase());
}

function FilterBlock({ title, values, selected, onSelect }: { title: string; values: string[]; selected: string; onSelect: (value: string) => void }) {
  if (values.length === 0) return null;
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: colors.ink, fontWeight: "700", fontSize: 15 }}>{title}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}>
        {values.map((value) => {
          const on = selected === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onSelect(value)}
              style={{
                width: "48.5%",
                minHeight: 44,
                paddingHorizontal: 12,
                borderRadius: 14,
                justifyContent: "center",
                backgroundColor: on ? colors.forest : colors.paper,
                borderWidth: 1,
                borderColor: on ? colors.forest : colors.line,
              }}
            >
              <Text style={{ color: on ? "#ffffff" : colors.ink, fontWeight: "700", fontSize: 14 }} numberOfLines={1}>{value}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
