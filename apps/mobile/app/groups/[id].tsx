import { useCallback, useEffect, useRef, useState } from "react";
import { addDays, civilToday, civilWeekday } from "@marketmap/domain";
import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { Animated, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import type { GroupDetailDto, GroupMemberDto } from "@marketmap/contracts";
import { api, apiBase } from "@/lib/api";
import { syncReminders } from "@/lib/reminders";
import { useSession } from "@/lib/session";
import { Button, Card, colors, Field, Flow, Screen, Status, Tap } from "@/components/ui";

function ease(progress: number) {
  const t = Math.min(1, Math.max(0, progress));
  return t * t * (3 - 2 * t);
}

function easedSegment(fromProgress: number, toProgress: number, fromValue: number, toValue: number, steps = 6) {
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    inputRange.push(fromProgress + (toProgress - fromProgress) * t);
    outputRange.push(fromValue + (toValue - fromValue) * ease(t));
  }
  return { inputRange, outputRange };
}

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
  const insets = useSafeAreaInsets();
  const [frameWidth, setFrameWidth] = useState(390);
  const [titleHeight, setTitleHeight] = useState(96);
  const [titleAtTop, setTitleAtTop] = useState(false);
  const { me } = useSession();
  const expandedHeader = insets.top + 6 + 44 + 32 + 148 + 18 + titleHeight + 6 + 20 + 10;
  const collapsedHeader = insets.top + 56;
  const collapseDistance = Math.max(1, expandedHeader - collapsedHeader);
  const progress = scrollY.interpolate({ inputRange: [0, collapseDistance], outputRange: [0, 1], extrapolate: "clamp" });
  const avatarEase = easedSegment(0, collapseDistance * 0.64, 0, 1);
  const titleShiftEase = easedSegment(collapseDistance * 0.06, collapseDistance * 0.62, 0, 1);
  const titleRiseEase = easedSegment(collapseDistance * 0.64, collapseDistance * 0.84, 0, 1);
  const fadeEase = easedSegment(0, collapseDistance * 0.32, 1, 0);
  const avatarMove = scrollY.interpolate({ inputRange: [...avatarEase.inputRange, collapseDistance], outputRange: [...avatarEase.outputRange, 1], extrapolate: "clamp" });
  const avatarSize = avatarMove.interpolate({ inputRange: [0, 1], outputRange: [148, 36] });
  const avatarRadius = avatarMove.interpolate({ inputRange: [0, 1], outputRange: [74, 18] });
  const avatarLeft = avatarMove.interpolate({ inputRange: [0, 1], outputRange: [(frameWidth - 148) / 2, 52] });
  const avatarTop = avatarMove.interpolate({ inputRange: [0, 1], outputRange: [insets.top + 82, insets.top + 10] });
  const fadeOut = scrollY.interpolate({ inputRange: fadeEase.inputRange, outputRange: fadeEase.outputRange, extrapolate: "clamp" });
  const titleShift = scrollY.interpolate({ inputRange: [0, ...titleShiftEase.inputRange, collapseDistance], outputRange: [0, ...titleShiftEase.outputRange, 1], extrapolate: "clamp" });
  const titleLeft = titleShift.interpolate({ inputRange: [0, 1], outputRange: [20, 98] });
  const titleRight = titleShift.interpolate({ inputRange: [0, 1], outputRange: [20, 96] });
  const titleFollowTop = insets.top + 60;
  const titleRestTop = insets.top + 82 + 148 + 14;
  const titleFollowEase = easedSegment(0, collapseDistance * 0.64, titleRestTop, titleFollowTop);
  const titleTop = scrollY.interpolate({
    inputRange: [...titleFollowEase.inputRange, ...titleRiseEase.inputRange.slice(1), collapseDistance],
    outputRange: [...titleFollowEase.outputRange, ...titleRiseEase.outputRange.slice(1).map((amount) => titleFollowTop + (insets.top + 16 - titleFollowTop) * amount), insets.top + 16],
    extrapolate: "clamp",
  });
  const titleSize = progress.interpolate({ inputRange: [0, 0.84, 1], outputRange: [28, 17, 17] });
  const titleLine = progress.interpolate({ inputRange: [0, 0.84, 1], outputRange: [32, 22, 22] });
  const headerFollowEase = easedSegment(0, collapseDistance * 0.64, expandedHeader, titleFollowTop + titleHeight + 12);
  const headerHeight = scrollY.interpolate({
    inputRange: [...headerFollowEase.inputRange, ...titleRiseEase.inputRange.slice(1), collapseDistance],
    outputRange: [...headerFollowEase.outputRange, ...titleRiseEase.outputRange.slice(1).map((amount) => (titleFollowTop + titleHeight + 12) + (collapsedHeader - (titleFollowTop + titleHeight + 12)) * amount), collapsedHeader],
    extrapolate: "clamp",
  });
  const placeTop = insets.top + 82 + 148 + 18 + Math.max(32, titleHeight - 28) + 6;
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
    setGroup(null); setAcknowledged({}); setMessage(null); setTitleHeight(96); setTitleAtTop(false); void load();
    return () => { requestNumber.current += 1; };
  }, [load]);
  useEffect(() => {
    const listener = scrollY.addListener(({ value }) => {
      const next = value >= collapseDistance * 0.8;
      setTitleAtTop((current) => (current === next ? current : next));
    });
    setTitleAtTop(false);
    return () => scrollY.removeListener(listener);
  }, [collapseDistance, scrollY]);

  return (
    <Screen>
      <Animated.View
        onLayout={(event) => setFrameWidth(event.nativeEvent.layout.width)}
        style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 3, height: headerHeight, backgroundColor: colors.cream, overflow: "hidden" }}
      >
        <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Tap accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="chevron-back" size={26} color={colors.ink} />
          </Tap>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            {group ? (
              <Tap accessibilityRole="button" accessibilityLabel="Change history and corrections" onPress={() => setHelpOpen(true)} style={{ width: 36, height: 44, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="help" size={16} color={colors.ink} />
              </Tap>
            ) : null}
            {group ? (
              <Tap accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push({ pathname: "/groups/[id]/settings", params: { id: group.id } })} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="settings-outline" size={24} color={colors.ink} />
              </Tap>
            ) : <View style={{ width: 44 }} />}
          </View>
        </View>
        {group ? (
          <>
            <Animated.View style={{ position: "absolute", left: avatarLeft, top: avatarTop, width: avatarSize, height: avatarSize, borderRadius: avatarRadius, overflow: "hidden", borderWidth: 3, borderColor: colors.ink }}>
              <GroupPortrait name={group.name} city={group.city} image={group.image} />
            </Animated.View>
            <Animated.View style={{ position: "absolute", top: Animated.add(avatarTop, avatarSize), left: 0, right: 0, alignItems: "center", opacity: fadeOut, transform: [{ translateY: -10 }] }}>
              <View style={{ backgroundColor: colors.ink, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
                <Text style={{ color: "#ffffff", fontWeight: "700", fontSize: 11 }}>{group.statusLabel}</Text>
              </View>
            </Animated.View>
            <Animated.View onLayout={(event) => setTitleHeight((current) => Math.max(current, Math.ceil(event.nativeEvent.layout.height) + 28))} style={{ position: "absolute", left: titleLeft, right: titleRight, top: titleTop }}>
              <Animated.Text numberOfLines={titleAtTop ? 1 : undefined} ellipsizeMode="tail" style={{ fontSize: titleSize, lineHeight: titleLine, color: colors.ink, fontWeight: "700", textAlign: titleAtTop ? "left" : "center" }}>{group.name}</Animated.Text>
            </Animated.View>
            <Animated.View pointerEvents="none" style={{ position: "absolute", left: 20, right: 20, top: placeTop, opacity: fadeOut }}>
              <Text style={{ color: colors.muted, fontSize: 15, textAlign: "center" }}>{group.locationLabel || group.city}</Text>
            </Animated.View>
          </>
        ) : null}
      </Animated.View>
      <Animated.ScrollView
        contentContainerStyle={{ paddingTop: expandedHeader, paddingBottom: 36 }}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false })}
      >
        <Flow style={{ gap: 0 }}>
          <View style={{ paddingHorizontal: 20, paddingTop: 8, gap: 18, backgroundColor: colors.cream }}>
          {(!group && !error) || error ? <Status loading={!group && !error} error={error} onRetry={load} skeleton="detail" /> : null}
          {group ? (
            <>
              <View style={{ gap: 12 }}>
                  <Text style={{ lineHeight: 22 }}>{group.ruleSummary}</Text>
                  {group.fixture ? <Text style={{ color: colors.muted }}>Fixture listing · demonstration data</Text> : null}
                  {group.correction ? <Text style={{ backgroundColor: "#f4f4f5", padding: 12, borderRadius: 12 }}>{group.correction}</Text> : null}
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    <DetailAction label={group.favorite ? "Joined" : "Join"} icon={group.favorite ? "checkmark" : "add"} primary={!group.favorite} onPress={async () => {
                      try {
                        if (group.favorite) await api.unfavorite(group.id);
                        else await api.favorite(group.id);
                        if (me?.business) await syncReminders(me.business);
                        load();
                      } catch (err) {
                        setMessage(err instanceof Error ? err.message : "Could not update this group.");
                      }
                    }} />
                    {group.url ? <DetailAction label="Facebook" icon="logo-facebook" onPress={() => Linking.openURL(group.url)} /> : null}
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

function GroupPortrait({ name, city, image }: { name: string; city: string; image: string }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [box, setBox] = useState(148);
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
    <View onLayout={(event) => setBox(event.nativeEvent.layout.width)} style={{ width: "100%", height: "100%", backgroundColor: ground, alignItems: "center", justifyContent: "center" }}>
      {photo ? <Image source={{ uri: photo }} style={{ width: "100%", height: "100%" }} /> : (
        <Text style={{ fontSize: Math.max(12, box * 0.28), lineHeight: Math.max(14, box * 0.32), color: ink, fontWeight: "700" }}>{initials(name)}</Text>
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

function DetailAction({ label, icon, onPress, primary = false }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; primary?: boolean }) {
  return (
    <Tap accessibilityRole="button" onPress={onPress} style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: primary ? colors.forest : colors.paper, borderWidth: 1, borderColor: primary ? colors.forest : colors.line }}>
      <Ionicons name={icon} size={16} color={primary ? "#ffffff" : colors.forest} />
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
