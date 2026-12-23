import { useCallback, useEffect, useRef, useState } from "react";
import { addDays, civilToday, civilWeekday } from "@marketmap/domain";
import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GroupDetailDto, GroupMemberDto } from "@marketmap/contracts";
import { api, apiBase } from "@/lib/api";
import { syncReminders } from "@/lib/reminders";
import { useSession } from "@/lib/session";
import { BackLink, Button, Card, Chip, colors, Field, PageScroll, Pill, Screen, serif, Status } from "@/components/ui";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function GroupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [correction, setCorrection] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState<Record<string, boolean>>({});
  const [adding, setAdding] = useState<string | null>(null);
  const pendingAdd = useRef(false);
  const requestNumber = useRef(0);
  const { me } = useSession();
  const [days, setDays] = useState<number[]>([]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [notes, setNotes] = useState("");
  const [savingTimes, setSavingTimes] = useState(false);
  const [editing, setEditing] = useState(false);
  const [towns, setTowns] = useState<string[]>([""]);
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
      if (request === requestNumber.current) setError(err instanceof Error ? err.message : "Could not open the group.");
    }
  }, [id]);
  useEffect(() => {
    setGroup(null); setAcknowledged({}); setMessage(null); setEditing(false); void load();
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
              <View style={{ borderRadius: 24, overflow: "hidden", backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line }}>
                <GroupCover name={group.name} city={group.city} image={group.image} />
                <View style={{ padding: 16, gap: 10 }}>
                  <Text style={{ color: colors.olive, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase", fontSize: 12 }}>{[group.locationLabel || group.city, group.county].filter(Boolean).join(" · ")}</Text>
                  <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>{group.name}</Text>
                  <Pill label={group.statusLabel} tone={group.promotionStatus} />
                  {group.fixture ? <Text style={{ color: colors.clay, fontWeight: "700" }}>Fixture listing · demonstration data</Text> : null}
                  <Text style={{ lineHeight: 22 }}>{group.ruleSummary}</Text>
                  {group.correction ? <Text style={{ backgroundColor: "#f6ead0", padding: 12, borderRadius: 12 }}>{group.correction}</Text> : null}
                  {group.url ? <Button label="Open on Facebook" onPress={() => Linking.openURL(group.url)} /> : <Text>The direct link is part of the paid edition.</Text>}
                  <Button label={group.favorite ? "Joined" : "Join"} kind="ghost" onPress={async () => {
                    try {
                      if (group.favorite) await api.unfavorite(group.id);
                      else await api.favorite(group.id);
                      if (me?.business) await syncReminders(me.business);
                      load();
                    } catch (err) {
                      setMessage(err instanceof Error ? err.message : "Could not update this group.");
                    }
                  }} />
                  {group.canEdit ? <Button label="Update group" onPress={() => setEditing(true)} /> : null}
                </View>
              </View>

              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                <Fact icon="people-outline" label="Facebook members" value={group.memberCount == null ? "Count unknown" : `${group.memberCount.toLocaleString()} members`} />
                <Fact icon="location-outline" label="Place" value={`${group.locationLabel || group.city} · ${group.distanceLabel}`} />
                <Fact icon="lock-closed-outline" label="Access" value={`${label(group.privacy)} · ${label(group.joinAccess)}`} />
                <Fact icon="calendar-outline" label="Posting" value={group.postingDays || group.schedule?.daysLabel || "Days not stated"} />
              </View>

              <Card>
                <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
                  <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: colors.wash, alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name="document-text-outline" size={24} color={colors.forest} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: serif, fontSize: 22 }}>Rules</Text>
                    <Text style={{ color: colors.muted, lineHeight: 20 }}>What this group allows, and when it was last checked.</Text>
                  </View>
                </View>
                <Text style={{ lineHeight: 22 }}>{group.ruleSummary}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>ZIP codes: {group.zips.join(", ") || "Unknown"}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Business categories: {group.categories.join(", ") || "Unknown"}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Community: {label(group.audience) || "Unknown"}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Frequency: {group.postingFrequency || "Not stated"}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Approval: {group.approvalRequired == null ? "Unknown" : group.approvalRequired ? "Required" : "Not required"}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Rules checked: {group.evidenceDate || "Unknown"}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>{group.evidenceSummary}</Text>
              </Card>

              <Card>
                <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
                  <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: colors.wash, alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name="time-outline" size={24} color={colors.forest} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: serif, fontSize: 22 }}>When you can post</Text>
                    <Text style={{ color: colors.muted, lineHeight: 20 }}>Join this group in Posternia, then set the days and times it allows a post.</Text>
                  </View>
                </View>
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

              <Card>
                <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
                  <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: colors.wash, alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name="people-outline" size={24} color={colors.forest} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: serif, fontSize: 22 }}>Members</Text>
                    <Text style={{ color: colors.muted, lineHeight: 20 }}>{group.memberCount == null ? "Facebook count unknown" : `${group.memberCount.toLocaleString()} on Facebook`}. The list below is businesses that joined in Posternia.</Text>
                  </View>
                </View>
                {(group.members ?? []).length === 0 ? (
                  <Text style={{ color: colors.muted, lineHeight: 20 }}>No businesses have joined this group in Posternia yet.</Text>
                ) : (group.members ?? []).map((member) => <MemberRow key={member.id} member={member} />)}
              </Card>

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

              {group.canEdit ? (
                <Card>
                  <Pressable accessibilityRole="button" onPress={() => setEditing((current) => !current)} style={{ minHeight: 44, justifyContent: "center" }}>
                    <Text style={{ fontFamily: serif, fontSize: 22 }}>{editing ? "Hide group details" : "Edit group details"}</Text>
                  </Pressable>
                  {editing ? (
                    <>
                      <Text style={{ color: colors.muted, lineHeight: 20 }}>You added this group, so you can update its details, including when it allows a post.</Text>
                      <Field label="Group name" value={group.name} onChangeText={(value) => setGroup({ ...group, name: value })} />
                      {towns.map((town, index) => (
                        <View key={index} style={{ gap: 8 }}>
                          <Field label={index === 0 ? "Town" : `Town ${index + 1}`} value={town} onChangeText={(value) => setTowns((current) => current.map((item, itemIndex) => itemIndex === index ? value : item))} />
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
                    </>
                  ) : null}
                </Card>
              ) : null}

              <View style={{ gap: 8, paddingTop: 4 }}>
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

const PALETTES = [
  ["#1e4a37", "#e7d7b2"],
  ["#5d6840", "#f3ecdf"],
  ["#8c4638", "#f6ead0"],
  ["#a67c3d", "#fbf7f1"],
  ["#132e23", "#d7e4dc"],
] as const;

function GroupCover({ name, city, image }: { name: string; city: string; image: string }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const uri = image ? (image.startsWith("http") ? image : `${apiBase()}${image}`) : "";
  useEffect(() => {
    if (!uri) return;
    let cancel = false;
    fetch(uri).then((response) => {
      const type = response.headers.get("content-type") || "";
      if (!cancel && response.ok && type.startsWith("image/") && !type.includes("svg")) setPhoto(uri);
    }).catch(() => undefined);
    return () => { cancel = true; };
  }, [uri]);
  const [ground, ink] = PALETTES[hash(name + city) % PALETTES.length];
  return (
    <View style={{ height: 188, backgroundColor: ground, justifyContent: "flex-end", padding: 16 }}>
      {photo ? <Image source={{ uri: photo }} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} /> : (
        <>
          <Text style={{ fontFamily: serif, fontSize: 52, color: ink }}>{initials(name)}</Text>
          <Text style={{ fontFamily: serif, fontSize: 18, color: ink }}>{city}</Text>
        </>
      )}
    </View>
  );
}

function initials(name: string) {
  return name.split(/\s+/).map((word) => word.replace(/[^A-Za-z]/g, "")[0] ?? "").filter(Boolean).slice(0, 2).join("").toUpperCase() || "PL";
}

function hash(value: string) {
  let total = 0;
  for (const char of value) total = (total + char.charCodeAt(0) * 17) % 997;
  return total;
}

function Fact({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={{ width: "48%", flexGrow: 1, backgroundColor: colors.paper, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 8 }}>
      <Ionicons name={icon} size={20} color={colors.forest} />
      <Text style={{ color: colors.muted, fontSize: 12 }}>{label}</Text>
      <Text style={{ color: colors.ink, fontWeight: "700", lineHeight: 20 }}>{value}</Text>
    </View>
  );
}

function MemberRow({ member }: { member: GroupMemberDto }) {
  const letters = member.name.split(/\s+/).map((word) => word.replace(/[^A-Za-z]/g, "")[0] ?? "").filter(Boolean).slice(0, 2).join("").toUpperCase() || "PL";
  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line }}>
      <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.forest, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: colors.cream, fontWeight: "700" }}>{letters}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontWeight: "700", color: colors.ink }}>{member.name}{member.you ? " · You" : ""}</Text>
        <Text style={{ color: colors.muted }}>{[member.town, member.category].filter(Boolean).join(" · ") || "Local business"}</Text>
        {member.fixture ? <Text style={{ color: colors.clay, fontWeight: "700" }}>Fixture listing · demonstration data</Text> : null}
      </View>
    </View>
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
