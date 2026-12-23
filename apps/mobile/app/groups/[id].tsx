import { useCallback, useEffect, useRef, useState } from "react";
import { addDays, civilToday, civilWeekday } from "@marketmap/domain";
import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { Animated, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GroupDetailDto, GroupMemberDto } from "@marketmap/contracts";
import { api, apiBase } from "@/lib/api";
import { syncReminders } from "@/lib/reminders";
import { useSession } from "@/lib/session";
import { useReduceMotion } from "@/components/motion";
import { Button, Card, colors, Field, Flow, Pill, Screen, Status, Tap } from "@/components/ui";

export default function GroupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [correction, setCorrection] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState<Record<string, boolean>>({});
  const [adding, setAdding] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const pendingAdd = useRef(false);
  const requestNumber = useRef(0);
  const scrollY = useRef(new Animated.Value(0)).current;
  const reduceMotion = useReduceMotion();
  const { me } = useSession();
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
      <Animated.ScrollView
        contentContainerStyle={{ paddingBottom: 36 }}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
      >
        <Flow style={{ gap: 0 }}>
          <View style={{ height: 240, backgroundColor: colors.forest, overflow: "hidden" }}>
            {group ? <GroupCover name={group.name} city={group.city} image={group.image} tall scrollY={scrollY} reduceMotion={reduceMotion} /> : null}
            <SafeAreaView edges={["top"]} style={{ position: "absolute", top: 0, left: 0, right: 0 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 10 }}>
                <Tap accessibilityRole="button" accessibilityLabel="Groups" onPress={() => router.back()} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.94)" }}>
                  <Text style={{ color: colors.ink, fontWeight: "700" }}>Groups</Text>
                </Tap>
                {group ? (
                  <Tap accessibilityRole="button" accessibilityLabel="Change history and corrections" onPress={() => setHelpOpen(true)} style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.94)" }}>
                    <Ionicons name="help" size={22} color={colors.forest} />
                  </Tap>
                ) : null}
              </View>
            </SafeAreaView>
          </View>
          <View style={{ paddingHorizontal: 20, paddingTop: 22, gap: 18, backgroundColor: colors.cream }}>
          {(!group && !error) || error ? <Status loading={!group && !error} error={error} onRetry={load} skeleton="detail" /> : null}
          {group ? (
            <>
              <View style={{ gap: 12 }}>
                  <Text style={{ color: colors.olive, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase", fontSize: 12 }}>{[group.locationLabel || group.city, group.county].filter(Boolean).join(" · ")}</Text>
                  <Pill label={group.statusLabel} tone={group.promotionStatus} />
                  <Text style={{ fontSize: 32, lineHeight: 36, color: colors.ink, fontWeight: "700" }}>{group.name}</Text>
                  <Text style={{ lineHeight: 22 }}>{group.ruleSummary}</Text>
                  {group.fixture ? <Text style={{ color: colors.muted }}>Fixture listing · demonstration data</Text> : null}
                  {group.correction ? <Text style={{ backgroundColor: "#f4f4f5", padding: 12, borderRadius: 12 }}>{group.correction}</Text> : null}
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    <DetailAction label={group.favorite ? "Joined" : "Join"} primary={!group.favorite} onPress={async () => {
                      try {
                        if (group.favorite) await api.unfavorite(group.id);
                        else await api.favorite(group.id);
                        if (me?.business) await syncReminders(me.business);
                        load();
                      } catch (err) {
                        setMessage(err instanceof Error ? err.message : "Could not update this group.");
                      }
                    }} />
                    {group.url ? <DetailAction label="Facebook" onPress={() => Linking.openURL(group.url)} /> : null}
                    <DetailAction label="Settings" onPress={() => router.push({ pathname: "/groups/[id]/settings", params: { id: group.id } })} />
                  </View>
                  {!group.url ? <Text>The direct link is part of the paid edition.</Text> : null}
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
                    <Text style={{ fontSize: 22, fontWeight: "700" }}>Rules</Text>
                    <Text style={{ color: colors.muted, lineHeight: 20 }}>What this group allows, and when it was last checked.</Text>
                  </View>
                </View>
                <Text style={{ lineHeight: 22, backgroundColor: colors.forest, color: "#ffffff", padding: 12, borderRadius: 14 }}>{group.ruleSummary}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                  <RuleFact icon="location-outline" label="ZIP codes" value={group.zips.join(", ") || "Unknown"} />
                  <RuleFact icon="storefront-outline" label="Business categories" value={group.categories.join(", ") || "Unknown"} />
                  <RuleFact icon="people-outline" label="Community" value={label(group.audience) || "Unknown"} />
                  <RuleFact icon="time-outline" label="Frequency" value={group.postingFrequency || "Not stated"} />
                  <RuleFact icon="checkmark-circle-outline" label="Approval" value={group.approvalRequired == null ? "Unknown" : group.approvalRequired ? "Required" : "Not required"} />
                  <RuleFact icon="calendar-outline" label="Rules checked" value={group.evidenceDate || "Unknown"} />
                </View>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>{group.evidenceSummary}</Text>
              </Card>

              <Card>
                <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
                  <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: colors.wash, alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name="people-outline" size={24} color={colors.forest} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 22, fontWeight: "700" }}>Members</Text>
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
                  <Text style={{ fontSize: 22, fontWeight: "700" }}>{window.timeLabel}</Text>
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

              {message && !helpOpen ? <Text>{message}</Text> : null}
            </>
          ) : null}
          </View>
        </Flow>
      </Animated.ScrollView>
        <Modal visible={helpOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setHelpOpen(false)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
              <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.olive, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase", fontSize: 12 }}>Facebook groups</Text>
                  <Text style={{ fontSize: 28, color: colors.ink, fontWeight: "700" }}>Change history</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setHelpOpen(false)} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper }}>
                  <Ionicons name="close" size={22} color={colors.ink} />
                </Pressable>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 40 }}>
                {(group?.history ?? []).length === 0 ? <Text style={{ color: colors.muted }}>No buyer-visible changes yet.</Text> : (group?.history ?? []).map((item) => (
                  <Text key={item.at + item.text} style={{ lineHeight: 20 }}>{item.at} — {item.text}</Text>
                ))}
                <Card>
                  <Text style={{ fontSize: 22, fontWeight: "700" }}>Send a correction</Text>
                  <Text style={{ color: colors.muted, lineHeight: 20 }}>Tell us what the current rules say. Eight characters or more.</Text>
                  <Field value={correction} onChangeText={setCorrection} multiline placeholder="What should be updated" />
                  <Button label="Send correction" disabled={!group || correction.trim().length < 8} onPress={async () => {
                    if (!group) return;
                    try {
                      await api.correct(group.id, correction.trim());
                      setCorrection("");
                      setMessage("Correction sent. It waits in the publisher queue.");
                    } catch (err) {
                      setMessage(err instanceof Error ? err.message : "Could not send the correction.");
                    }
                  }} />
                  {message ? <Text>{message}</Text> : null}
                </Card>
              </ScrollView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </Modal>
    </Screen>
  );
}

