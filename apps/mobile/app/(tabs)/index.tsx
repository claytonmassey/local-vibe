import { useCallback, useState } from "react";
import { useFocusEffect, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { HomeDto } from "@marketmap/contracts";
import { civilWeekday } from "@marketmap/domain";
import { api } from "@/lib/api";
import { DayArt } from "@/components/day-art";
import { GroupThumb } from "@/components/group-thumb";
import { colors, PageScroll, Pill, Screen, serif, Status, Tap } from "@/components/ui";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function HomeScreen() {
  const [home, setHome] = useState<HomeDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    api.home().then(setHome).catch((err) => setError(err instanceof Error ? err.message : "Could not load home."));
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openTasks = home ? () => router.push({ pathname: "/today", params: { date: home.today } }) : undefined;
  const tasks = home ? home.plan.filter((item) => item.status !== "done").length : 0;
  const followed = home?.followed ?? [];
  const recommended = home?.recommended ?? [];

  return (
    <Screen>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <PageScroll>
          {(!home && !error) || error ? <Status loading={!home && !error} error={error} onRetry={load} skeleton="home" /> : null}
          {home && openTasks ? (
            <>
              <View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>{home.greeting}, {home.displayName}</Text>
                  <Ionicons name="sunny-outline" size={26} color={colors.ink} />
                </View>
                <Text style={{ color: colors.muted, marginTop: 4 }}>{home.businessName ? [home.businessName, home.businessCategory, home.businessTown].filter(Boolean).join(" · ") : "Your marketing hub"}</Text>
              </View>

              <View style={{ backgroundColor: colors.paper, borderRadius: 22, borderWidth: 1, borderColor: colors.line, overflow: "hidden", flexDirection: "row", minHeight: 210 }}>
                <View style={{ flex: 1.2, minWidth: 176, padding: 16, gap: 8, justifyContent: "center" }}>
                  <Text style={{ color: colors.olive, letterSpacing: 0.6, fontSize: 11, fontWeight: "700" }}>TODAY’S IDEA · {prettyDate(home.today).toUpperCase()}</Text>
                  <Text style={{ fontFamily: serif, fontSize: 26, lineHeight: 30, color: colors.ink }}>{home.theme.name}</Text>
                  <Text style={{ color: colors.muted, lineHeight: 20 }}>{home.theme.prompt}</Text>
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
                    <Tap onPress={() => router.push({ pathname: "/(tabs)/groups", params: { day: String(home.theme.weekday), draft: "1" } })} style={{ backgroundColor: colors.forest, borderRadius: 999, paddingHorizontal: 10, minHeight: 36, justifyContent: "center" }}>
                      <Text style={{ color: "#ffffff", fontWeight: "700", fontSize: 13 }}>Draft a post</Text>
                    </Tap>
                    <Tap onPress={() => router.push({ pathname: "/(tabs)/groups", params: { day: String(home.theme.weekday) } })} style={{ backgroundColor: colors.paper, borderRadius: 999, paddingHorizontal: 10, minHeight: 36, justifyContent: "center", borderWidth: 1, borderColor: colors.line }}>
                      <Text style={{ color: colors.ink, fontWeight: "700", fontSize: 13 }}>New idea</Text>
                    </Tap>
                  </View>
                </View>
                <View style={{ flex: 0.9, minWidth: 132, maxWidth: 168 }}>
                  <DayArt weekday={home.theme.weekday} size={132} fill />
                </View>
              </View>

              <View style={{ flexDirection: "row", gap: 8 }}>
                <Stat value={followed.length} label="Groups" onPress={() => router.push("/(tabs)/groups")} />
                <Stat value={home.counts.drafts} label="Drafts" onPress={() => router.push("/(tabs)/studio")} />
                <Stat value={tasks} label="Tasks" onPress={openTasks} />
              </View>

              <View style={{ gap: 10 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  <Text style={{ fontFamily: serif, fontSize: 24, color: colors.ink }}>This week</Text>
                  <Pressable onPress={() => router.push("/(tabs)/calendar")} hitSlop={8}>
                    <Text style={{ color: colors.forest, fontWeight: "700" }}>Open planner</Text>
                  </Pressable>
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  {home.week.map((day) => (
                    <Tap
                      key={day.date}
                      accessibilityLabel={`${day.weekdayShort} ${day.dayNumber}, ${day.theme}`}
                      onPress={() => router.push({ pathname: "/(tabs)/groups", params: { day: String(civilWeekday(day.date)) } })}
                      style={{ width: day.active ? 56 : 46, alignItems: "center", paddingVertical: 6, paddingHorizontal: 2, borderRadius: 16, backgroundColor: day.active ? colors.forest : "transparent" }}
                    >
                      <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 0.4, color: day.active ? "#e5e5e5" : colors.muted }}>{day.weekdayShort}</Text>
                      <Text style={{ fontSize: 16, fontWeight: "700", marginTop: 1, color: day.active ? "white" : colors.ink }}>{day.dayNumber}</Text>
                      <DayArt weekday={civilWeekday(day.date)} size={day.active ? 40 : 36} compact inverted={day.active} />
                    </Tap>
                  ))}
                </View>
              </View>

              <View style={{ gap: 10 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  <Text style={{ flex: 1, fontFamily: serif, fontSize: 24, color: colors.ink }} numberOfLines={1}>Groups you follow</Text>
                  <Pressable onPress={() => router.push("/(tabs)/groups")} hitSlop={8}>
                    <Text style={{ color: colors.forest, fontWeight: "700" }}>Find groups</Text>
                  </Pressable>
                </View>
                {followed.length === 0 ? (
                  <Text style={{ color: colors.muted, lineHeight: 21 }}>Join a group and it will show here. Recommendations use your town and business type.</Text>
                ) : (
                  <View style={[panel, { padding: 0, overflow: "hidden" }]}>
                    {followed.map((group, index) => (
                      <Pressable key={group.id} onPress={() => router.push({ pathname: "/groups/[id]", params: { id: group.id } })} style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 12, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line, flexDirection: "row", alignItems: "center" }}>
                        <GroupThumb name={group.name} city={group.city} image={group.image || `/group-covers/${group.id}`} round />
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}>{group.name}</Text>
                          <Text style={{ color: colors.muted, fontSize: 13 }}>{[group.city, group.postingLabel].filter(Boolean).join(" · ")}</Text>
                          {group.fixture ? <Text style={{ color: colors.clay, fontWeight: "700" }}>Fixture listing · demonstration data</Text> : null}
                        </View>
                        <Text style={{ color: colors.muted, fontSize: 20 }}>›</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>

              {followed.length === 0 && recommended.length > 0 ? (
                <View style={{ gap: 10 }}>
                  <Text style={{ fontFamily: serif, fontSize: 24, color: colors.ink }}>Recommended for you</Text>
                  <View style={[panel, { padding: 0, overflow: "hidden" }]}>
                    {recommended.map((group, index) => (
                      <Pressable key={group.id} onPress={() => router.push({ pathname: "/groups/[id]", params: { id: group.id } })} style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 12, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line, flexDirection: "row", alignItems: "center" }}>
                        <GroupThumb name={group.name} city={group.city} image={group.image || `/group-covers/${group.id}`} round />
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}>{group.name}</Text>
                          <Text style={{ color: colors.muted, fontSize: 13 }}>{group.city} · {group.reason}</Text>
                          {group.fixture ? <Text style={{ color: colors.clay, fontWeight: "700" }}>Fixture listing · demonstration data</Text> : null}
                        </View>
                        <Text style={{ color: colors.muted, fontSize: 20 }}>›</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}

              <View style={{ gap: 10 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  <Text style={{ flex: 1, fontFamily: serif, fontSize: 24, color: colors.ink }} numberOfLines={1}>Today’s tasks</Text>
                  <Pressable onPress={openTasks} hitSlop={8}>
                    <Text style={{ color: colors.forest, fontWeight: "700" }}>+ Add task</Text>
                  </Pressable>
                </View>
                {home.plan.length === 0 ? (
                  <View style={[panel, { flexDirection: "row", alignItems: "center", gap: 10 }]}>
                    <Ionicons name="checkmark-circle-outline" size={20} color={colors.muted} />
                    <Text style={{ color: colors.muted }}>No tasks for today</Text>
                  </View>
                ) : (
                  <View style={[panel, { padding: 0, overflow: "hidden" }]}>
                    {home.plan.map((item, index) => (
                      <Pressable key={item.id} onPress={openTasks} style={{ paddingHorizontal: 16, paddingVertical: 14, gap: 4, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line }}>
                        <Text style={{ color: colors.muted, fontSize: 13 }}>{item.timeLabel}</Text>
                        <Text style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}>{item.groupName}</Text>
                        <Pill label={item.statusLabel} tone={item.kind === "personal_reminder" ? "neutral" : item.promotionStatus} />
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>

              {home.notices.map((notice) => (
                <Pressable key={notice.id} onPress={() => openNotice(notice.href)}>
                  <Text style={{ color: notice.tone === "warning" ? colors.clay : colors.muted, lineHeight: 20 }}>{notice.text}</Text>
                </Pressable>
              ))}
            </>
          ) : null}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}

function Stat({ value, label, onPress }: { value: number; label: string; onPress: () => void }) {
  return (
    <Tap grow onPress={onPress} style={{ backgroundColor: colors.paper, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 12, minHeight: 68, borderWidth: 1, borderColor: colors.line, justifyContent: "center" }}>
      <Text style={{ fontSize: 22, fontWeight: "700", color: colors.ink }}>{value}</Text>
      <Text style={{ color: colors.muted, fontSize: 12, fontWeight: "700", marginTop: 4 }}>{label}</Text>
    </Tap>
  );
}

function prettyDate(iso: string): string {
  const weekday = WEEKDAYS[new Date(`${iso}T12:00:00Z`).getUTCDay()].slice(0, 3);
  const month = MONTHS[Number(iso.slice(5, 7)) - 1];
  return `${weekday}, ${month} ${Number(iso.slice(8))}`;
}

function openNotice(href: string) {
  if (href.startsWith("/groups/")) router.push({ pathname: "/groups/[id]", params: { id: href.slice("/groups/".length) } });
  else if (href === "/library") router.push("/library");
  else if (href === "/onboarding") router.push("/onboarding");
}

const panel = { backgroundColor: colors.paper, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: colors.line };
