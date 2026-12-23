import { useCallback, useState } from "react";
import { MONTH_GLANCE, addDays, civilToday, civilWeekday, daysInMonth, monthKey, startOfWeekMonday, themeForDate, weekdayShort } from "@marketmap/domain";
import { useFocusEffect, router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { PlanItemDto } from "@marketmap/contracts";
import { api } from "@/lib/api";
import { Button, colors, PageScroll, Screen, Segmented, serif, SkeletonScreen, Title } from "@/components/ui";
import { useSession } from "@/lib/session";

type Marker = { posts: number; holiday: string | null; campaign: string | null };
type ViewName = "month" | "week" | "year";

export default function CalendarScreen() {
  const { me } = useSession();
  const zone = me?.business?.timeZone || "America/Chicago";
  const [view, setView] = useState<ViewName>("year");
  const [anchor, setAnchor] = useState(civilToday(zone));
  const [markers, setMarkers] = useState<Record<string, Marker>>({});
  const [plan, setPlan] = useState<PlanItemDto[]>([]);
  const [loaded, setLoaded] = useState(false);

  const range = rangeFor(view, anchor);

  const load = useCallback(() => {
    api.calendar(range.from, range.to).then((result) => {
      const next: Record<string, Marker> = {};
      for (const day of result.days) next[day.date] = day;
      setMarkers(next);
    }).catch(() => setMarkers({})).finally(() => setLoaded(true));
    if (view === "week" && me?.business) {
      api.plan(range.from, range.to).then((result) => setPlan(result.items)).catch(() => setPlan([]));
    } else {
      setPlan([]);
    }
  }, [range.from, range.to, view, me?.business]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const title = view === "year" ? anchor.slice(0, 4) : view === "week" ? `Week of ${range.from}` : monthKey(anchor);

  return (
    <Screen>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <PageScroll replayKey={view}>
          <View style={{ gap: 6 }}>
            <Title kicker="Marketing calendar">{view === "year" ? "Year at a glance" : title}</Title>
            {view === "year" ? <Text style={{ color: colors.muted, lineHeight: 20 }}>Major marketing days, holidays and campaigns.</Text> : null}
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable onPress={() => setAnchor(shift(anchor, view, -1))} style={navBtn}><Text style={navText}>Previous</Text></Pressable>
            <Pressable onPress={() => setAnchor(shift(anchor, view, 1))} style={navBtn}><Text style={navText}>Next</Text></Pressable>
          </View>
          <Segmented
            value={view}
            onChange={setView}
            options={[{ value: "month", label: "Month" }, { value: "week", label: "Week" }, { value: "year", label: "Year" }]}
          />
          <Button label="Networking and events" onPress={() => router.push("/events")} />
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Legend color={colors.forest} label="Post day" />
            <Legend color={colors.gold} label="Holiday" />
            <Legend color={colors.clay} label="Campaign" />
          </View>
          {loaded ? (
            <View key={view}>
              {view === "month" ? <MonthGrid anchor={anchor} markers={markers} today={civilToday(zone)} /> : null}
              {view === "week" ? <WeekBoard from={range.from} plan={plan} /> : null}
              {view === "year" ? <YearList year={anchor.slice(0, 4)} markers={markers} /> : null}
            </View>
          ) : <SkeletonScreen key="loading" variant="calendar" />}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}

function MonthGrid({ anchor, markers, today }: { anchor: string; markers: Record<string, Marker>; today: string }) {
  const days = daysInMonth(monthKey(anchor));
  const lead = civilWeekday(days[0]);
  const offset = lead === 0 ? 6 : lead - 1;
  return (
    <View>
      <View style={{ flexDirection: "row" }}>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <Text key={day} style={{ width: "14.28%", textAlign: "center", color: colors.muted, fontSize: 12 }}>{day}</Text>)}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {Array.from({ length: offset }, (_, index) => <View key={`e${index}`} style={{ width: "14.28%", height: 64 }} />)}
        {days.map((date) => {
          const marker = markers[date];
          return (
            <Pressable key={date} onPress={() => router.push({ pathname: "/today", params: { date } })} style={{ width: "14.28%", minHeight: 64, padding: 4, backgroundColor: date === today ? "#e7efe8" : "transparent", borderRadius: 8 }}>
              <Text style={{ fontWeight: "700", color: colors.ink }}>{Number(date.slice(8))}</Text>
              <View style={{ flexDirection: "row", gap: 3, marginTop: 4 }}>
                {marker?.posts ? <Dot color={colors.forest} /> : null}
                {marker?.holiday ? <Dot color={colors.gold} /> : null}
                {marker?.campaign ? <Dot color={colors.clay} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function WeekBoard({ from, plan }: { from: string; plan: PlanItemDto[] }) {
  const days = Array.from({ length: 7 }, (_, index) => addDays(from, index));
  return (
    <View style={{ gap: 8 }}>
      {days.map((date) => (
        <Pressable key={date} onPress={() => router.push({ pathname: "/today", params: { date } })} style={{ backgroundColor: colors.paper, borderRadius: 16, padding: 12 }}>
          <Text style={{ color: colors.olive, fontWeight: "700", fontSize: 12 }}>{weekdayShort(date).toUpperCase()} · {date}</Text>
          <Text style={{ fontFamily: serif, fontSize: 22 }}>{themeForDate(date).name}</Text>
          <Text style={{ color: colors.muted }}>{themeForDate(date).prompt}</Text>
          {plan.filter((item) => item.date === date).map((item) => <Text key={item.id} style={{ marginTop: 6 }}><Text style={{ fontWeight: "700" }}>{item.timeLabel}</Text> {item.groupName}</Text>)}
        </Pressable>
      ))}
    </View>
  );
}

function YearList({ year, markers }: { year: string; markers: Record<string, Marker> }) {
  return (
    <View style={{ gap: 8 }}>
      {MONTH_GLANCE.map((month) => {
        const key = `${year}-${String(month.month).padStart(2, "0")}`;
        const hits = Object.entries(markers).filter(([date, marker]) => date.startsWith(key) && (marker.holiday || marker.campaign || marker.posts));
        return (
          <Pressable key={month.month} onPress={() => router.push({ pathname: "/today", params: { date: `${key}-01` } })} style={{ flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: colors.paper, borderRadius: 18, padding: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: "#e7efe8", alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: colors.forest, fontWeight: "700" }}>{String(month.month).padStart(2, "0")}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: serif, fontSize: 24 }}>{month.name}</Text>
              <Text style={{ color: colors.muted }}>{month.summary}</Text>
              {hits.slice(0, 2).map(([date, marker]) => <Text key={date} style={{ color: colors.ink, marginTop: 2 }}>{marker.holiday || marker.campaign || `${marker.posts} planned`}</Text>)}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Dot color={color} />
      <Text style={{ color: colors.muted }}>{label}</Text>
    </View>
  );
}

function Dot({ color }: { color: string }) {
  return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />;
}

function rangeFor(view: ViewName, anchor: string) {
  if (view === "week") {
    const from = startOfWeekMonday(anchor);
    return { from, to: addDays(from, 6) };
  }
  if (view === "year") return { from: `${anchor.slice(0, 4)}-01-01`, to: `${anchor.slice(0, 4)}-12-31` };
  const days = daysInMonth(monthKey(anchor));
  return { from: days[0], to: days[days.length - 1] };
}

function shift(anchor: string, view: ViewName, direction: number) {
  if (view === "week") return addDays(anchor, direction * 7);
  if (view === "year") return `${Number(anchor.slice(0, 4)) + direction}${anchor.slice(4)}`;
  const [year, month] = anchor.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1 + direction, 1));
  return next.toISOString().slice(0, 10);
}

const navBtn = { flex: 1, minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: colors.line, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: "white" };
const navText = { color: colors.forest, fontWeight: "700" as const };
