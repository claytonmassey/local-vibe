import { useCallback, useState } from "react";
import { useFocusEffect, useLocalSearchParams, router } from "expo-router";
import { Linking, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { BusinessDirectoryDto } from "@marketmap/contracts";
import { api } from "@/lib/api";
import { BackLink, colors, PageScroll, Screen, Status, Tap } from "@/components/ui";
import { BusinessLogo } from "@/components/business-logo";

export default function BusinessScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [business, setBusiness] = useState<BusinessDirectoryDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    if (!id) return;
    setError(null);
    api.business(id).then(setBusiness).catch((err) => setError(err instanceof Error ? err.message : "Could not load this business."));
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const categories = business?.categories?.length ? business.categories : business?.category ? [business.category] : [];
  const services = business?.serviceTypes?.length ? business.serviceTypes : (business?.services || "").split(/\n|,/).map((item) => item.trim()).filter(Boolean);

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <PageScroll>
          <BackLink label="Businesses" fallback="/businesses" />
          {(!business && !error) || error ? <Status loading={!business && !error} error={error} onRetry={load} skeleton="detail" /> : null}
          {business ? (
            <>
              <View style={{ backgroundColor: colors.forest, borderRadius: 22, padding: 18, gap: 12 }}>
                <BusinessLogo name={business.name} logoUrl={business.logoUrl} size={72} radius={20} light />
                <Text style={{ color: "#d4d4d4", letterSpacing: 1.2, fontSize: 11, fontWeight: "700" }}>{(categories.join(" · ") || "Business").toUpperCase()}</Text>
                <Text style={{ color: "#ffffff", fontSize: 28, fontWeight: "700" }}>{business.name}{business.you ? " · You" : ""}</Text>
                <Text style={{ color: "#e5e5e5" }}>{[business.ownerName, business.town, business.zip].filter(Boolean).join(" · ") || "Location not stated"}</Text>
                {business.about ? <Text style={{ color: "#e5e5e5", lineHeight: 21 }}>{business.about}</Text> : null}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {business.website ? (
                    <Tap onPress={() => Linking.openURL(business.website)} style={{ backgroundColor: "#ffffff", borderRadius: 999, paddingHorizontal: 14, minHeight: 36, justifyContent: "center" }}>
                      <Text style={{ color: colors.ink, fontWeight: "700" }}>Website</Text>
                    </Tap>
                  ) : null}
                  {business.phone ? (
                    <Tap onPress={() => Linking.openURL(`tel:${business.phone}`)} style={{ backgroundColor: "#ffffff", borderRadius: 999, paddingHorizontal: 14, minHeight: 36, justifyContent: "center" }}>
                      <Text style={{ color: colors.ink, fontWeight: "700" }}>Call</Text>
                    </Tap>
                  ) : null}
                  {business.email ? (
                    <Tap onPress={() => Linking.openURL(`mailto:${business.email}`)} style={{ backgroundColor: "#ffffff", borderRadius: 999, paddingHorizontal: 14, minHeight: 36, justifyContent: "center" }}>
                      <Text style={{ color: colors.ink, fontWeight: "700" }}>Email</Text>
                    </Tap>
                  ) : null}
                  {business.you ? (
                    <Tap accessibilityRole="button" onPress={() => router.push({ pathname: "/businesses/[id]/edit", params: { id: business.id } })} style={{ backgroundColor: "#ffffff", borderRadius: 999, paddingHorizontal: 14, minHeight: 36, justifyContent: "center" }}>
                      <Text style={{ color: colors.ink, fontWeight: "700" }}>Edit listing</Text>
                    </Tap>
                  ) : null}
                </View>
              </View>
              {business.fixture ? <Text style={{ color: colors.clay, fontWeight: "700" }}>Fixture listing · demonstration data</Text> : null}
              <Fact label="Categories" value={categories.join(" · ") || (business.you ? "Add the categories people should find you for." : "Categories not stated yet.")} />
              <Fact label="Services" value={services.join(" · ") || business.offerings || (business.you ? "Add the services people should find you for." : "Services not stated yet.")} />
              {business.offerings && services.length ? <Fact label="What they offer" value={business.offerings} /> : null}
              <Fact label="Where they work" value={business.serviceArea || business.town || (business.you ? "Add the towns you serve." : "Not stated")} />
              <Fact label="Who they serve" value={business.audience || (business.you ? "Add who this business is for." : "Not stated")} />
              <Fact label="Hours" value={business.hours || (business.you ? "Add your hours." : "Not stated")} />
              <Fact label="Website" value={business.website ? business.website.replace(/^https?:\/\//, "") : (business.you ? "Add your website." : "Not stated")} />
              <Fact label="Contact" value={[business.phone, business.email].filter(Boolean).join(" · ") || (business.you ? "Add a phone or public email." : "Not stated")} />
            </>
          ) : null}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ backgroundColor: colors.paper, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.line, gap: 6 }}>
      <Text style={{ color: colors.muted, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", fontSize: 12 }}>{label}</Text>
      <Text style={{ color: colors.ink, lineHeight: 22 }}>{value}</Text>
    </View>
  );
}
