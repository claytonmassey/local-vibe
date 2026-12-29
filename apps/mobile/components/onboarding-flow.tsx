import { useState } from "react";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import type { RecommendedGroupDto } from "@marketmap/contracts";
import { BUSINESS_CATEGORIES, joinCategories, parseCategories } from "@marketmap/domain";
import { api } from "@/lib/api";
import { syncReminders } from "@/lib/reminders";
import { useSession } from "@/lib/session";
import { ReminderTimeFields } from "@/components/reminder-time";
import { Button, CheckRow, Chip, colors, Field, serif } from "@/components/ui";

const TOWNS = ["Magnolia", "The Woodlands", "Tomball", "Montgomery", "Conroe"];
const ZONES = [
  ["America/Chicago", "Central"],
  ["America/New_York", "Eastern"],
  ["America/Denver", "Mountain"],
  ["America/Los_Angeles", "Pacific"],
] as const;

export function OnboardingFlow() {
  const { refresh } = useSession();
  const [step, setStep] = useState(0);
  const [town, setTown] = useState("Magnolia");
  const [zip, setZip] = useState("77354");
  const [timeZone, setTimeZone] = useState("America/Chicago");
  const [businessName, setBusinessName] = useState("");
  const [categories, setCategories] = useState<string[]>(["Photography"]);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [reminders, setReminders] = useState(true);
  const [time, setTime] = useState("08:00");
  const [groups, setGroups] = useState<RecommendedGroupDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function save() {
    const savedCategories = parseCategories([...categories, categoryDraft]);
    if (town.trim().length < 2 || !/^\d{5}$/.test(zip.trim()) || !businessName.trim() || !savedCategories.length) {
      setError("Add the town, ZIP, business name, and business type.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await api.saveProfile({
        businessName: businessName.trim(),
        category: joinCategories(savedCategories),
        town: town.trim(),
        zip: zip.trim(),
        timeZone,
        offerings: "",
        audience: "",
        serviceArea: "",
        hours: "",
        contact: "",
        boundaries: "",
        tone: "Friendly",
        remindersOptIn: reminders,
      });
      const profile = await api.saveNotifications({ enabled: reminders, windows: true, personal: false, time });
      await refresh();
      if (profile.business) await syncReminders(profile.business);
      const recommended = await api.recommendations();
      setGroups(recommended.items);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setPending(false);
    }
  }

  if (step === 3) {
    return (
      <View style={{ gap: 14 }}>
        <Text style={{ color: colors.olive, letterSpacing: 1.2, fontSize: 12, fontWeight: "700" }}>GROUPS FOR YOU</Text>
        <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>Join a few local groups.</Text>
        <Text style={{ color: colors.muted, lineHeight: 21 }}>These listings match {town} and {joinCategories(categories)}. Joined groups show on Home, and this phone can remind you on posting days.</Text>
        {groups.length === 0 ? <Text style={{ color: colors.muted }}>No close matches yet. You can search the full directory next.</Text> : groups.map((group) => (
          <View key={group.id} style={{ backgroundColor: colors.paper, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.line, gap: 8 }}>
            <Pressable onPress={() => router.push({ pathname: "/groups/[id]", params: { id: group.id } })}>
              <Text style={{ fontFamily: serif, fontSize: 22, color: colors.ink }}>{group.name}</Text>
              <Text style={{ color: colors.muted }}>{group.city} · {group.reason}</Text>
              {group.fixture ? <Text style={{ color: colors.clay, fontWeight: "700" }}>Fixture listing · demonstration data</Text> : null}
            </Pressable>
            <Button
              label={group.favorite ? "Joined" : "Join"}
              kind="ghost"
              disabled={group.favorite}
              onPress={async () => {
                setError(null);
                try {
                  await api.favorite(group.id);
                  setGroups((current) => current.map((item) => item.id === group.id ? { ...item, favorite: true } : item));
                  const me = await api.me();
                  if (me.business) await syncReminders(me.business);
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Could not join that group.");
                }
              }}
            />
          </View>
        ))}
        {error ? <Text style={{ color: colors.clay }}>{error}</Text> : null}
        <Button label="Go to Home" onPress={() => router.replace("/(tabs)")} />
        <Button label="See all groups" kind="ghost" onPress={() => router.replace("/(tabs)/groups")} />
      </View>
    );
  }

  return (
    <View style={{ gap: 14 }}>
      <Text style={{ color: colors.olive, letterSpacing: 1.2, fontSize: 12, fontWeight: "700" }}>STEP {step + 1} OF 3</Text>
      {step === 0 ? (
        <>
          <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>Where are you located?</Text>
          <Text style={{ color: colors.muted, lineHeight: 21 }}>Town and ZIP decide which local groups we recommend.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {TOWNS.map((item) => <Chip key={item} label={item} selected={town === item} onPress={() => setTown(item)} />)}
          </View>
          <Field label="Town" value={town} onChangeText={setTown} placeholder="Magnolia" />
          <Field label="ZIP" value={zip} onChangeText={setZip} placeholder="77354" keyboardType="number-pad" />
          <Text style={{ color: colors.ink, fontWeight: "700", fontSize: 13 }}>Timezone</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {ZONES.map(([value, name]) => <Chip key={value} label={name} selected={timeZone === value} onPress={() => setTimeZone(value)} />)}
          </View>
        </>
      ) : null}
      {step === 1 ? (
        <>
          <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>What type of business are you?</Text>
          <Text style={{ color: colors.muted, lineHeight: 21 }}>This stays on your profile and helps match groups that welcome your kind of work.</Text>
          <Field label="Business name" value={businessName} onChangeText={setBusinessName} placeholder="Clay's Hut" />
          <Text style={{ color: colors.muted, lineHeight: 20 }}>Pick from the list or add your own. Each category is stored as a type.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {BUSINESS_CATEGORIES.map((item) => {
              const selected = categories.some((value) => value.toLowerCase() === item.toLowerCase());
              return (
                <Chip
                  key={item}
                  label={item}
                  selected={selected}
                  onPress={() => setCategories(selected ? categories.filter((value) => value.toLowerCase() !== item.toLowerCase()) : parseCategories([...categories, item]))}
                />
              );
            })}
            {categories.filter((item) => !BUSINESS_CATEGORIES.some((value) => value.toLowerCase() === item.toLowerCase())).map((item) => (
              <Chip key={item} label={`${item} ×`} selected onPress={() => setCategories(categories.filter((value) => value !== item))} />
            ))}
          </View>
          <Field label="Add a category" value={categoryDraft} onChangeText={setCategoryDraft} placeholder="Portrait studio" />
          <Button
            label="Add category"
            kind="ghost"
            disabled={!categoryDraft.trim()}
            onPress={() => {
              setCategories(parseCategories([...categories, categoryDraft]));
              setCategoryDraft("");
            }}
          />
        </>
      ) : null}
      {step === 2 ? (
        <>
          <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>When should reminders arrive?</Text>
          <Text style={{ color: colors.muted, lineHeight: 21 }}>On days a group you join allows a post, Posternia can notify you at this hour and minute.</Text>
          <CheckRow label="Send a notification when I can post in a group" checked={reminders} onPress={() => setReminders((value) => !value)} />
          <ReminderTimeFields value={time} disabled={!reminders} onChange={setTime} />
        </>
      ) : null}
      {error ? <Text style={{ color: colors.clay }}>{error}</Text> : null}
      {step > 0 ? <Button label="Back" kind="ghost" onPress={() => setStep(step - 1)} /> : null}
      <Button
        label={pending ? "Saving…" : step < 2 ? "Continue" : "See recommended groups"}
        disabled={pending}
        onPress={() => {
          setError(null);
          if (step === 0 && (town.trim().length < 2 || !/^\d{5}$/.test(zip.trim()))) {
            setError("Enter the town and a 5-digit ZIP.");
            return;
          }
          if (step === 1 && (!businessName.trim() || !parseCategories([...categories, categoryDraft]).length)) {
            setError("Add the business name and type.");
            return;
          }
          if (step < 2) setStep(step + 1);
          else void save();
        }}
      />
    </View>
  );
}
