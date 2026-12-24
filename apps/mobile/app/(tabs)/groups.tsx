import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect, useLocalSearchParams, router } from "expo-router";
import * as Linking from "expo-linking";
import { Ionicons } from "@expo/vector-icons";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GroupCardDto } from "@marketmap/contracts";
import { api } from "@/lib/api";
import { syncReminders } from "@/lib/reminders";
import { useSession } from "@/lib/session";
import { AddGroupModal } from "@/components/add-group";
import { GroupThumb } from "@/components/group-thumb";
import { emptyGroupSearch, groupSearchActive, GroupsSearchModal, type GroupSearchFilters } from "@/components/groups-search";
import { colors, page, Pill, Screen, Status, Tap, Title } from "@/components/ui";

export default function GroupsScreen() {
  const params = useLocalSearchParams<{ day?: string }>();
  const [searchOpen, setSearchOpen] = useState(false);
  const [filters, setFilters] = useState<GroupSearchFilters>(emptyGroupSearch);
  const [filterOptions, setFilterOptions] = useState({ cities: [] as string[], categories: [] as string[], audiences: [] as string[] });
  const [items, setItems] = useState<GroupCardDto[] | null>(null);
  const [added, setAdded] = useState<GroupCardDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestNumber = useRef(0);
  const [addOpen, setAddOpen] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);
  const { me } = useSession();
  const searching = groupSearchActive(filters);
  const otherFilters = groupSearchActive({ ...filters, day: "" });

  const load = useCallback(async () => {
    const request = ++requestNumber.current;
    setError(null);
    setLoading(true);
    try {
      const result = await api.groups({
        q: filters.q || undefined,
        city: filters.city || undefined,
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
    } catch (err) {
      if (request === requestNumber.current) setError(err instanceof Error ? err.message : "Could not load groups.");
    } finally {
      if (request === requestNumber.current) setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const day = typeof params.day === "string" ? params.day : "";
    if (!day) return;
    setFilters((current) => (current.day === day ? current : { ...emptyGroupSearch, day }));
  }, [params.day]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { requestNumber.current += 1; };
  }, [load]));

  return (
    <Screen>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" stickyHeaderIndices={[1]} contentContainerStyle={page}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Title kicker="Facebook groups">Groups</Title>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Tap accessibilityRole="button" accessibilityLabel="Search groups" onPress={() => setSearchOpen(true)} style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: searching ? colors.forest : colors.paper, borderWidth: 1, borderColor: searching ? colors.forest : colors.line }}>
                <Ionicons name="search-outline" size={22} color={searching ? "#ffffff" : colors.forest} />
              </Tap>
              <Tap accessibilityRole="button" accessibilityLabel="Add group" onPress={() => setAddOpen(true)} style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.forest }}>
                <Ionicons name="add" size={24} color="#ffffff" />
              </Tap>
            </View>
          </View>
          <View style={{ backgroundColor: colors.cream, paddingVertical: 4 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {[{ label: "All", value: "" }, ...["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label, index) => ({ label, value: String(index) }))].map((day) => {
              const on = filters.day === day.value;
              return (
                <Tap
                  key={day.label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setFilters((current) => ({ ...current, day: day.value }))}
                  style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", backgroundColor: on ? colors.forest : colors.paper, borderWidth: 1, borderColor: on ? colors.forest : colors.line }}
                >
                  <Text style={{ color: on ? "#ffffff" : colors.ink, fontWeight: "700", fontSize: 14 }}>{day.label}</Text>
                </Tap>
              );
            })}
          </ScrollView>
          </View>
          {otherFilters ? (
            <Tap accessibilityRole="button" onPress={() => setFilters(emptyGroupSearch)} style={{ alignSelf: "flex-start", minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", backgroundColor: colors.wash }}>
              <Text style={{ color: colors.ink, fontWeight: "700" }}>Clear search</Text>
            </Tap>
          ) : null}
          {(loading && !items) || error ? <Status loading={loading && !items} error={error} onRetry={() => { void load(); }} skeleton="list" /> : null}
          {(items || !loading) && !error ? (
            <>
              <Text style={{ color: colors.muted }}>{items?.length ?? 0} {(items?.length ?? 0) === 1 ? "group" : "groups"}{filters.day ? ` posting ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][Number(filters.day)]}` : searching ? " matching this search" : ""}{added.length ? ` · ${added.length} waiting for review` : ""}</Text>
              {items?.length === 0 && added.length === 0 ? <Text>No groups match. Try another name, town, or filter.</Text> : null}
              {followError ? <Text accessibilityRole="alert" style={{ color: colors.clay }}>{followError}</Text> : null}
              {added.map((group) => (
                <GroupCard
                  key={group.id}
                  group={group}
                  meta={`${group.locationLabel || group.city} · Waiting for approval${group.favorite ? " · Joined" : ""}`}
                  pending
                  onOpen={() => router.push({ pathname: "/groups/[id]", params: { id: group.id } })}
                  onFollow={async () => {
                    setFollowError(null);
                    try {
                      if (group.favorite) await api.unfavorite(group.id);
                      else await api.favorite(group.id);
                      if (me?.business) await syncReminders(me.business);
                      await load();
                    } catch (err) {
                      setFollowError(err instanceof Error ? err.message : "Could not update this group.");
                    }
                  }}
                />
              ))}
              {items?.map((group) => (
                <GroupCard
                  key={group.id}
                  group={group}
                  meta={`${group.locationLabel || group.city} · ${group.distanceLabel} · ${members(group.memberCount)}${group.favorite ? " · Joined" : ""}`}
                  onOpen={() => router.push({ pathname: "/groups/[id]", params: { id: group.id } })}
                  onFollow={async () => {
                    setFollowError(null);
                    try {
                      if (group.favorite) await api.unfavorite(group.id);
                      else await api.favorite(group.id);
                      if (me?.business) await syncReminders(me.business);
                      await load();
                    } catch (err) {
                      setFollowError(err instanceof Error ? err.message : "Could not update this group.");
                    }
                  }}
                />
              ))}
            </>
          ) : null}
        </ScrollView>
        <AddGroupModal visible={addOpen} onClose={() => setAddOpen(false)} onAdded={() => load()} />
        <GroupsSearchModal
          visible={searchOpen}
          filters={filters}
          filterOptions={filterOptions}
          onClose={() => setSearchOpen(false)}
          onApply={(next) => {
            setFilters(next);
            setSearchOpen(false);
          }}
        />
      </SafeAreaView>
    </Screen>
  );
}

function members(count: number | null) {
  if (count == null) return "Count unknown";
  return `${count.toLocaleString("en-US")} members`;
}

function GroupCard({
  group,
  meta,
  pending,
  onOpen,
  onFollow,
}: {
  group: GroupCardDto;
  meta: string;
  pending?: boolean;
  onOpen: () => void;
  onFollow?: () => void;
}) {
  return (
    <View style={{ backgroundColor: colors.paper, borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: colors.line }}>
      <Tap accessibilityRole="button" onPress={onOpen}>
        <View style={{ padding: 12, gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <GroupThumb name={group.name} city={group.city} image={group.image || `/group-covers/${group.id}`} size={52} round />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ fontSize: 18, lineHeight: 22, color: colors.ink, fontWeight: "700" }}>{group.name}</Text>
              <Pill label={pending ? "Waiting for review" : group.statusLabel} tone={pending ? "unknown" : group.promotionStatus} />
            </View>
          </View>
          <Text style={{ color: colors.muted }}>{meta}</Text>
          {group.ruleSummary ? <Text style={{ lineHeight: 20 }} numberOfLines={1}>{group.ruleSummary}</Text> : null}
          {group.schedule ? <Text style={{ color: colors.forest, fontWeight: "700" }}>You can post {group.schedule.daysLabel} · {group.schedule.timeLabel}</Text> : null}
          {group.fixture ? <Text style={{ color: colors.muted }}>Fixture listing · demonstration data</Text> : null}
        </View>
      </Tap>
      <View style={{ paddingHorizontal: 12, paddingBottom: 12, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {onFollow ? <CardAction label={group.favorite ? "Joined" : "Join"} icon={group.favorite ? "checkmark" : "add"} primary={!group.favorite} onPress={onFollow} /> : null}
        {group.url ? <CardAction label="Facebook" icon="logo-facebook" onPress={() => { void Linking.openURL(group.url); }} /> : null}
        <CardAction label="Settings" icon="settings-outline" onPress={() => router.push({ pathname: "/groups/[id]/settings", params: { id: group.id } })} />
      </View>
    </View>
  );
}

function CardAction({ label, icon, onPress, primary = false }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; primary?: boolean }) {
  return (
    <Tap accessibilityRole="button" onPress={onPress} style={{ minHeight: 34, paddingHorizontal: 10, borderRadius: 999, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: primary ? colors.forest : colors.paper, borderWidth: 1, borderColor: primary ? colors.forest : colors.line }}>
      <Ionicons name={icon} size={16} color={primary ? "#ffffff" : colors.forest} />
      <Text style={{ color: primary ? "#ffffff" : colors.forest, fontWeight: "700" }}>{label}</Text>
    </Tap>
  );
}
