import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect, router } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GroupCardDto } from "@marketmap/contracts";
import { api } from "@/lib/api";
import { Button, Card, Chip, colors, Field, PageScroll, Pill, Screen, serif, Status, Tap, Title } from "@/components/ui";
const chips = [
  ["", "All"],
  ["business_ads", "Business ads"],
  ["local", "Local only"],
  ["favorites", "Favorites"],
];
type Filters = { city: string; category: string; audience: string; status: string; day: string; privacy: string; membership: string };
type FilterOptions = { cities: string[]; categories: string[]; audiences: string[] };
const emptyFilters: Filters = { city: "", category: "", audience: "", status: "", day: "", privacy: "", membership: "" };

export default function GroupsScreen() {
  const [searchText, setSearchText] = useState("");
  const [query, setQuery] = useState("");
  const [chip, setChip] = useState("");
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [filterOptions, setFilterOptions] = useState<FilterOptions>({ cities: [], categories: [], audiences: [] });
  const [items, setItems] = useState<GroupCardDto[] | null>(null);
  const [added, setAdded] = useState<GroupCardDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestNumber = useRef(0);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [city, setCity] = useState("");
  const [note, setNote] = useState("");
  const [image, setImage] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const previewTicket = useRef(0);

  const load = useCallback(async () => {
    const request = ++requestNumber.current;
    setError(null);
    setLoading(true);
    try {
      const result = await api.groups({ q: query, chip: chip || undefined, ...filters });
      if (request !== requestNumber.current) return;
      setItems(result.items);
      setAdded(result.added ?? []);
      setFilterOptions(result.filterOptions ?? optionsFrom(result.items));
    } catch (err) {
      if (request === requestNumber.current) setError(err instanceof Error ? err.message : "Could not load groups.");
    } finally {
      if (request === requestNumber.current) setLoading(false);
    }
  }, [chip, query, filters]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { requestNumber.current += 1; };
  }, [load]));

  useEffect(() => {
    const value = url.trim();
    if (value.length < 12) return;
    const ticket = ++previewTicket.current;
    const timer = setTimeout(() => {
      api.previewGroup(value).then((page) => {
        if (ticket !== previewTicket.current) return;
        if (page.name) setName((current) => current.trim() ? current : page.name!);
        if (page.city) setCity((current) => current.trim() ? current : page.city!);
        if (page.about) setNote((current) => current.trim() ? current : page.about!);
        if (page.image) setImage(page.image);
        const filled = [page.name ? "name" : "", page.city ? "town" : "", page.about ? "about" : "", page.image ? "cover" : ""].filter(Boolean);
        if (!page.name && !page.image) {
          const why = page.reach === "blocked" || page.reach === "login"
            ? "Facebook shows this server a login page."
            : "The request did not get the group page back.";
          setHint(`${why} Type the name and town, and add a cover photo. Preview v${page.version}.`);
        } else {
          setHint(`Filled the ${filled.join(", ") || "link"}. Preview v${page.version}.`);
        }
      }).catch((err) => {
        if (ticket === previewTicket.current) setHint(err instanceof Error ? err.message : "The preview did not return.");
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [url]);

  function selectFilter(key: keyof Filters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function clearFilters() {
    setFilters(emptyFilters);
    setChip("");
    setSearchText("");
    setQuery("");
  }

  const filterCount = Object.values(filters).filter(Boolean).length;
  return (
    <Screen>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <PageScroll keyboardShouldPersistTaps="handled">
          <Title kicker="Facebook groups">Find a local Facebook group.</Title>
          <Card>
            <Text style={{ fontFamily: serif, fontSize: 22 }}>Add a Facebook group</Text>
            <Text style={{ color: colors.muted, lineHeight: 20 }}>Paste the group link. The public name and about fill in when Facebook shares them. It stays not verified until the rules are checked.</Text>
            <Field label="Name" value={name} onChangeText={setName} placeholder="Group name" accessibilityLabel="Group name" />
            <Field label="Link" value={url} onChangeText={setUrl} autoCapitalize="none" placeholder="https://www.facebook.com/groups/…" accessibilityLabel="Facebook group URL" />
            <Field label="Town" value={city} onChangeText={setCity} placeholder="Town" accessibilityLabel="Group town" />
            <Field label="Rules you already know" value={note} onChangeText={setNote} placeholder="Optional" accessibilityLabel="Known rules, optional" />
            {hint ? <Text style={{ color: colors.muted, lineHeight: 20 }}>{hint}</Text> : null}
            <Button label={submitting ? "Adding…" : "Add group"} disabled={submitting} onPress={async () => {
              if (submitting) return;
              setSubmitting(true);
              setFormError(null);
              try {
                await api.submitGroup({ name, url, city, note, image });
                setName(""); setUrl(""); setCity(""); setNote(""); setImage(""); setHint(null);
                await load();
              } catch (err) {
                setFormError(err instanceof Error ? err.message : "Could not add that group.");
              } finally {
                setSubmitting(false);
              }
            }} />
            {formError ? <Text accessibilityRole="alert" style={{ color: colors.clay }}>{formError}</Text> : null}
          </Card>
          <View style={{ gap: 10 }}>
            <Field value={searchText} onChangeText={setSearchText} onSubmitEditing={() => setQuery(searchText.trim())} returnKeyType="search" placeholder="Search name, city or keyword" accessibilityLabel="Search groups" />
            <Button label="Search groups" kind="ghost" onPress={() => setQuery(searchText.trim())} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {chips.map(([value, label]) => (
              <Chip key={label} label={label} selected={chip === value} onPress={() => setChip(value)} />
            ))}
          </ScrollView>
          <Button label={`${showFilters ? "Hide" : "Show"} filters${filterCount ? ` (${filterCount})` : ""}`} kind="ghost" onPress={() => setShowFilters((current) => !current)} />
          {showFilters ? (
            <Card>
              <Text style={{ color: colors.muted, lineHeight: 20 }}>Business category describes who may promote. Community type describes the audience; check the group’s rules for eligibility.</Text>
              <FilterChoices label="Location" value={filters.city} options={filterOptions.cities.map((value) => ({ value, label: value }))} onChange={(value) => selectFilter("city", value)} />
              <FilterChoices label="Business category" value={filters.category} options={filterOptions.categories.map((value) => ({ value, label: value }))} onChange={(value) => selectFilter("category", value)} />
              <FilterChoices label="Community / audience type" value={filters.audience} options={filterOptions.audiences.map((value) => ({ value, label: audienceLabel(value) }))} onChange={(value) => selectFilter("audience", value)} />
              <FilterChoices label="Promotion status" value={filters.status} options={[
                { value: "confirmed_allowed", label: "Confirmed allowed" }, { value: "restricted", label: "Restricted" },
                { value: "not_allowed", label: "Not allowed" }, { value: "unknown", label: "Unknown" },
              ]} onChange={(value) => selectFilter("status", value)} />
              <FilterChoices label="Posting day" value={filters.day} options={["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((label, index) => ({ value: String(index), label }))} onChange={(value) => selectFilter("day", value)} />
              <FilterChoices label="Privacy" value={filters.privacy} options={[
                { value: "public", label: "Public" }, { value: "private", label: "Private" }, { value: "unknown", label: "Unknown" },
              ]} onChange={(value) => selectFilter("privacy", value)} />
              <FilterChoices label="Members" value={filters.membership} options={[
                { value: "under-5000", label: "Under 5,000" }, { value: "5000-15000", label: "5,000–15,000" }, { value: "15000-plus", label: "15,000+" },
              ]} onChange={(value) => selectFilter("membership", value)} />
              <Button label="Clear filters and search" kind="ghost" onPress={clearFilters} />
            </Card>
          ) : null}
          <Status loading={loading && !items} error={error} onRetry={() => { void load(); }} skeleton="list" />
          {(items || !loading) && !error ? (
            <>
              <Text style={{ color: colors.muted }}>{items?.length ?? 0} groups{added.length ? ` · ${added.length} submissions awaiting review` : ""}</Text>
              {items?.length === 0 && added.length === 0 ? <Text>No groups match. Clear a filter or search another town.</Text> : null}
              {added.map((group) => (
                <Tap key={group.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/groups/[id]", params: { id: group.id } })}>
                  <Card>
                    <Text style={{ fontFamily: serif, fontSize: 24 }}>{group.name}</Text>
                    <Text style={{ color: colors.muted }}>{group.city} · Not verified</Text>
                  </Card>
                </Tap>
              ))}
              {items?.map((group) => (
                <Tap key={group.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/groups/[id]", params: { id: group.id } })}>
                  <Card>
                    <Text style={{ fontFamily: serif, fontSize: 24 }}>{group.name}</Text>
                    {group.fixture ? <Text style={{ color: colors.clay, fontWeight: "700", marginVertical: 4 }}>Fixture listing · demonstration data</Text> : null}
                    <Text style={{ color: colors.muted }}>{group.city} · {group.distanceLabel}</Text>
                    <Text style={{ color: colors.muted }}>Business categories: {group.categories.join(", ") || "Unknown"}</Text>
                    <Text style={{ color: colors.muted }}>Community: {audienceLabel(group.audience)}</Text>
                    <Text style={{ lineHeight: 20 }}>{group.ruleSummary}</Text>
                    <Pill label={group.statusLabel} tone={group.promotionStatus} />
                  </Card>
                </Tap>
              ))}
            </>
          ) : null}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}

function audienceLabel(value: string) {
  return value.replaceAll("_", " ").replace(/^\w/, (letter) => letter.toUpperCase()) || "Unknown";
}

function optionsFrom(items: GroupCardDto[]): FilterOptions {
  const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return { cities: unique(items.map((group) => group.city)), categories: unique(items.flatMap((group) => group.categories)), audiences: unique(items.map((group) => group.audience)) };
}

function FilterChoices({ label, value, options, onChange }: { label: string; value: string; options: Array<{ value: string; label: string }>; onChange: (value: string) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.ink, fontWeight: "700" }}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {[{ value: "", label: "Any" }, ...options].map((option) => (
          <Chip key={option.value || "any"} label={option.label} selected={value === option.value} onPress={() => onChange(option.value)} />
        ))}
      </ScrollView>
    </View>
  );
}
