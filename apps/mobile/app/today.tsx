import { useCallback, useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { addDays, formatCivilDate } from "@marketmap/domain";
import * as Linking from "expo-linking";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { HomeDto, OpportunityDto, PlanItemDto } from "@marketmap/contracts";
import { api } from "@/lib/api";
import { BackLink, Button, Card, colors, Field, PageScroll, Pill, Screen, serif, Status } from "@/components/ui";

export default function TodayScreen() {
  const params = useLocalSearchParams<{ date?: string }>();
  const [home, setHome] = useState<HomeDto | null>(null);
  const [suggestions, setSuggestions] = useState<OpportunityDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [reminder, setReminder] = useState("");
  const date = typeof params.date === "string" ? params.date : undefined;

  const load = useCallback(() => {
    setError(null);
    api.home(date).then(async (next) => {
      setHome(next);
      if (next.entitled) {
        const found = await api.opportunities(next.today);
        setSuggestions(found.items);
      }
    }).catch((err) => setError(err instanceof Error ? err.message : "Could not load the day."));
  }, [date]);

  useEffect(() => { load(); }, [load]);

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <PageScroll>
          <BackLink fallback="/(tabs)" />
          {(!home && !error) || error ? <Status loading={!home && !error} error={error} onRetry={load} skeleton="day" /> : null}
          {home ? (
            <>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable onPress={() => router.setParams({ date: addDays(home.today, -1) })} style={dayNav}><Text style={{ color: colors.forest, fontWeight: "700" }}>Previous</Text></Pressable>
                <Pressable onPress={() => router.setParams({ date: addDays(home.today, 1) })} style={dayNav}><Text style={{ color: colors.forest, fontWeight: "700" }}>Next</Text></Pressable>
              </View>
              <View style={{ gap: 6 }}>
                <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>{formatCivilDate(home.today)}</Text>
                <Text style={{ color: colors.olive, fontWeight: "700" }}>{home.theme.name}</Text>
                <Text style={{ color: colors.ink, lineHeight: 22 }}>{home.theme.prompt}</Text>
              </View>
              {home.plan.length === 0 ? <Text style={{ color: colors.muted, lineHeight: 21 }}>Nothing is planned. Suggestions stay separate until you add one.</Text> : null}
              {home.plan.map((item) => (
                <PlanCard key={item.id} item={item} onChange={(text) => setMessage(text)} onReload={load} />
              ))}
              <Text style={{ fontFamily: serif, fontSize: 26, color: colors.ink }}>Suggestions</Text>
              {!home.entitled ? <Text style={{ color: colors.muted, lineHeight: 21 }}>Verified suggestions unlock with the edition.</Text> : null}
              {home.entitled && suggestions.length === 0 ? <Text style={{ color: colors.muted }}>No eligible window on this date.</Text> : null}
              {suggestions.map((item) => (
                <Card key={item.windowId}>
                  <Text style={{ color: colors.muted }}>{item.timeLabel} · {item.city}</Text>
                  <Text style={{ fontFamily: serif, fontSize: 22 }}>{item.groupName}</Text>
                  <Text>{item.conditions}</Text>
                  <Button label={item.needsConfirmation ? "Confirm and add" : "Add to the week"} onPress={async () => {
                    try {
                      await api.addPlanItem({ groupId: item.groupId, windowId: item.windowId, date: item.date, acknowledgeConditions: item.needsConfirmation });
                      load();
                    } catch (err) {
                      setMessage(err instanceof Error ? err.message : "Could not add the slot.");
                    }
                  }} />
                </Card>
              ))}
              <Card>
                <Text style={{ fontFamily: serif, fontSize: 22 }}>Personal reminder</Text>
                <Field value={reminder} onChangeText={setReminder} placeholder="A note only you will see" />
                <Button label="Save reminder" disabled={!reminder.trim()} onPress={async () => {
                  try {
                    await api.addPlanItem({ groupId: "grp_magnolia", date: home.today, kind: "personal_reminder", notes: reminder.trim() });
                    setReminder("");
                    load();
                  } catch (err) {
                    setMessage(err instanceof Error ? err.message : "Could not save the reminder.");
                  }
                }} />
              </Card>
              <Button label="Write this day’s post" kind="ghost" onPress={() => router.push({ pathname: "/(tabs)/studio", params: { date: home.today } })} />
              {message ? <Text style={{ color: colors.forest }}>{message}</Text> : null}
            </>
          ) : null}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}

function PlanCard({ item, onChange, onReload }: { item: PlanItemDto; onChange: (text: string) => void; onReload: () => void }) {
  const [notes, setNotes] = useState(item.notes);
  return (
    <Card>
      <Text style={{ color: colors.muted }}>{item.timeLabel} · {item.distanceLabel}</Text>
      <Pressable onPress={() => router.push({ pathname: "/groups/[id]", params: { id: item.groupId } })}>
        <Text style={{ fontFamily: serif, fontSize: 24 }}>{item.groupName}</Text>
      </Pressable>
      <Pill label={item.kindLabel} tone={item.kind === "personal_reminder" ? "neutral" : item.promotionStatus} />
      <Text style={{ lineHeight: 21 }}>{item.conditions}</Text>
      <Field value={notes} onChangeText={setNotes} placeholder="Note" />
      <Button label="Save note" kind="ghost" onPress={async () => {
        try {
          await api.patchPlanItem(item.id, { revision: item.revision, notes });
          onChange("Note saved.");
          onReload();
        } catch (err) {
          onChange(err instanceof Error ? err.message : "Could not save the note.");
        }
      }} />
      {item.status === "planned" ? (
        <Button label="Mark posted" onPress={async () => {
          try {
            await api.patchPlanItem(item.id, { revision: item.revision, status: "done" });
            onChange("Marked posted. Copying a draft would not have done this.");
            onReload();
          } catch (err) {
            onChange(err instanceof Error ? err.message : "Could not update the plan.");
          }
        }} />
      ) : <Text style={{ color: colors.muted }}>Posted</Text>}
      {item.groupUrl ? <Button label="Open group" kind="ghost" onPress={() => Linking.openURL(item.groupUrl)} /> : null}
      {item.draftId ? <Button label="Open draft" kind="ghost" onPress={() => router.push({ pathname: "/(tabs)/studio", params: { date: item.date } })} /> : null}
    </Card>
  );
}

const dayNav = { flex: 1, minHeight: 40, borderRadius: 999, borderWidth: 1, borderColor: colors.line, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: "white" };
