import { useEffect, useState } from "react";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { BackLink, Button, Card, colors, Field, PageScroll, Screen, serif, Status } from "@/components/ui";

type Edition = Awaited<ReturnType<typeof api.catalog>>;

export default function EditionScreen() {
  const [edition, setEdition] = useState<Edition | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  function load(q?: string) {
    setError(null);
    api.catalog(q).then(setEdition).catch((err) => setError(err instanceof Error ? err.message : "Could not load the edition."));
  }

  useEffect(() => { load(); }, []);

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <PageScroll keyboardShouldPersistTaps="handled">
          <BackLink label="More" fallback="/(tabs)/more" />
          {(!edition && !error) || error ? <Status loading={!edition && !error} error={error} onRetry={() => load(query)} skeleton="article" /> : null}
          {edition ? (
            <>
              <View style={{ gap: 6 }}>
                <Text style={{ color: colors.olive, fontWeight: "700", letterSpacing: 1.2, fontSize: 11 }}>EDITION {edition.edition.version}</Text>
                <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>{edition.edition.name}</Text>
                <Text style={{ color: colors.muted, lineHeight: 21 }}>{edition.edition.summary}</Text>
              </View>
              <Field value={query} onChangeText={setQuery} placeholder="77354 or Magnolia" accessibilityLabel="Town or ZIP" />
              <Button label="Look up" onPress={() => load(query.trim())} />
              {edition.match ? <Text style={{ lineHeight: 21 }}>{edition.match.reason}</Text> : null}
              <Card>
                <Text style={{ fontFamily: serif, fontSize: 24 }}>Coverage</Text>
                <Text style={{ color: colors.olive, fontWeight: "700" }}>Core</Text>
                <Towns towns={edition.edition.coverage} />
                <Text style={{ color: colors.olive, fontWeight: "700" }}>Edge, checked before inclusion</Text>
                <Towns towns={edition.edition.edge} />
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Distance is a straight line from the {edition.edition.anchorZip} centroid until a method is approved.</Text>
              </Card>
              <Text style={{ color: colors.muted }}>{edition.edition.priceLabel} · {edition.selling === "demo" ? "Checkout skips Stripe until it is connected." : "Live selling is locked."}</Text>
              <Text style={{ color: colors.muted }}>Support · {edition.edition.supportEmail}</Text>
            </>
          ) : null}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}

function Towns({ towns }: { towns: string[] }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
      {towns.map((town) => <Text key={town} style={{ backgroundColor: "#f4f4f5", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>{town}</Text>)}
    </View>
  );
}
