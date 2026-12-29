import { useCallback, useEffect, useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GroupDetailDto } from "@marketmap/contracts";
import { BUSINESS_CATEGORIES, joinCategories, parseCategories } from "@marketmap/domain";
import { api } from "@/lib/api";
import { syncReminders } from "@/lib/reminders";
import { useSession } from "@/lib/session";
import { TownSearch } from "@/components/town-search";
import { BackLink, Button, Card, Chip, colors, Field, PageScroll, Screen, serif, Status } from "@/components/ui";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const FREQUENCIES = ["Daily", "Once a week", "Twice a week", "Special days"];

type SettingsTab = "you" | "place" | "rules" | "settings";

export default function GroupSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [tab, setTab] = useState<SettingsTab>("you");
  const [days, setDays] = useState<number[]>([]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [notes, setNotes] = useState("");
  const [savingTimes, setSavingTimes] = useState(false);
  const [savingListing, setSavingListing] = useState(false);
  const [name, setName] = useState("");
  const [towns, setTowns] = useState<string[]>([""]);
  const [county, setCounty] = useState("");
  const [region, setRegion] = useState("");
  const [zips, setZips] = useState("");
  const [memberCount, setMemberCount] = useState("");
  const [categories, setCategories] = useState<string[]>([]);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [audience, setAudience] = useState("");
  const [promotion, setPromotion] = useState("unknown");
  const [postingDays, setPostingDays] = useState("");
  const [postingFrequency, setPostingFrequency] = useState("");
  const [approvalRequired, setApprovalRequired] = useState<boolean | null>(null);
  const [privacy, setPrivacy] = useState("unknown");
  const [rules, setRules] = useState("");
  const [researchNotes, setResearchNotes] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [savingAdmin, setSavingAdmin] = useState(false);
  const requestNumber = useRef(0);

  const load = useCallback(async () => {
    if (!id) return;
    const request = ++requestNumber.current;
    setError(null);
    try {
      const next = await api.group(id);
      if (request === requestNumber.current) {
        setGroup(next);
        setName(next.name);
        setTowns(next.cities?.length ? next.cities : [next.city]);
        setCounty(next.county);
        setRegion(next.region);
        setZips(next.zips.join(", "));
        setMemberCount(next.memberCount == null ? "" : String(next.memberCount));
        setCategories(parseCategories(next.categories));
        setAudience(next.audience);
        setPromotion(next.promotionStatus);
        setPostingDays(next.postingDays);
        setPostingFrequency(next.postingFrequency);
        setApprovalRequired(next.approvalRequired);
        setPrivacy(next.privacy);
        setRules(next.ruleSummary);
        setResearchNotes(next.notes);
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

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: "you", label: "You" },
    ...(group?.canEdit ? [{ id: "place" as const, label: "Place" }, { id: "rules" as const, label: "Rules" }] : []),
    ...(group?.canManageAdmins || group?.canRemove ? [{ id: "settings" as const, label: "Settings" }] : []),
  ];

  function addCategory(value = categoryDraft) {
    setCategories((current) => parseCategories([...current, value]));
    setCategoryDraft("");
  }

  async function saveListing() {
    if (!group || savingListing) return;
    const selectedTowns = towns.map((town) => town.trim()).filter(Boolean);
    if (name.trim().length < 2 || !selectedTowns.length) {
      setTab("place");
      setMessage("Enter the group name and at least one town.");
      return;
    }
    setSavingListing(true);
    setMessage(null);
    try {
      await api.updateGroup(group.id, {
        name: name.trim(),
        city: selectedTowns[0] ?? group.city,
        cities: selectedTowns,
        county,
        region,
        zips,
        memberCount,
        category: joinCategories([...categories, categoryDraft]),
        audience,
        promotion: promotion === "confirmed_allowed" ? "yes" : promotion === "restricted" ? "conditional" : promotion === "not_allowed" ? "no" : "",
        postingDays,
        postingFrequency,
        approvalRequired: approvalRequired == null ? "" : approvalRequired ? "yes" : "no",
        privacy: privacy === "public" || privacy === "private" ? privacy : "",
        rules,
        notes: researchNotes,
      });
      await load();
      setMessage("Listing saved.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save the listing.");
    } finally {
      setSavingListing(false);
    }
  }

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <PageScroll keyboardShouldPersistTaps="handled">
          <BackLink
            label={group?.name || "Group"}
            fallback={id ? { pathname: "/groups/[id]", params: { id } } : "/(tabs)/groups"}
            onPress={() => {
              if (id) router.replace({ pathname: "/groups/[id]", params: { id } });
              else router.replace("/(tabs)/groups");
            }}
          />
          {(!group && !error) || error ? <Status loading={!group && !error} error={error} onRetry={load} skeleton="detail" /> : null}
          {group ? (
            <>
              <View style={{ gap: 6 }}>
                <Text style={{ color: colors.olive, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase", fontSize: 12 }}>Group settings</Text>
                <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>{group.name}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>
                  {group.canEdit ? "Your posting times stay on your account. Place and Rules update the listing. Settings holds admins and remove." : "Set the days and times this group can take your post."}
                </Text>
              </View>

              {tabs.length > 1 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {tabs.map((item) => {
                    const selected = tab === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        accessibilityRole="tab"
                        accessibilityState={{ selected }}
                        onPress={() => setTab(item.id)}
                        style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, justifyContent: "center", backgroundColor: selected ? colors.forest : colors.paper, borderWidth: 1, borderColor: selected ? colors.forest : colors.line }}
                      >
                        <Text style={{ color: selected ? "#ffffff" : colors.ink, fontWeight: "700" }}>{item.label}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}

              {tab === "you" ? (
                <Card>
                  <Text style={{ fontFamily: serif, fontSize: 22 }}>Your posting times</Text>
                  <Text style={{ color: colors.muted, lineHeight: 20 }}>These days and times are for your reminders. They do not change the group listing.</Text>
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
              ) : null}

              {tab === "place" && group.canEdit ? (
                <Card>
                  <Text style={{ fontFamily: serif, fontSize: 22 }}>Place</Text>
                  <Text style={{ color: colors.muted, lineHeight: 20 }}>Name the group and the towns it serves.</Text>
                  <Field label="Group name" value={name} onChangeText={setName} />
                  {towns.map((town, index) => (
                    <View key={index} style={{ gap: 8 }}>
                      <TownSearch label={index === 0 ? "Town" : `Town ${index + 1}`} value={town} onChange={(value) => setTowns((current) => current.map((item, itemIndex) => itemIndex === index ? value : item))} />
                      {towns.length > 1 ? <Button label="Remove town" kind="ghost" onPress={() => setTowns((current) => current.filter((_, itemIndex) => itemIndex !== index))} /> : null}
                    </View>
                  ))}
                  {towns.length < 12 ? <Button label="Add another town" kind="ghost" onPress={() => setTowns((current) => [...current, ""])} /> : null}
                  <Field label="County" value={county} onChangeText={setCounty} />
                  <Field label="Region" value={region} onChangeText={setRegion} />
                  <Field label="ZIP codes" value={zips} onChangeText={setZips} placeholder="77354, 77355" />
                  <Field label="Member count" value={memberCount} onChangeText={setMemberCount} keyboardType="number-pad" />
                  <View style={{ gap: 8 }}>
                    <Text style={{ color: colors.ink, fontWeight: "700" }}>Business categories</Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {BUSINESS_CATEGORIES.map((item) => (
                        <Chip
                          key={item}
                          label={item}
                          selected={categories.some((value) => value.toLowerCase() === item.toLowerCase())}
                          onPress={() => setCategories((current) => current.some((value) => value.toLowerCase() === item.toLowerCase()) ? current.filter((value) => value.toLowerCase() !== item.toLowerCase()) : parseCategories([...current, item]))}
                        />
                      ))}
                      {categories.filter((item) => !BUSINESS_CATEGORIES.some((value) => value.toLowerCase() === item.toLowerCase())).map((item) => (
                        <Chip key={item} label={item} selected onPress={() => setCategories((current) => current.filter((value) => value !== item))} />
                      ))}
                    </View>
                    <Field label="Add a category" value={categoryDraft} onChangeText={setCategoryDraft} placeholder="Portrait studio" />
                    <Button label="Add category" kind="ghost" disabled={!categoryDraft.trim()} onPress={() => addCategory()} />
                  </View>
                  <Field label="Community / audience" value={audience} onChangeText={setAudience} />
                  <Button label={savingListing ? "Saving…" : "Save listing"} disabled={savingListing} onPress={() => void saveListing()} />
                </Card>
              ) : null}

              {tab === "rules" && group.canEdit ? (
                <Card>
                  <Text style={{ fontFamily: serif, fontSize: 22 }}>Rules</Text>
                  <Text style={{ color: colors.muted, lineHeight: 20 }}>Record when this group allows a business post.</Text>
                  <ChoiceChips
                    label="Promotion allowed"
                    values={["Unknown", "Yes", "Conditional", "No"]}
                    selected={promotion === "confirmed_allowed" ? "Yes" : promotion === "restricted" ? "Conditional" : promotion === "not_allowed" ? "No" : "Unknown"}
                    onSelect={(label) => setPromotion(label === "Yes" ? "confirmed_allowed" : label === "Conditional" ? "restricted" : label === "No" ? "not_allowed" : "unknown")}
                  />
                  <ChoiceChips
                    label="Allowed posting days"
                    values={DAY_NAMES.map((day) => day.slice(0, 3))}
                    selected={DAY_NAMES.filter((day) => daySelected(postingDays, day)).map((day) => day.slice(0, 3))}
                    onSelect={(label) => {
                      const day = DAY_NAMES.find((item) => item.slice(0, 3) === label);
                      if (!day) return;
                      setPostingDays(toggleDay(postingDays, day));
                    }}
                  />
                  <ChoiceChips
                    label="Posting frequency"
                    values={["Unknown", ...FREQUENCIES]}
                    selected={FREQUENCIES.includes(postingFrequency) ? postingFrequency : "Unknown"}
                    onSelect={(label) => setPostingFrequency(label === "Unknown" ? "" : label)}
                  />
                  <ChoiceChips
                    label="Approval required"
                    values={["Unknown", "Yes", "No"]}
                    selected={approvalRequired == null ? "Unknown" : approvalRequired ? "Yes" : "No"}
                    onSelect={(label) => setApprovalRequired(label === "Unknown" ? null : label === "Yes")}
                  />
                  <ChoiceChips
                    label="Privacy"
                    values={["Unknown", "Public", "Private"]}
                    selected={privacy === "public" ? "Public" : privacy === "private" ? "Private" : "Unknown"}
                    onSelect={(label) => setPrivacy(label === "Public" ? "public" : label === "Private" ? "private" : "unknown")}
                  />
                  <Field label="Rules summary" value={rules} onChangeText={setRules} />
                  <Field label="Research notes" value={researchNotes} onChangeText={setResearchNotes} />
                  <Button label={savingListing ? "Saving…" : "Save listing"} disabled={savingListing} onPress={() => void saveListing()} />
                </Card>
              ) : null}

              {!group.canEdit ? (
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Only the person who added this group, a group admin, or a publisher can change the listing.</Text>
              ) : null}

              {tab === "settings" && (group.canManageAdmins || group.canRemove) ? (
                <Card>
                  <Text style={{ fontFamily: serif, fontSize: 22 }}>Settings</Text>
                  <Text style={{ color: colors.muted, lineHeight: 20 }}>Add other Posternia users as admins of this group. Admins can edit the listing and remove it.</Text>
                  {group.canManageAdmins ? (
                    <>
                      {group.admins.length === 0 ? <Text style={{ color: colors.muted }}>No admins are listed for this group yet.</Text> : null}
                      {group.admins.map((person) => (
                        <View key={person.id} style={{ gap: 4, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.line }}>
                          <Text style={{ color: colors.ink, fontWeight: "700" }}>{person.name}{person.owner ? " · Owner" : " · Admin"}</Text>
                          <Text style={{ color: colors.muted }}>{person.email}</Text>
                          {person.owner ? null : (
                            <Button
                              label="Remove admin"
                              kind="ghost"
                              onPress={() => {
                                void api.removeGroupAdmin(group.id, person.id).then(() => load()).catch((err) => {
                                  setMessage(err instanceof Error ? err.message : "Could not remove that admin.");
                                });
                              }}
                            />
                          )}
                        </View>
                      ))}
                      <Field label="Account email" value={adminEmail} onChangeText={setAdminEmail} placeholder="name@example.com" autoCapitalize="none" keyboardType="email-address" />
                      <Button
                        label={savingAdmin ? "Adding…" : "Add admin"}
                        disabled={savingAdmin || !adminEmail.trim()}
                        onPress={async () => {
                          if (savingAdmin || !adminEmail.trim()) return;
                          setSavingAdmin(true);
                          setMessage(null);
                          try {
                            await api.addGroupAdmin(group.id, adminEmail.trim());
                            setAdminEmail("");
                            await load();
                            setMessage("Admin added.");
                          } catch (err) {
                            setMessage(err instanceof Error ? err.message : "Could not add that admin.");
                          } finally {
                            setSavingAdmin(false);
                          }
                        }}
                      />
                    </>
                  ) : null}
                  {group.canRemove ? (
                    <>
                      <Text style={{ fontFamily: serif, fontSize: 22 }}>Remove group</Text>
                      <Text style={{ color: colors.muted, lineHeight: 20 }}>Take this listing out of Posternia. Follows and planned posts for this group are cleared.</Text>
                      <Button
                        label="Remove group"
                        kind="ghost"
                        onPress={() => Alert.alert("Remove this group?", `${group.name} will leave Posternia. People who follow it will lose the listing.`, [
                          { text: "Cancel", style: "cancel" },
                          { text: "Remove", style: "destructive", onPress: () => {
                            void api.removeGroup(group.id).then(() => {
                              router.replace("/(tabs)/groups");
                            }).catch((err) => {
                              setMessage(err instanceof Error ? err.message : "Could not remove that group.");
                            });
                          } },
                        ])}
                      />
                    </>
                  ) : null}
                </Card>
              ) : null}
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
