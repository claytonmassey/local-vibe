import { useCallback, useState } from "react";
import { useFocusEffect, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { BusinessDirectoryDto } from "@marketmap/contracts";
import { api } from "@/lib/api";
import { businessSearchActive, BusinessesSearchModal, emptyBusinessSearch, type BusinessSearchFilters } from "@/components/businesses-search";
import { BackLink, colors, PageScroll, Screen, Status, Tap } from "@/components/ui";

export default function BusinessesScreen() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [filters, setFilters] = useState<BusinessSearchFilters>(emptyBusinessSearch);
  const [filterOptions, setFilterOptions] = useState({ towns: [] as string[], categories: [] as string[] });
  const [items, setItems] = useState<BusinessDirectoryDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const searching = businessSearchActive(filters);
  const load = useCallback(() => {
    setError(null);
    api.businesses({
      q: filters.q || undefined,
      town: filters.town || undefined,
      category: filters.category || undefined,
    }).then((result) => {
      setItems(result.items);
      setFilterOptions(result.filterOptions ?? { towns: [], categories: [] });
    }).catch((err) => setError(err instanceof Error ? err.message : "Could not load businesses."));
  }, [filters]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <PageScroll>
          <BackLink />
          <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.olive, letterSpacing: 1.4, fontSize: 11, fontWeight: "700" }}>DIRECTORY</Text>
              <Text style={{ fontSize: 32, color: colors.ink, fontWeight: "700" }}>Businesses</Text>
            </View>
            <Tap accessibilityRole="button" accessibilityLabel="Search businesses" onPress={() => setSearchOpen(true)} style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: searching ? colors.forest : colors.paper, borderWidth: 1, borderColor: searching ? colors.forest : colors.line }}>
              <Ionicons name="search-outline" size={22} color={searching ? "#ffffff" : colors.forest} />
            </Tap>
          </View>
          <Text style={{ color: colors.muted, lineHeight: 21 }}>Find people on Posternia by name, service, town, or business type.</Text>
          {searching ? (
            <Tap accessibilityRole="button" onPress={() => setFilters(emptyBusinessSearch)} style={{ alignSelf: "flex-start", minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", backgroundColor: colors.wash }}>
              <Text style={{ color: colors.ink, fontWeight: "700" }}>Clear search</Text>
            </Tap>
          ) : null}
          {(!items && !error) || error ? <Status loading={!items && !error} error={error} onRetry={load} skeleton="list" /> : null}
          {items ? <Text style={{ color: colors.muted }}>{items.length} {items.length === 1 ? "business" : "businesses"}{searching ? " matching this search" : ""}</Text> : null}
          {items?.length === 0 ? <Text style={{ color: colors.muted }}>No businesses match. Try another service, town, or name.</Text> : null}
          {items?.map((item) => (
            <Tap key={item.id} onPress={() => router.push({ pathname: "/businesses/[id]", params: { id: item.id } })} style={{ backgroundColor: colors.paper, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.line, gap: 10, flexDirection: "row" }}>
              <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: colors.forest, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: "#ffffff", fontWeight: "700" }}>{initials(item.name)}</Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontSize: 20, color: colors.ink, fontWeight: "700" }}>{item.name}{item.you ? " · You" : ""}</Text>
                <Text style={{ color: colors.muted }}>{[item.ownerName, item.category, item.town].filter(Boolean).join(" · ") || "Business type not stated"}</Text>
                <Text style={{ color: colors.ink, lineHeight: 20 }}>{item.offerings || "Services not stated yet."}</Text>
                {item.fixture ? <Text style={{ color: colors.clay, fontWeight: "700" }}>Fixture listing · demonstration data</Text> : null}
              </View>
            </Tap>
          ))}
        </PageScroll>
        <BusinessesSearchModal
          visible={searchOpen}
          filters={filters}
          filterOptions={filterOptions}
          onClose={() => setSearchOpen(false)}
          onApply={(next) => {
            setFilters(next);
            setSearchOpen(false);
          }}
        />
      </SafeAreaView>
    </Screen>
  );
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "B";
}
