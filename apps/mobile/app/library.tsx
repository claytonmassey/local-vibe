import { useCallback, useEffect, useState } from "react";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { AssetDto, OrderDto } from "@marketmap/contracts";
import { api } from "@/lib/api";
import { BackLink, Button, Card, colors, PageScroll, Screen, serif, Status } from "@/components/ui";
import { useSession } from "@/lib/session";

export default function LibraryScreen() {
  const { refresh } = useSession();
  const [orders, setOrders] = useState<OrderDto[] | null>(null);
  const [assets, setAssets] = useState<AssetDto[]>([]);
  const [entitled, setEntitled] = useState(false);
  const [price, setPrice] = useState("");
  const [summary, setSummary] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const load = useCallback(() => {
    setError(null);
    api.orders().then((result) => {
      setOrders(result.items);
      setAssets(result.assets);
      setEntitled(result.entitled);
    }).catch((err) => setError(err instanceof Error ? err.message : "Could not load the library."));
    api.catalog().then((result) => {
      setPrice(result.edition.priceLabel);
      setSummary(`${result.edition.updateSummary} ${result.edition.refundSummary}`);
    }).catch(() => undefined);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function unlock() {
    setPending(true);
    setMessage(null);
    try {
      const checkout = await api.checkout("offer_founding");
      await api.reconcile(checkout.order.id);
      await refresh();
      setMessage("The edition is unlocked. No card was charged.");
      load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Checkout could not finish.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <PageScroll>
          <BackLink label="More" fallback="/(tabs)/more" />
          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>{entitled ? "Library" : "The edition is waiting."}</Text>
            {summary ? <Text style={{ color: colors.muted, lineHeight: 21 }}>{summary}</Text> : null}
          </View>
          {(!orders && !error) || error ? <Status loading={!orders && !error} error={error} onRetry={load} skeleton="list" /> : null}
          {orders && entitled ? assets.map((asset) => (
            <Card key={asset.id}>
              <Text style={{ color: colors.olive, fontWeight: "700", fontSize: 12 }}>{asset.kind === "pdf" ? "PDF" : "SPREADSHEET"}</Text>
              <Text style={{ fontFamily: serif, fontSize: 22 }}>{asset.label}</Text>
              <Text style={{ color: colors.muted }}>The signed-in web library downloads this file. Refresh there for a new copy.</Text>
            </Card>
          )) : null}
          {orders && !entitled ? (
            <Card>
              <Text style={{ color: colors.olive, fontWeight: "700" }}>{price}</Text>
              <Text style={{ fontFamily: serif, fontSize: 26 }}>PDF, spreadsheet and calendar.</Text>
              <Text style={{ lineHeight: 21 }}>Stripe is not connected yet, so checkout unlocks the edition without a charge.</Text>
              <Button label={pending ? "Unlocking…" : "Unlock the edition"} disabled={pending} onPress={unlock} />
            </Card>
          ) : null}
          <Text style={{ fontFamily: serif, fontSize: 26, color: colors.ink }}>Orders</Text>
          {orders?.length === 0 ? <Text style={{ color: colors.muted }}>No orders yet.</Text> : null}
          {orders?.map((order) => (
            <Card key={order.id}>
              <Text>{order.offerName}</Text>
              <Text style={{ color: colors.muted }}>{order.amountLabel} · {order.mode === "demo" ? "Test" : "Stripe"} · {order.status}</Text>
              {order.mode === "demo" && order.status === "paid" ? (
                <Button label="Reset test access" kind="ghost" onPress={async () => {
                  try {
                    await api.refund(order.id);
                    await refresh();
                    load();
                  } catch (err) {
                    setMessage(err instanceof Error ? err.message : "Could not reset the test order.");
                  }
                }} />
              ) : null}
            </Card>
          ))}
          {message ? <Text style={{ color: colors.forest }}>{message}</Text> : null}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}
