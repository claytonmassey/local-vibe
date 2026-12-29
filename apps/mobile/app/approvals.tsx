import { useCallback, useState } from "react";
import { useFocusEffect, router } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { BackLink, Button, Card, colors, Field, PageScroll, Screen, serif, Status, Tap } from "@/components/ui";

type Queue = Awaited<ReturnType<typeof api.adminQueue>>;

export default function ApprovalsScreen() {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.adminQueue().then(setQueue).catch((err) => setError(err instanceof Error ? err.message : "Could not load approvals."));
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <PageScroll keyboardShouldPersistTaps="handled">
          <BackLink label="More" fallback="/(tabs)/more" />
          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>Approvals</Text>
            <Text style={{ color: colors.muted, lineHeight: 21 }}>Review submitted groups. Approving a submission lists it in the directory. It does not become a verified posting slot.</Text>
          </View>
          {(!queue && !error) || error ? <Status loading={!queue && !error} error={error} onRetry={load} skeleton="list" /> : null}
          {queue ? (
            <>
              <Text style={{ fontFamily: serif, fontSize: 26, color: colors.ink }}>Waiting for a decision</Text>
              {queue.pending.length === 0 ? <Text style={{ color: colors.muted }}>No groups are waiting.</Text> : null}
              {queue.pending.map((item) => (
                <Card key={item.id}>
                  <Text style={{ fontFamily: serif, fontSize: 22 }}>{item.name}</Text>
                  <Text style={{ color: colors.muted }}>{item.city}</Text>
                  <Text style={{ lineHeight: 21 }}>{item.note}</Text>
                  <Button label="Approve" onPress={async () => {
                    try {
                      await api.approveGroup(item.id);
                      setMessage(`${item.name} is listed. Rules are still unverified.`);
                      load();
                    } catch (err) {
                      setMessage(err instanceof Error ? err.message : "Could not approve that group.");
                    }
                  }} />
                  <Button label="Decline" kind="ghost" onPress={async () => {
                    try {
                      await api.declineGroup(item.id);
                      setMessage(`${item.name} was declined.`);
                      load();
                    } catch (err) {
                      setMessage(err instanceof Error ? err.message : "Could not decline that group.");
                    }
                  }} />
                </Card>
              ))}
              <Text style={{ fontFamily: serif, fontSize: 26, color: colors.ink }}>Research queue</Text>
              {queue.queue.length === 0 ? <Text style={{ color: colors.muted }}>Nothing else is waiting.</Text> : queue.queue.map((item) => (
                <Tap key={item.id} onPress={() => router.push({ pathname: "/groups/[id]", params: { id: item.id } })}>
                  <Card>
                    <Text style={{ fontFamily: serif, fontSize: 20 }}>{item.name}</Text>
                    <Text style={{ color: colors.muted }}>{item.city} · {item.reason}</Text>
                  </Card>
                </Tap>
              ))}
              <Text style={{ fontFamily: serif, fontSize: 26, color: colors.ink }}>Open corrections</Text>
              {queue.corrections.length === 0 ? <Text style={{ color: colors.muted }}>No buyer corrections waiting.</Text> : queue.corrections.map((item) => (
                <Card key={item.id}>
                  <Text style={{ fontFamily: serif, fontSize: 20 }}>{item.groupName}</Text>
                  <Text style={{ lineHeight: 21 }}>{item.message}</Text>
                  <Field value={notes[item.id] ?? ""} onChangeText={(value) => setNotes((current) => ({ ...current, [item.id]: value }))} placeholder="Resolution note" />
                  <Button label="Resolve" disabled={(notes[item.id] ?? "").trim().length < 8} onPress={async () => {
                    try {
                      await api.resolveCorrection(item.id, (notes[item.id] ?? "").trim());
                      load();
                    } catch (err) {
                      setMessage(err instanceof Error ? err.message : "Could not resolve that correction.");
                    }
                  }} />
                </Card>
              ))}
            </>
          ) : null}
          {message ? <Text style={{ color: colors.forest }}>{message}</Text> : null}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}
