import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect, router } from "expo-router";
import * as Linking from "expo-linking";
import { Image, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GroupCardDto } from "@marketmap/contracts";
import { api, apiBase } from "@/lib/api";
import { syncReminders } from "@/lib/reminders";
import { useSession } from "@/lib/session";
import { AddGroupModal } from "@/components/add-group";
import { Button, colors, Field, PageScroll, Pill, Screen, serif, Status, Tap, Title } from "@/components/ui";

export default function GroupsScreen() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<GroupCardDto[] | null>(null);
  const [added, setAdded] = useState<GroupCardDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestNumber = useRef(0);
  const [addOpen, setAddOpen] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);
  const { me } = useSession();

  const load = useCallback(async () => {
    const request = ++requestNumber.current;
    setError(null);
    setLoading(true);
    try {
      const result = await api.groups({ q: query || undefined });
      if (request !== requestNumber.current) return;
      setItems(result.items);
      setAdded(result.added ?? []);
    } catch (err) {
      if (request === requestNumber.current) setError(err instanceof Error ? err.message : "Could not load groups.");
    } finally {
      if (request === requestNumber.current) setLoading(false);
    }
  }, [query]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { requestNumber.current += 1; };
  }, [load]));

  return (
    <Screen>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <PageScroll keyboardShouldPersistTaps="handled">
          <Title kicker="Facebook groups">Groups</Title>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button label={searchOpen ? "Hide search" : "Search groups"} kind="ghost" onPress={() => setSearchOpen((current) => !current)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Add group" onPress={() => setAddOpen(true)} />
            </View>
          </View>
          {searchOpen ? (
            <View style={{ gap: 10 }}>
              <Field value={searchText} onChangeText={setSearchText} onSubmitEditing={() => setQuery(searchText.trim())} returnKeyType="search" placeholder="Name, city or keyword" accessibilityLabel="Search groups" />
              <Button label="Search" onPress={() => setQuery(searchText.trim())} />
              {query ? <Button label="Clear search" kind="ghost" onPress={() => { setSearchText(""); setQuery(""); }} /> : null}
            </View>
          ) : null}
          <Status loading={loading && !items} error={error} onRetry={() => { void load(); }} skeleton="list" />
          {(items || !loading) && !error ? (
            <>
              <Text style={{ color: colors.muted }}>{items?.length ?? 0} groups{query ? ` matching “${query}”` : ""}{added.length ? ` · ${added.length} waiting for review` : ""}</Text>
              {items?.length === 0 && added.length === 0 ? <Text>No groups match. Try another name or town.</Text> : null}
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
        </PageScroll>
        <AddGroupModal visible={addOpen} onClose={() => setAddOpen(false)} onAdded={() => load()} />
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
    <View style={{ backgroundColor: colors.paper, borderRadius: 22, overflow: "hidden", borderWidth: 1, borderColor: colors.line }}>
      <Tap accessibilityRole="button" onPress={onOpen}>
        <GroupCover name={group.name} city={group.city} image={group.image} />
        <View style={{ padding: 16, gap: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
            <Text style={{ flex: 1, fontFamily: serif, fontSize: 26, lineHeight: 30, color: colors.ink }}>{group.name}</Text>
            <Pill label={pending ? "Not verified" : group.statusLabel} tone={pending ? "unknown" : group.promotionStatus} />
          </View>
          <Text style={{ color: colors.muted }}>{meta}</Text>
          {group.fixture ? <Text style={{ color: colors.clay, fontWeight: "700" }}>Fixture listing · demonstration data</Text> : null}
          {group.ruleSummary ? <Text style={{ lineHeight: 20 }}>{group.ruleSummary}</Text> : null}
          {group.schedule ? <Text style={{ color: colors.forest, fontWeight: "700" }}>You can post {group.schedule.daysLabel} · {group.schedule.timeLabel}</Text> : null}
        </View>
      </Tap>
      <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 10 }}>
        {group.url ? <Button label="Open on Facebook" kind="ghost" onPress={() => { void Linking.openURL(group.url); }} /> : null}
        {onFollow ? <Button label={group.favorite ? "Joined" : "Join"} onPress={onFollow} /> : null}
        {group.canEdit ? <Button label="Update group" kind="ghost" onPress={onOpen} /> : null}
        {group.favorite ? <Button label={group.schedule ? "Edit posting times" : "Set posting times"} kind="ghost" onPress={onOpen} /> : null}
      </View>
    </View>
  );
}

const PALETTES = [
  ["#1e4a37", "#e7d7b2"],
  ["#5d6840", "#f3ecdf"],
  ["#8c4638", "#f6ead0"],
  ["#a67c3d", "#fbf7f1"],
  ["#132e23", "#d7e4dc"],
] as const;

function GroupCover({ name, city, image }: { name: string; city: string; image: string }) {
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
  return (
    <View style={{ height: 168, backgroundColor: ground, justifyContent: "flex-end", padding: 16 }}>
      {photo ? <Image source={{ uri: photo }} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} /> : (
        <>
          <Text style={{ fontFamily: serif, fontSize: 52, color: ink }}>{initials(name)}</Text>
          <Text style={{ fontFamily: serif, fontSize: 18, color: ink }}>{city}</Text>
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
