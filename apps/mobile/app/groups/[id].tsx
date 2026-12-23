import { useCallback, useEffect, useRef, useState } from "react";
import { addDays, civilToday, civilWeekday } from "@marketmap/domain";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GroupCardDto } from "@marketmap/contracts";
import { api, apiBase } from "@/lib/api";
import { BackLink, Button, Card, colors, Field, PageScroll, Pill, Screen, serif, Status } from "@/components/ui";

export default function GroupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [group, setGroup] = useState<(GroupCardDto & { history?: Array<{ at: string; text: string }> }) | null>(null);
  const [correction, setCorrection] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState<Record<string, boolean>>({});
  const [adding, setAdding] = useState<string | null>(null);
  const pendingAdd = useRef(false);
  const requestNumber = useRef(0);
  const load = useCallback(async () => {
    if (!id) return;
    const request = ++requestNumber.current;
    setError(null);
    try {
      const next = await api.group(id);
      if (request === requestNumber.current) setGroup(next);
    } catch (err) {
      if (request === requestNumber.current) setError(err instanceof Error ? err.message : "Could not open the group.");
    }
  }, [id]);
  useEffect(() => {
    setGroup(null); setAcknowledged({}); setMessage(null); void load();
    return () => { requestNumber.current += 1; };
  }, [load]);

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <PageScroll>
          <BackLink label="Groups" />
          <Status loading={!group && !error} error={error} onRetry={load} skeleton="detail" />
          {group ? (
            <>
              {group.image ? <Image source={{ uri: group.image.startsWith("http") ? group.image : `${apiBase()}${group.image}` }} style={{ width: "100%", height: 180, borderRadius: 18, backgroundColor: "#e7efe8" }} /> : null}
              <View style={{ gap: 8 }}>
                <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>{group.name}</Text>
                {group.fixture ? <Text style={{ color: colors.clay, fontWeight: "700" }}>Fixture listing · demonstration data</Text> : null}
                <Pill label={group.statusLabel} tone={group.promotionStatus} />
                <Text style={{ lineHeight: 22 }}>{group.ruleSummary}</Text>
              </View>
              <View style={{ gap: 4 }}>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>{group.city} · {group.distanceLabel}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>{label(group.privacy)} group · {label(group.joinAccess)}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>{group.memberCount == null ? "Member count unknown" : `${group.memberCount.toLocaleString()} members`}{group.countCheckedOn ? ` · counted ${group.countCheckedOn}` : ""} · {group.countProvenance ?? "Provenance unknown"}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Business categories: {group.categories.join(", ") || "Unknown"}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Community / audience: {label(group.audience) || "Unknown"}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Rules checked: {group.evidenceDate || "Unknown"}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>{group.evidenceSummary}</Text>
              </View>
              {group.correction ? <Text style={{ backgroundColor: "#f6ead0", padding: 12, borderRadius: 12 }}>{group.correction}</Text> : null}
              {group.url ? <Button label="Open group" onPress={() => Linking.openURL(group.url)} /> : <Text>The direct link is part of the paid edition.</Text>}
              <Button label={group.favorite ? "Favorited" : "Favorite"} kind="ghost" onPress={async () => {
                try {
                  if (group.favorite) await api.unfavorite(group.id);
                  else await api.favorite(group.id);
                  load();
                } catch (err) {
                  setMessage(err instanceof Error ? err.message : "Could not update the favorite.");
                }
              }} />
              {group.windows.map((window) => {
                const timeZone = window.timeZone || "America/Chicago";
                const date = nextMatching(civilToday(timeZone), window.weekdays);
                const restricted = group.promotionStatus === "restricted";
                const acknowledgmentKey = JSON.stringify([group.id, window.id, group.evidenceDate, window.weekdays, window.startLocal, window.endLocal, timeZone, window.maxPerWeek, window.conditions]);
                const accepted = acknowledged[acknowledgmentKey] === true;
                const canAdd = group.promotionStatus === "confirmed_allowed" || restricted;
                return (
                <Card key={window.id}>
                  <Text style={{ fontFamily: serif, fontSize: 22 }}>{window.timeLabel}</Text>
                  <Text style={{ color: colors.muted }}>{window.weekdays.map((day) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][day]).join(", ")} · {timeZone}</Text>
                  <Text style={{ color: colors.muted }}>Up to {window.maxPerWeek} {window.maxPerWeek === 1 ? "post" : "posts"} per week</Text>
                  <Text>{window.conditions}</Text>
                  {restricted ? (
                    <Pressable accessibilityRole="checkbox" accessibilityLabel="I understand this group’s posting conditions and will post manually" accessibilityState={{ checked: accepted, disabled: adding !== null }} disabled={adding !== null} onPress={() => setAcknowledged((current) => ({ ...current, [acknowledgmentKey]: !accepted }))} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 12, minHeight: 44 }}>
                      <View style={{ width: 24, height: 24, borderRadius: 5, borderWidth: 1, borderColor: colors.forest, backgroundColor: accepted ? colors.forest : "white", alignItems: "center", justifyContent: "center" }}>
                        {accepted ? <Text style={{ color: "white", fontWeight: "700" }}>✓</Text> : null}
                      </View>
                      <Text style={{ flex: 1, color: colors.ink }}>I understand this group’s posting conditions. I’ll post manually.</Text>
                    </Pressable>
                  ) : null}
                  {canAdd ? <Button label={adding === window.id ? "Adding…" : `Add ${date}`} disabled={adding !== null || (restricted && !accepted)} onPress={async () => {
                    if (pendingAdd.current || (restricted && !accepted)) return;
                    pendingAdd.current = true;
                    setAdding(window.id);
                    setMessage(null);
                    try {
                      await api.addPlanItem({ groupId: group.id, windowId: window.id, date, kind: "verified", acknowledgeConditions: accepted });
                      router.push({ pathname: "/today", params: { date } });
                    } catch (err) {
                      setMessage(err instanceof Error ? err.message : "That slot could not be added.");
                    } finally {
                      pendingAdd.current = false;
                      setAdding(null);
                    }
                  }} /> : <Text style={{ color: colors.muted, lineHeight: 20 }}>This group does not currently have verified promotion permission.</Text>}
                </Card>
                );
              })}
              <View style={{ gap: 6 }}>
                <Text style={{ fontFamily: serif, fontSize: 26, color: colors.ink }}>Change history</Text>
                {(group.history ?? []).length === 0 ? <Text style={{ color: colors.muted }}>No buyer-visible changes yet.</Text> : (group.history ?? []).map((item) => (
                  <Text key={item.at + item.text} style={{ lineHeight: 20 }}>{item.at} — {item.text}</Text>
                ))}
              </View>
              <Card>
                <Text style={{ fontFamily: serif, fontSize: 22 }}>Send a correction</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Tell us what the current rules say. Eight characters or more.</Text>
                <Field value={correction} onChangeText={setCorrection} multiline placeholder="What should be updated" />
                <Button label="Send correction" disabled={correction.trim().length < 8} onPress={async () => {
                  try {
                    await api.correct(group.id, correction.trim());
                    setCorrection("");
                    setMessage("Correction sent. It waits in the publisher queue.");
                  } catch (err) {
                    setMessage(err instanceof Error ? err.message : "Could not send the correction.");
                  }
                }} />
              </Card>
              {message ? <Text>{message}</Text> : null}
            </>
          ) : null}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}

function label(value: string): string {
  return value.replaceAll("_", " ").replace(/^\w/, (letter) => letter.toUpperCase());
}

function nextMatching(from: string, weekdays: number[]): string {
  for (let offset = 0; offset < 14; offset += 1) {
    const date = addDays(from, offset);
    if (weekdays.includes(civilWeekday(date))) return date;
  }
  return from;
}
