import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect, useLocalSearchParams, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GroupCardDto } from "@marketmap/contracts";
import { civilToday, civilWeekday, dateForWeekday } from "@marketmap/domain";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { AddGroupModal } from "@/components/add-group";
import { DraftPostModal, PostsModal } from "@/components/draft-post-modal";
import { GroupThumb } from "@/components/group-thumb";
import { emptyGroupSearch, groupSearchActive, GroupsSearchModal, type GroupSearchFilters } from "@/components/groups-search";
import { KeyboardAvoid, KeyboardScrollView } from "@/components/keyboard";
import { colors, page, Screen, Status, Tap } from "@/components/ui";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function GroupsScreen() {
  const params = useLocalSearchParams<{ day?: string; draft?: string }>();
  const { me } = useSession();
  const [town, setTown] = useState(me?.business?.town ?? "");
  const [searchOpen, setSearchOpen] = useState(false);
  const [filters, setFilters] = useState<GroupSearchFilters>(emptyGroupSearch);
  const [filterOptions, setFilterOptions] = useState({ cities: [] as string[], categories: [] as string[], audiences: [] as string[] });
  const [nearby, setNearby] = useState<Array<{ town: string; miles: number; count: number }>>([]);
  const [items, setItems] = useState<GroupCardDto[] | null>(null);
  const [added, setAdded] = useState<GroupCardDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestNumber = useRef(0);
  const [addOpen, setAddOpen] = useState(false);
  const [draftOpen, setDraftOpen] = useState(false);
  const [postsOpen, setPostsOpen] = useState(false);
  const searching = groupSearchActive(filters);
  const otherFilters = groupSearchActive({ ...filters, day: "" });
  const originTown = filters.city || town || me?.business?.town || "";
  const radius = filters.radius || (filters.city ? "25" : "any");
  const place = [
    placeLabel(originTown || "Your town"),
    radius === "any" ? "" : `within ${radius} mi`,
  ].filter(Boolean).join(" · ");

  const load = useCallback(async () => {
    const request = ++requestNumber.current;
    setError(null);
    setLoading(true);
    try {
      const result = await api.groups({
        q: filters.q || undefined,
        city: filters.city || (radius !== "any" ? originTown : undefined) || undefined,
        radius: radius !== "any" ? radius : (filters.city ? "any" : undefined),
        category: filters.category || undefined,
        audience: filters.audience || undefined,
        status: filters.status || undefined,
        membership: filters.membership || undefined,
        day: filters.day || undefined,
        chip: filters.chip || undefined,
      });
      if (request !== requestNumber.current) return;
      setItems(result.items);
      setAdded(result.added ?? []);
      setFilterOptions(result.filterOptions ?? { cities: [], categories: [], audiences: [] });
      setNearby(result.nearby ?? []);
      const home = await api.home().catch(() => null);
      if (request === requestNumber.current && home?.businessTown) setTown(home.businessTown);
    } catch (err) {
      if (request === requestNumber.current) setError(err instanceof Error ? err.message : "Could not load groups.");
    } finally {
      if (request === requestNumber.current) setLoading(false);
    }
  }, [filters, originTown, radius]);

  useEffect(() => {
    const day = typeof params.day === "string" ? params.day : "";
    if (!day) return;
    setFilters((current) => (current.day === day ? current : { ...emptyGroupSearch, day }));
  }, [params.day]);

  useEffect(() => {
    if (params.draft === "1") setDraftOpen(true);
  }, [params.draft]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { requestNumber.current += 1; };
  }, [load]));

  const rows = [...added, ...(items ?? [])];
  const dayName = filters.day ? DAYS[Number(filters.day)] : "";
  const today = civilToday(me?.business?.timeZone || "America/Chicago");
  const draftDay = filters.day !== "" ? Number(filters.day) : civilWeekday(today);
  const draftDate = dateForWeekday(today, Number.isFinite(draftDay) ? draftDay : civilWeekday(today));

  return (
    <Screen>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <KeyboardAvoid>
        <KeyboardScrollView stickyHeaderIndices={[2]} contentContainerStyle={page}>
          <View style={{ gap: 8 }}>
            <Text numberOfLines={1} style={{ fontSize: 34, lineHeight: 38, color: colors.ink, fontWeight: "700" }}>Groups</Text>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Ionicons name="location-outline" size={16} color={colors.muted} />
                <Text style={{ color: colors.muted, fontWeight: "650", flex: 1 }}>{place}</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Tap accessibilityRole="button" accessibilityLabel="Post" onPress={() => setPostsOpen(true)} style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line }}>
                  <Text style={{ color: colors.ink, fontWeight: "700" }}>Post</Text>
                </Tap>
                <Tap accessibilityRole="button" accessibilityLabel="Add group" onPress={() => setAddOpen(true)} style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: colors.forest }}>
                  <Text style={{ color: "#ffffff", fontWeight: "700" }}>+ Add group</Text>
                </Tap>
              </View>
            </View>
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Tap grow accessibilityRole="button" accessibilityLabel="Search groups" onPress={() => setSearchOpen(true)} style={{ flex: 1, minHeight: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="search-outline" size={18} color={colors.muted} />
              <Text style={{ color: filters.q ? colors.ink : colors.muted, flex: 1 }}>{filters.q || "Search groups"}</Text>
            </Tap>
            <Tap accessibilityRole="button" accessibilityLabel="Filters" onPress={() => setSearchOpen(true)} style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: otherFilters ? colors.forest : colors.paper, borderWidth: 1, borderColor: otherFilters ? colors.forest : colors.line }}>
              <Ionicons name="options-outline" size={20} color={otherFilters ? "#ffffff" : colors.ink} />
            </Tap>
          </View>

          <View style={{ backgroundColor: colors.cream, paddingVertical: 4 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {[{ label: "All", value: "" }, ...["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((label, index) => ({ label, value: String(index) }))].map((day) => {
                const on = filters.day === day.value;
                return (
                  <Tap
                    key={day.label}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => setFilters((current) => ({ ...current, day: day.value }))}
                    style={{ minHeight: 36, minWidth: 36, paddingHorizontal: 10, borderRadius: 999, justifyContent: "center", alignItems: "center", backgroundColor: on ? colors.forest : colors.paper, borderWidth: 1, borderColor: on ? colors.forest : colors.line }}
                  >
                    <Text style={{ color: on ? "#ffffff" : colors.ink, fontWeight: "700", fontSize: 13 }}>{day.label}</Text>
                  </Tap>
                );
              })}
            </ScrollView>
          </View>

          {nearby.length ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.muted }}>Nearby towns</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {nearby.map((item) => {
                  const on = originTown.toLowerCase().includes(item.town.toLowerCase());
                  return (
                    <Tap
                      key={item.town}
                      accessibilityRole="button"
                      onPress={() => setFilters((current) => ({ ...current, city: item.town, radius: current.radius || "25" }))}
                      style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", backgroundColor: on ? colors.forest : colors.paper, borderWidth: 1, borderColor: on ? colors.forest : colors.line }}
                    >
                      <Text style={{ color: on ? "#ffffff" : colors.ink, fontWeight: "700", fontSize: 13 }}>{item.town} · {item.miles.toFixed(1)} mi</Text>
                    </Tap>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
          {otherFilters ? (
            <Tap accessibilityRole="button" onPress={() => setFilters(emptyGroupSearch)} style={{ alignSelf: "flex-start", minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", backgroundColor: colors.wash }}>
              <Text style={{ color: colors.ink, fontWeight: "700" }}>Clear search</Text>
            </Tap>
          ) : null}
          {(loading && !items) || error ? <Status loading={loading && !items} error={error} onRetry={() => { void load(); }} skeleton="list" /> : null}
          {(items || !loading) && !error ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <Text style={{ color: colors.muted, flex: 1 }}>
                  {rows.length} {rows.length === 1 ? "group" : "groups"}
                  {dayName ? ` on ${dayName}` : searching ? " matching this search" : ""}
                  {added.length ? ` · ${added.length} waiting for review` : ""}
                </Text>
                <Tap accessibilityRole="button" accessibilityLabel="Draft a post" onPress={() => setDraftOpen(true)} style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 999, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.blue, borderWidth: 1, borderColor: colors.blue }}>
                  <Ionicons name="create-outline" size={16} color="#ffffff" />
                  <Text style={{ color: "#ffffff", fontWeight: "700", fontSize: 13 }}>Draft a post</Text>
                </Tap>
              </View>
              {rows.length === 0 ? <Text>No groups match. Try another name, town, or filter.</Text> : null}
              {added.map((group) => (
                <GroupCard
                  key={group.id}
                  group={group}
                  pending
                  onOpen={() => router.push({ pathname: "/groups/[id]", params: { id: group.id } })}
                />
              ))}
              {items?.map((group) => (
                <GroupCard
                  key={group.id}
                  group={group}
                  onOpen={() => router.push({ pathname: "/groups/[id]", params: { id: group.id } })}
                />
              ))}
            </>
          ) : null}
        </KeyboardScrollView>
        </KeyboardAvoid>
        <AddGroupModal visible={addOpen} onClose={() => setAddOpen(false)} onAdded={() => load()} />
        <DraftPostModal visible={draftOpen} date={draftDate} onClose={() => setDraftOpen(false)} />
        <PostsModal visible={postsOpen} date={draftDate} onClose={() => setPostsOpen(false)} />
        <GroupsSearchModal
          visible={searchOpen}
          filters={filters}
          filterOptions={filterOptions}
          defaultTown={originTown}
          onClose={() => setSearchOpen(false)}
          onApply={(next) => {
            const city = next.city || (next.radius && next.radius !== "any" ? originTown : "");
            setFilters({ ...next, city, radius: city ? (next.radius || "25") : next.radius });
            setSearchOpen(false);
          }}
        />
      </SafeAreaView>
    </Screen>
  );
}

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function placeLabel(town: string) {
  const value = town.trim();
  if (!value || value === "Your town" || value.includes(",")) return value || "Your town";
  return `${value}, TX`;
}

function shortStatus(group: GroupCardDto) {
  if (group.correction || group.confidence === "low") return "Review group rules";
  if (group.promotionStatus === "confirmed_allowed") return "Business posts allowed";
  if (group.promotionStatus === "restricted") return "Business posts restricted";
  if (group.promotionStatus === "not_allowed") return "Business posts not allowed";
  return "Review group rules";
}

function timeOfDay(start: string | null) {
  if (!start) return "";
  const hour = Number(start.slice(0, 2));
  if (!Number.isFinite(hour)) return "";
  if (hour < 12) return "mornings";
  if (hour < 17) return "afternoons";
  return "evenings";
}

function shortDays(weekdays: number[]) {
  const labels = weekdays.filter((day) => day >= 0 && day <= 6).map((day) => DAY_SHORT[day]);
  if (labels.length === 0) return "";
  if (labels.length === 1) return DAY_LONG[weekdays[0]] ?? labels[0];
  if (labels.length === 2) return `${labels[0]} & ${labels[1]}`;
  return labels.join(", ");
}

function scheduleCopy(group: GroupCardDto) {
  if (group.correction || group.confidence === "low") return { primary: "Schedule unconfirmed", secondary: "" };
  if (group.promotionStatus === "not_allowed") {
    const first = group.ruleSummary.trim().split(/(?<=\.)\s/)[0]?.replace(/\.$/, "") || "Personal items only";
    return { primary: first, secondary: "" };
  }
  const window = group.windows[0];
  if (window?.weekdays.length) {
    const days = shortDays(window.weekdays);
    const when = timeOfDay(window.startLocal);
    const primary = [days, when].filter(Boolean).join(" ");
    const secondary = group.postingFrequency
      || (/promo thread/i.test(group.ruleSummary) ? "Community promo thread" : "")
      || (group.approvalRequired || group.joinAccess === "admin_approval" ? "Admin approval required" : "")
      || (window.maxPerWeek === 1 ? "1 post per week" : window.maxPerWeek > 1 ? `${window.maxPerWeek} posts per week` : "");
    return { primary: primary || "Schedule unconfirmed", secondary };
  }
  const postingDays = group.postingDays.trim();
  if (postingDays && !/^no specific date$/i.test(postingDays)) {
    return { primary: postingDays, secondary: group.postingFrequency || (group.approvalRequired || group.joinAccess === "admin_approval" ? "Admin approval required" : "") };
  }
  if (group.approvalRequired || group.joinAccess === "admin_approval") return { primary: "Admin approval required", secondary: group.postingFrequency };
  return { primary: "Schedule unconfirmed", secondary: "" };
}

function GroupCard({
  group,
  pending,
  onOpen,
}: {
  group: GroupCardDto;
  pending?: boolean;
  onOpen: () => void;
}) {
  const countyName = group.county.replace(/ County$/i, "").trim();
  const county = countyName && !(group.locationLabel || group.city).toLowerCase().includes(countyName.toLowerCase()) ? `${countyName} County` : "";
  const place = [group.locationLabel || group.city, county, group.distanceLabel, group.memberCount != null ? `${group.memberCount.toLocaleString("en-US")} members` : "Count unknown"].filter(Boolean).join(" · ");
  const schedule = scheduleCopy(group);
  return (
    <Tap accessibilityRole="button" onPress={onOpen} style={{ backgroundColor: colors.paper, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <GroupThumb name={group.name} city={group.city} image={group.image || `/group-covers/${group.id}`} size={48} round />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ fontSize: 16, lineHeight: 20, color: colors.ink, fontWeight: "700" }}>{group.name}</Text>
          <Text style={{ color: colors.muted, fontSize: 13 }}>{place}{group.favorite ? " · Joined" : ""}{pending ? " · Waiting for approval" : ""}</Text>
        </View>
        <Text style={{ color: colors.muted, fontSize: 22, lineHeight: 24 }}>›</Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Ionicons name={pending || group.correction || group.confidence === "low" || group.promotionStatus === "unknown" ? "help-circle-outline" : group.promotionStatus === "not_allowed" ? "ban-outline" : group.promotionStatus === "restricted" ? "lock-closed-outline" : "checkmark-circle-outline"} size={16} color={colors.muted} />
        <Text style={{ color: colors.ink, fontWeight: "650" }}>{pending ? "Waiting for review" : shortStatus(group)}</Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <Ionicons name="calendar-outline" size={16} color={colors.muted} style={{ marginTop: 2 }} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.ink, fontWeight: "650" }}>{schedule.primary}</Text>
          {schedule.secondary ? <Text style={{ color: colors.muted, marginTop: 2 }} numberOfLines={2}>{schedule.secondary}</Text> : null}
        </View>
      </View>
      {group.fixture ? <Text style={{ color: colors.muted, fontWeight: "700" }}>Fixture listing · demonstration data</Text> : null}
    </Tap>
  );
}
