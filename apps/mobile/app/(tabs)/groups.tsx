import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect, router } from "expo-router";
import * as Linking from "expo-linking";
import { Ionicons } from "@expo/vector-icons";
import { Animated, Image, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GroupCardDto } from "@marketmap/contracts";
import { api, apiBase } from "@/lib/api";
import { syncReminders } from "@/lib/reminders";
import { useSession } from "@/lib/session";
import { AddGroupModal } from "@/components/add-group";
import { emptyGroupSearch, groupSearchActive, GroupsSearchModal, type GroupSearchFilters } from "@/components/groups-search";
import { useReduceMotion } from "@/components/motion";
import { colors, PageScroll, Pill, Screen, Status, Tap, Title } from "@/components/ui";

export default function GroupsScreen() {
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
  const scrollY = useRef(new Animated.Value(0)).current;
  const reduceMotion = useReduceMotion();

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

  useFocusEffect(useCallback(() => {
    void load();
    return () => { requestNumber.current += 1; };
  }, [load]));

  return (
    <Screen>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <PageScroll
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={(event) => scrollY.setValue(event.nativeEvent.contentOffset.y)}
        >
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
          {searching ? (
            <Tap accessibilityRole="button" onPress={() => setFilters(emptyGroupSearch)} style={{ alignSelf: "flex-start", minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", backgroundColor: colors.wash }}>
              <Text style={{ color: colors.ink, fontWeight: "700" }}>Clear search</Text>
            </Tap>
          ) : null}
          {(loading && !items) || error ? <Status loading={loading && !items} error={error} onRetry={() => { void load(); }} skeleton="list" /> : null}
          {(items || !loading) && !error ? (
            <>
              <Text style={{ color: colors.muted }}>{items?.length ?? 0} groups{searching ? " matching this search" : ""}{added.length ? ` · ${added.length} waiting for review` : ""}</Text>
              {items?.length === 0 && added.length === 0 ? <Text>No groups match. Try another name, town, or filter.</Text> : null}
              {followError ? <Text accessibilityRole="alert" style={{ color: colors.clay }}>{followError}</Text> : null}
              {added.map((group) => (
                <GroupCard
                  key={group.id}
                  group={group}
                  meta={`${group.locationLabel || group.city} · Waiting for approval${group.favorite ? " · Joined" : ""}`}
                  pending
                  scrollY={scrollY}
                  reduceMotion={reduceMotion}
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
                  scrollY={scrollY}
                  reduceMotion={reduceMotion}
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
        </PageScroll>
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
  scrollY,
  reduceMotion,
  onOpen,
  onFollow,
}: {
  group: GroupCardDto;
  meta: string;
  pending?: boolean;
  scrollY: Animated.Value;
  reduceMotion: boolean;
  onOpen: () => void;
  onFollow?: () => void;
}) {
  return (
    <View style={{ backgroundColor: colors.paper, borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: colors.line }}>
      <Tap accessibilityRole="button" onPress={onOpen}>
        <GroupCover name={group.name} city={group.city} image={group.image} scrollY={scrollY} reduceMotion={reduceMotion} />
        <View style={{ padding: 12, gap: 4 }}>
          <Text style={{ fontSize: 18, lineHeight: 22, color: colors.ink, fontWeight: "700" }}>{group.name}</Text>
          <Pill label={pending ? "Waiting for review" : group.statusLabel} tone={pending ? "unknown" : group.promotionStatus} />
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

const PALETTES = [
  ["#111111", "#e5e5e5"],
  ["#525252", "#ffffff"],
  ["#404040", "#f4f4f5"],
  ["#525252", "#ffffff"],
  ["#000000", "#e5e5e5"],
] as const;

function CardAction({ label, icon, onPress, primary = false }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; primary?: boolean }) {
  return (
    <Tap accessibilityRole="button" onPress={onPress} style={{ minHeight: 34, paddingHorizontal: 10, borderRadius: 999, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: primary ? colors.forest : colors.paper, borderWidth: 1, borderColor: primary ? colors.forest : colors.line }}>
      <Ionicons name={icon} size={16} color={primary ? "#ffffff" : colors.forest} />
      <Text style={{ color: primary ? "#ffffff" : colors.forest, fontWeight: "700" }}>{label}</Text>
    </Tap>
  );
}

function GroupCover({
  name,
  city,
  image,
  scrollY,
  reduceMotion,
}: {
  name: string;
  city: string;
  image: string;
  scrollY: Animated.Value;
  reduceMotion: boolean;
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
  const drift = reduceMotion ? 0 : scrollY.interpolate({ inputRange: [0, 480], outputRange: [0, -14], extrapolate: "clamp" });
  return (
    <View style={{ height: 72, backgroundColor: ground, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
      {photo ? (
        <Animated.Image source={{ uri: photo }} style={{ position: "absolute", top: -10, right: 0, left: 0, height: 82, transform: [{ translateY: drift }] }} />
      ) : (
        <>
          <Text style={{ fontSize: 22, lineHeight: 26, color: ink, fontWeight: "700", textAlign: "center" }}>{initials(name)}</Text>
          {city ? <Text style={{ marginTop: 2, color: ink, fontSize: 13, lineHeight: 16, textAlign: "center" }}>{city}</Text> : null}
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
