import { useCallback, useState } from "react";
import { useFocusEffect, router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { HomeDto } from "@marketmap/contracts";
import { api } from "@/lib/api";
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
          <Status loading={!home && !error} error={error} onRetry={load} skeleton="home" />
          {home && openTasks ? (
            <>
              <View>
                <Text style={{ color: colors.olive, letterSpacing: 1.3, fontSize: 11, fontWeight: "700" }}>{prettyDate(home.today).toUpperCase()}</Text>
                <Text style={{ fontFamily: serif, fontSize: 34, lineHeight: 38, color: colors.ink, marginTop: 4 }}>Hi {home.displayName}</Text>
                <Text style={{ color: colors.muted, marginTop: 4 }}>{home.businessName ? [home.businessName, home.businessCategory, home.businessTown].filter(Boolean).join(" · ") : "Your marketing hub"}</Text>
              </View>

              <Tap onPress={openTasks} style={panel}>
                <Text style={{ color: colors.olive, letterSpacing: 1.2, fontSize: 11, fontWeight: "700" }}>TODAY</Text>
                <Text style={{ fontFamily: serif, fontSize: 28, lineHeight: 32, marginTop: 6, color: colors.ink }}>{home.theme.name}</Text>
                <Text style={{ color: colors.muted, marginTop: 8, lineHeight: 21 }}>{home.theme.prompt}</Text>
                <View style={{ alignSelf: "flex-start", marginTop: 14, backgroundColor: colors.forest, borderRadius: 999, paddingHorizontal: 14, minHeight: 36, justifyContent: "center" }}>
                  <Text style={{ color: "#f6f1e7", fontWeight: "700" }}>Open the day</Text>
                </View>
              </Tap>

              <View style={[panel, { flexDirection: "row", paddingVertical: 6, paddingHorizontal: 0 }]}>
                <Stat value={followed.length} label="Groups" onPress={() => router.push("/(tabs)/groups")} />
                <View style={{ width: 1, backgroundColor: colors.line, marginVertical: 12 }} />
                <Stat value={home.counts.drafts} label="Drafts" onPress={() => router.push("/(tabs)/studio")} />
                <View style={{ width: 1, backgroundColor: colors.line, marginVertical: 12 }} />
                <Stat value={tasks} label="Tasks" onPress={openTasks} />
              </View>

              <View style={{ gap: 10 }}>
                <Text style={{ fontFamily: serif, fontSize: 24, color: colors.ink }}>This week</Text>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  {home.week.map((day) => (
                    <Tap
                      key={day.date}
                      accessibilityLabel={`${day.weekdayShort} ${day.dayNumber}, ${day.theme}`}
                      onPress={() => router.push({ pathname: "/today", params: { date: day.date } })}
                      style={{ width: 42, alignItems: "center", paddingVertical: 8, borderRadius: 16, backgroundColor: day.active ? colors.forest : "transparent" }}
                    >
                      <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 0.4, color: day.active ? "#e7d7b2" : colors.muted }}>{day.weekdayShort}</Text>
                      <Text style={{ fontSize: 18, fontWeight: "700", marginTop: 2, color: day.active ? "white" : colors.ink }}>{day.dayNumber}</Text>
                      <View style={{ width: 4, height: 4, borderRadius: 2, marginTop: 4, backgroundColor: day.hasPlan ? (day.active ? "#e7d7b2" : colors.gold) : "transparent" }} />
                    </Tap>
                  ))}
                </View>
              </View>

              <View style={{ gap: 10 }}>
                <Text style={{ fontFamily: serif, fontSize: 24, color: colors.ink }}>Groups you follow</Text>
                {followed.length === 0 ? (
                  <Text style={{ color: colors.muted, lineHeight: 21 }}>Join a group and it will show here. Recommendations use your town and business type.</Text>
                ) : (
                  <View style={[panel, { padding: 0, overflow: "hidden" }]}>
                    {followed.map((group, index) => (
                      <Pressable key={group.id} onPress={() => router.push({ pathname: "/groups/[id]", params: { id: group.id } })} style={{ padding: 14, gap: 4, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line }}>
                        <Text style={{ fontFamily: serif, fontSize: 20, color: colors.ink }}>{group.name}</Text>
                        <Text style={{ color: colors.muted, fontSize: 13 }}>{group.city} · {group.postingLabel}</Text>
                        {group.fixture ? <Text style={{ color: colors.clay, fontWeight: "700" }}>Fixture listing · demonstration data</Text> : null}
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
                      <Pressable key={group.id} onPress={() => router.push({ pathname: "/groups/[id]", params: { id: group.id } })} style={{ padding: 14, gap: 4, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line }}>
                        <Text style={{ fontFamily: serif, fontSize: 20, color: colors.ink }}>{group.name}</Text>
                        <Text style={{ color: colors.muted, fontSize: 13 }}>{group.city} · {group.reason}</Text>
                        {group.fixture ? <Text style={{ color: colors.clay, fontWeight: "700" }}>Fixture listing · demonstration data</Text> : null}
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}

              {home.plan.length === 0 ? (
                <Text style={{ color: colors.muted, lineHeight: 21 }}>Nothing is on today’s plan yet.</Text>
              ) : (
                <View style={[panel, { padding: 0, overflow: "hidden" }]}>
                  {home.plan.map((item, index) => (
                    <Pressable key={item.id} onPress={openTasks} style={{ padding: 14, gap: 4, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line }}>
                      <Text style={{ color: colors.muted, fontSize: 13 }}>{item.timeLabel}</Text>
                      <Text style={{ fontFamily: serif, fontSize: 20, color: colors.ink }}>{item.groupName}</Text>
                      <Pill label={item.statusLabel} tone={item.kind === "personal_reminder" ? "neutral" : item.promotionStatus} />
                    </Pressable>
                  ))}
                </View>
              )}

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
    <Tap grow onPress={onPress} style={{ alignItems: "center", paddingVertical: 14, gap: 2 }}>
      <Text style={{ fontSize: 24, fontWeight: "700", color: colors.ink }}>{value}</Text>
      <Text style={{ color: colors.muted, fontSize: 12, fontWeight: "700" }}>{label}</Text>
    </Tap>
  );
}

function prettyDate(iso: string): string {
  const weekday = WEEKDAYS[new Date(`${iso}T12:00:00Z`).getUTCDay()];
  const month = MONTHS[Number(iso.slice(5, 7)) - 1];
  return `${weekday} · ${month} ${Number(iso.slice(8))}`;
}

function openNotice(href: string) {
  if (href.startsWith("/groups/")) router.push({ pathname: "/groups/[id]", params: { id: href.slice("/groups/".length) } });
  else if (href === "/library") router.push("/library");
  else if (href === "/onboarding") router.push("/onboarding");
}

const panel = { backgroundColor: colors.paper, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: colors.line };
