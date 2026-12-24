import { useCallback, useEffect, useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GroupDetailDto } from "@marketmap/contracts";
import { api } from "@/lib/api";
import { syncReminders } from "@/lib/reminders";
import { useSession } from "@/lib/session";
import { townsWithinRadius } from "@marketmap/domain";
import { TownSearch } from "@/components/town-search";
import { BackLink, Button, Card, Chip, colors, Field, PageScroll, Screen, serif, Status } from "@/components/ui";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const COVER_RADII = ["5", "10", "15", "25", "50"];
const FREQUENCIES = ["Daily", "Once a week", "Twice a week", "Special days"];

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
  const [coverage, setCoverage] = useState("15");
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
                  <View style={{ gap: 8 }}>
                    <Text style={{ color: colors.ink, fontWeight: "700" }}>Coverage radius</Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {COVER_RADII.map((miles) => (
                        <Chip key={miles} label={`${miles} mi`} selected={coverage === miles} onPress={() => setCoverage(miles)} />
                      ))}
                    </View>
                  </View>
                  {towns[0]?.trim() ? (
                    <View style={{ gap: 8 }}>
                      <Text style={{ color: colors.muted }}>Towns within {coverage} miles of {towns[0]}</Text>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        {townsWithinRadius(towns[0], Number(coverage)).filter((item) => !towns.some((town) => town.toLowerCase().includes(item.town.toLowerCase()))).map((item) => (
                          <Chip
                            key={item.town}
                            label={`${item.town} · ${item.miles.toFixed(1)} mi`}
                            onPress={() => setTowns((current) => current.filter((town) => town.trim()).length >= 12 ? current : [...current.filter((town) => town.trim()), item.town])}
                          />
                        ))}
                      </View>
                    </View>
                  ) : <Text style={{ color: colors.muted }}>Pick a town to see nearby towns in this radius.</Text>}
                  <Field label="County" value={group.county} onChangeText={(value) => setGroup({ ...group, county: value })} />
                  <Field label="Region" value={group.region} onChangeText={(value) => setGroup({ ...group, region: value })} />
                  <Field label="ZIP codes" value={group.zips.join(", ")} onChangeText={(value) => setGroup({ ...group, zips: value.split(/[,;\s]+/).map((item) => item.trim()).filter(Boolean) })} placeholder="77354, 77355" />
                  <Field label="Member count" value={group.memberCount == null ? "" : String(group.memberCount)} onChangeText={(value) => setGroup({ ...group, memberCount: value.trim() ? Number(value) : null })} keyboardType="number-pad" />
                  <Field label="Business category" value={group.categories[0] ?? ""} onChangeText={(value) => setGroup({ ...group, categories: value.trim() ? [value] : [] })} />
                  <Field label="Community / audience" value={group.audience} onChangeText={(value) => setGroup({ ...group, audience: value })} />
                  <ChoiceChips
                    label="Promotion allowed"
                    values={["Unknown", "Yes", "Conditional", "No"]}
                    selected={group.promotionStatus === "confirmed_allowed" ? "Yes" : group.promotionStatus === "restricted" ? "Conditional" : group.promotionStatus === "not_allowed" ? "No" : "Unknown"}
                    onSelect={(label) => setGroup({ ...group, promotionStatus: label === "Yes" ? "confirmed_allowed" : label === "Conditional" ? "restricted" : label === "No" ? "not_allowed" : "unknown" })}
                  />
                  <ChoiceChips
                    label="Allowed posting days"
                    values={DAY_NAMES.map((day) => day.slice(0, 3))}
                    selected={DAY_NAMES.filter((day) => daySelected(group.postingDays, day)).map((day) => day.slice(0, 3))}
                    onSelect={(label) => {
                      const day = DAY_NAMES.find((item) => item.slice(0, 3) === label);
                      if (!day) return;
                      setGroup({ ...group, postingDays: toggleDay(group.postingDays, day) });
                    }}
                  />
                  <ChoiceChips
                    label="Posting frequency"
                    values={["Unknown", ...FREQUENCIES]}
                    selected={FREQUENCIES.includes(group.postingFrequency) ? group.postingFrequency : "Unknown"}
                    onSelect={(label) => setGroup({ ...group, postingFrequency: label === "Unknown" ? "" : label })}
                  />
                  <Field label="Posting frequency details" value={group.postingFrequency} onChangeText={(value) => setGroup({ ...group, postingFrequency: value })} placeholder="Daily or special days" />
                  <ChoiceChips
                    label="Approval required"
                    values={["Unknown", "Yes", "No"]}
                    selected={group.approvalRequired == null ? "Unknown" : group.approvalRequired ? "Yes" : "No"}
                    onSelect={(label) => setGroup({ ...group, approvalRequired: label === "Unknown" ? null : label === "Yes" })}
                  />
                  <ChoiceChips
                    label="Privacy"
                    values={["Unknown", "Public", "Private"]}
                    selected={group.privacy === "public" ? "Public" : group.privacy === "private" ? "Private" : "Unknown"}
                    onSelect={(label) => setGroup({ ...group, privacy: label === "Public" ? "public" : label === "Private" ? "private" : "unknown" })}
                  />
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
                        zips: group.zips.join(", "),
                        memberCount: group.memberCount == null ? "" : String(group.memberCount),
                        category: group.categories[0] ?? "",
                        audience: group.audience,
                        promotion: group.promotionStatus === "confirmed_allowed" ? "yes" : group.promotionStatus === "restricted" ? "conditional" : group.promotionStatus === "not_allowed" ? "no" : "",
                        postingDays: group.postingDays,
                        postingFrequency: group.postingFrequency,
                        approvalRequired: group.approvalRequired == null ? "" : group.approvalRequired ? "yes" : "no",
                        privacy: group.privacy === "public" || group.privacy === "private" ? group.privacy : "",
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

function ChoiceChips({
  label,
  values,
  selected,
  onSelect,
}: {
  label: string;
  values: string[];
  selected: string | string[];
  onSelect: (value: string) => void;
}) {
  const selectedValues = Array.isArray(selected) ? selected : [selected];
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.ink, fontWeight: "700" }}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {values.map((value) => (
          <Chip key={value} label={value} selected={selectedValues.includes(value)} onPress={() => onSelect(value)} />
        ))}
      </View>
    </View>
  );
}

function daySelected(current: string, day: string) {
  const lower = current.toLowerCase();
  return lower.includes(day.toLowerCase()) || new RegExp(`\\b${day.slice(0, 3).toLowerCase()}\\b`).test(lower);
}

function toggleDay(current: string, day: string) {
  const selected = DAY_NAMES.filter((item) => daySelected(current, item));
  const next = selected.includes(day) ? selected.filter((item) => item !== day) : [...selected, day];
  return DAY_NAMES.filter((item) => next.includes(item)).join(", ");
}
