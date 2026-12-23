import { useState, type ReactNode } from "react";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { BackLink, Button, CheckRow, Chip, colors, Field, PageScroll, Screen, serif } from "@/components/ui";
import { OnboardingFlow } from "@/components/onboarding-flow";
import { useSession } from "@/lib/session";

const tones = ["Friendly", "Professional", "Warm", "Direct"];
const zones = [
  ["America/Chicago", "Central"],
  ["America/New_York", "Eastern"],
  ["America/Denver", "Mountain"],
  ["America/Los_Angeles", "Pacific"],
] as const;

export default function OnboardingScreen() {
  const { me, refresh } = useSession();
  const business = me?.business;
  const [businessName, setBusinessName] = useState(business?.name ?? "");
  const [category, setCategory] = useState(business?.category ?? "");
  const [town, setTown] = useState(business?.town ?? "");
  const [zip, setZip] = useState(business?.zip ?? "77354");
  const [timeZone, setTimeZone] = useState(business?.timeZone || "America/Chicago");
  const [offerings, setOfferings] = useState(business?.offerings ?? "");
  const [audience, setAudience] = useState(business?.audience ?? "");
  const [serviceArea, setServiceArea] = useState(business?.serviceArea ?? "");
  const [hours, setHours] = useState(business?.hours ?? "");
  const [contact, setContact] = useState(business?.contact ?? "");
  const [boundaries, setBoundaries] = useState(business?.boundaries ?? "");
  const [tone, setTone] = useState(business?.tone || "Friendly");
  const [reminders, setReminders] = useState(business?.remindersOptIn ?? false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  }

  if (!business) {
    return (
      <Screen>
        <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
          <PageScroll keyboardShouldPersistTaps="handled">
            <OnboardingFlow />
          </PageScroll>
        </SafeAreaView>
      </Screen>
    );
  }

  return (
    <Screen>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <PageScroll keyboardShouldPersistTaps="handled">
          <BackLink onPress={leave} />
          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: serif, fontSize: 32, lineHeight: 36, color: colors.ink }}>What is true about the business?</Text>
            <Text style={{ color: colors.muted, lineHeight: 21 }}>Drafts can use only what you save here. Leave a line blank and it stays out of the post.</Text>
          </View>

          <Section title="The business">
            <Field label="Business name" value={businessName} onChangeText={setBusinessName} placeholder="Clay's Hut" />
            <Field label="Category" value={category} onChangeText={setCategory} placeholder="Photography, bakery, landscaping" />
          </Section>

          <Section title="Where">
            <Field label="Town" value={town} onChangeText={setTown} placeholder="Magnolia" />
            <Field label="ZIP" value={zip} onChangeText={setZip} placeholder="77354" keyboardType="number-pad" />
            <Text style={{ color: colors.ink, fontWeight: "700", fontSize: 13 }}>Timezone</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {zones.map(([value, name]) => (
                <Chip key={value} label={name} selected={timeZone === value} onPress={() => setTimeZone(value)} />
              ))}
            </View>
            <Field label="Where else you work" value={serviceArea} onChangeText={setServiceArea} placeholder="The Woodlands, Tomball" />
          </Section>

          <Section title="What a post may say">
            <Field label="What you actually offer" value={offerings} onChangeText={setOfferings} placeholder="Family sessions and brand portraits at the studio." multiline />
            <Field label="Who it is for" value={audience} onChangeText={setAudience} placeholder="Families and local brands" multiline />
            <Field label="Hours" value={hours} onChangeText={setHours} placeholder="Tue–Fri, 9–5, or by appointment" />
            <Field label="How people reach you" value={contact} onChangeText={setContact} placeholder="A phone number or site you are willing to share" />
          </Section>

          <Section title="Leave these out">
            <Field label="Do not mention" value={boundaries} onChangeText={setBoundaries} placeholder="Prices, discounts, years in business, customer names." multiline />
          </Section>

          <Section title="Voice">
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {tones.map((item) => (
                <Chip key={item} label={item} selected={tone === item} onPress={() => setTone(item)} />
              ))}
            </View>
          </Section>

          <CheckRow label="Send a notification when I can post in a group. Set the exact time in Settings." checked={reminders} onPress={() => setReminders((value) => !value)} />

          {error ? <Text style={{ color: colors.clay }}>{error}</Text> : null}
          <Button
            label={pending ? "Saving…" : "Save"}
            disabled={pending}
            onPress={async () => {
              if (!businessName.trim() || !category.trim() || town.trim().length < 2 || !/^\d{5}$/.test(zip.trim())) {
                setError("Add the business name, category, town, and a 5-digit ZIP.");
                return;
              }
              setPending(true);
              setError(null);
              try {
                await api.saveProfile({
                  businessName: businessName.trim(),
                  category: category.trim(),
                  town: town.trim(),
                  zip: zip.trim(),
                  timeZone,
                  offerings: offerings.trim(),
                  audience: audience.trim(),
                  serviceArea: serviceArea.trim(),
                  hours: hours.trim(),
                  contact: contact.trim(),
                  boundaries: boundaries.trim(),
                  tone,
                  remindersOptIn: reminders,
                });
                await refresh();
                router.replace("/(tabs)");
              } catch (err) {
                setError(err instanceof Error ? err.message : "Could not save.");
              } finally {
                setPending(false);
              }
            }}
          />
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: colors.olive, letterSpacing: 1.2, fontSize: 12, fontWeight: "700" }}>{title.toUpperCase()}</Text>
      {children}
    </View>
  );
}

