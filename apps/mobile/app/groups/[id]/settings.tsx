import { useCallback, useEffect, useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GroupDetailDto } from "@marketmap/contracts";
import { api } from "@/lib/api";
import { syncReminders } from "@/lib/reminders";
import { useSession } from "@/lib/session";
import { TownSearch } from "@/components/town-search";
import { BackLink, Button, Card, Chip, colors, Field, PageScroll, Screen, serif, Status } from "@/components/ui";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function GroupSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [days, setDays] = useState<number[]>([]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [notes, setNotes] = useState("");
  const [savingTimes, setSavingTimes] = useState(false);
  const [towns, setTowns] = useState<string[]>([""]);
  const requestNumber = useRef(0);

  const load = useCallback(async () => {
    if (!id) return;
    const request = ++requestNumber.current;
    setError(null);
    try {
      const next = await api.group(id);
      if (request === requestNumber.current) {
        setGroup(next);
        setTowns(next.cities?.length ? next.cities : [next.city]);
        const source = next.schedule ?? next.windows[0] ?? null;
        setDays(source?.weekdays ?? []);
        setStart(source?.startLocal ?? "");
        setEnd(source?.endLocal ?? "");
        setNotes(next.schedule?.notes ?? "");
      }
    } catch (err) {
      if (request === requestNumber.current) setError(err instanceof Error ? err.message : "Could not open group settings.");
    }
  }, [id]);

  useEffect(() => {
    setGroup(null);
    setMessage(null);
    void load();
    return () => { requestNumber.current += 1; };
  }, [load]);

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <PageScroll>
          <BackLink label={group?.name || "Group"} onPress={() => router.back()} />
          {(!group && !error) || error ? <Status loading={!group && !error} error={error} onRetry={load} skeleton="detail" /> : null}
          {group ? (
            <>
              <View style={{ gap: 6 }}>
                <Text style={{ color: colors.olive, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase", fontSize: 12 }}>Group settings</Text>
                <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>Settings</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Set when you can post, and update the listing if you added this group.</Text>
              </View>

              <Card>
                <Text style={{ fontFamily: serif, fontSize: 22 }}>When you can post</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Join this group in Posternia, then set the days and times it allows a post.</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {WEEKDAYS.map((label, day) => (
                    <Chip key={label} label={label} selected={days.includes(day)} onPress={() => setDays((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort((left, right) => left - right))} />
                  ))}
                </View>
                <Field label="Start" value={start} onChangeText={setStart} placeholder="09:00" autoCapitalize="none" accessibilityLabel="Posting start time" />
                <Field label="End" value={end} onChangeText={setEnd} placeholder="11:00" autoCapitalize="none" accessibilityLabel="Posting end time" />
                <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="What the group allows in that window" accessibilityLabel="Posting notes" />
                <Button label={savingTimes ? "Saving…" : group.favorite ? "Save posting times" : "Join and save posting times"} disabled={savingTimes || days.length === 0} onPress={async () => {
                  if (savingTimes || days.length === 0) return;
                  setSavingTimes(true);
                  setMessage(null);
                  try {
                    await api.saveSchedule(group.id, { weekdays: days, startLocal: start.trim() || null, endLocal: end.trim() || null, notes });
                    await load();
                    if (me?.business) await syncReminders(me.business);
                    setMessage("Posting times saved. Reminders use these days.");
                  } catch (err) {
                    setMessage(err instanceof Error ? err.message : "Could not save the posting times.");
                  } finally {
                    setSavingTimes(false);
                  }
                }} />
              </Card>

              {group.canEdit ? (
                <Card>
                  <Text style={{ fontFamily: serif, fontSize: 22 }}>Update group</Text>
                  <Text style={{ color: colors.muted, lineHeight: 20 }}>You can update this group’s details, including when it allows a post.</Text>
                  <Field label="Group name" value={group.name} onChangeText={(value) => setGroup({ ...group, name: value })} />
                  {towns.map((town, index) => (
                    <View key={index} style={{ gap: 8 }}>
                      <TownSearch label={index === 0 ? "Town" : `Town ${index + 1}`} value={town} onChange={(value) => setTowns((current) => current.map((item, itemIndex) => itemIndex === index ? value : item))} />
                      {towns.length > 1 ? <Button label="Remove town" kind="ghost" onPress={() => setTowns((current) => current.filter((_, itemIndex) => itemIndex !== index))} /> : null}
                    </View>
                  ))}
                  {towns.length < 12 ? <Button label="Add another town" kind="ghost" onPress={() => setTowns((current) => [...current, ""])} /> : null}
                  <Field label="County" value={group.county} onChangeText={(value) => setGroup({ ...group, county: value })} />
                  <Field label="Region" value={group.region} onChangeText={(value) => setGroup({ ...group, region: value })} />
                  <Field label="Member count" value={group.memberCount == null ? "" : String(group.memberCount)} onChangeText={(value) => setGroup({ ...group, memberCount: value.trim() ? Number(value) : null })} keyboardType="number-pad" />
                  <Field label="Business category" value={group.categories[0] ?? ""} onChangeText={(value) => setGroup({ ...group, categories: value.trim() ? [value] : [] })} />
                  <Field label="Community / audience" value={group.audience} onChangeText={(value) => setGroup({ ...group, audience: value })} />
                  <Field label="Allowed posting days" value={group.postingDays} onChangeText={(value) => setGroup({ ...group, postingDays: value })} />
                  <Field label="Posting frequency" value={group.postingFrequency} onChangeText={(value) => setGroup({ ...group, postingFrequency: value })} />
                  <Field label="Rules summary" value={group.ruleSummary} onChangeText={(value) => setGroup({ ...group, ruleSummary: value })} />
                  <Field label="Research notes" value={group.notes} onChangeText={(value) => setGroup({ ...group, notes: value })} />
                  <Button label="Save group details" onPress={async () => {
                    try {
                      await api.updateGroup(group.id, {
                        name: group.name,
                        city: towns.find((town) => town.trim()) ?? group.city,
                        cities: towns.map((town) => town.trim()).filter(Boolean),
                        county: group.county,
                        region: group.region,
                        memberCount: group.memberCount == null ? "" : String(group.memberCount),
                        category: group.categories[0] ?? "",
                        audience: group.audience,
                        postingDays: group.postingDays,
                        postingFrequency: group.postingFrequency,
                        rules: group.ruleSummary,
                        notes: group.notes,
                      });
                      await load();
                      setMessage("Group details saved.");
                    } catch (err) {
                      setMessage(err instanceof Error ? err.message : "Could not save the group details.");
                    }
                  }} />
                </Card>
              ) : (
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Only the person who added this group, or a publisher, can change the listing.</Text>
              )}
              {message ? <Text>{message}</Text> : null}
            </>
          ) : null}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}