const PALETTES = [
  ["#111111", "#e5e5e5"],
  ["#525252", "#ffffff"],
  ["#404040", "#f4f4f5"],
  ["#525252", "#ffffff"],
  ["#000000", "#e5e5e5"],
] as const;

function GroupCover({
  name,
  city,
  image,
  tall = false,
  scrollY,
  reduceMotion = false,
}: {
  name: string;
  city: string;
  image: string;
  tall?: boolean;
  scrollY?: Animated.Value;
  reduceMotion?: boolean;
}) {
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
  const height = tall ? 240 : 112;
  const driftAmount = tall ? 18 : 0;
  const drift = scrollY && !reduceMotion
    ? scrollY.interpolate({ inputRange: [0, 280], outputRange: [0, -driftAmount], extrapolate: "clamp" })
    : 0;
  return (
    <View style={{ height, backgroundColor: ground, overflow: "hidden" }}>
      <Animated.View style={{ position: "absolute", left: 0, right: 0, top: -driftAmount, height: height + driftAmount, justifyContent: "flex-end", paddingHorizontal: 20, paddingBottom: 22, transform: [{ translateY: drift }] }}>
        {photo ? <Image source={{ uri: photo }} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} /> : (
          <>
            <Text style={{ fontSize: tall ? 52 : 36, lineHeight: tall ? 56 : 40, color: ink, fontWeight: "700" }}>{initials(name)}</Text>
            {tall && city ? <Text style={{ marginTop: 6, color: ink, fontSize: 16, lineHeight: 20 }}>{city}</Text> : null}
          </>
        )}
      </Animated.View>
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

function DetailAction({ label, onPress, primary = false }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Tap accessibilityRole="button" onPress={onPress} style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: primary ? colors.forest : colors.paper, borderWidth: 1, borderColor: primary ? colors.forest : colors.line }}>
      <Text style={{ color: primary ? "#ffffff" : colors.forest, fontWeight: "700" }}>{label}</Text>
    </Tap>
  );
}

function RuleFact({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={{ width: "47%", flexGrow: 1, backgroundColor: "#ffffff", borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 8 }}>
      <Ionicons name={icon} size={20} color={colors.forest} />
      <Text style={{ color: colors.muted, fontSize: 12 }}>{label}</Text>
      <Text style={{ color: colors.ink, fontWeight: "700", lineHeight: 20 }}>{value}</Text>
    </View>
  );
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
