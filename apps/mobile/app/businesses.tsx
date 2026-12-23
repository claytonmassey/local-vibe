import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { BusinessDirectoryDto } from "@marketmap/contracts";
import { api } from "@/lib/api";
import { BackLink, colors, PageScroll, Screen, serif, Status } from "@/components/ui";

export default function BusinessesScreen() {
  const [items, setItems] = useState<BusinessDirectoryDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    api.businesses().then((result) => setItems(result.items)).catch((err) => setError(err instanceof Error ? err.message : "Could not load businesses."));
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <PageScroll>
          <BackLink />
          <Text style={{ color: colors.olive, letterSpacing: 1.4, fontSize: 11, fontWeight: "700" }}>COMMUNITY</Text>
          <Text style={{ fontFamily: serif, fontSize: 32, color: colors.ink }}>Businesses</Text>
          <Text style={{ color: colors.muted, lineHeight: 21 }}>See who else is on Posternia, where they work, and what type of business they run.</Text>
          <Status loading={!items && !error} error={error} onRetry={load} skeleton="list" />
          {items?.length === 0 ? <Text style={{ color: colors.muted }}>No business profiles yet.</Text> : null}
          {items?.map((item) => (
            <View key={item.id} style={{ backgroundColor: colors.paper, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.line, gap: 4 }}>
              <Text style={{ fontFamily: serif, fontSize: 22, color: colors.ink }}>{item.name}{item.you ? " · You" : ""}</Text>
              <Text style={{ color: colors.muted }}>{[item.category, item.town].filter(Boolean).join(" · ") || "Business type not stated"}</Text>
              {item.fixture ? <Text style={{ color: colors.clay, fontWeight: "700" }}>Fixture listing · demonstration data</Text> : null}
            </View>
          ))}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}
