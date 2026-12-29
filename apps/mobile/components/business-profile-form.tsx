import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { BUSINESS_CATEGORIES, joinCategories, joinServiceTypes, parseCategories, parseServiceTypes } from "@marketmap/domain";
import { api } from "@/lib/api";
import { Button, CheckRow, Chip, colors, Field } from "@/components/ui";
import { BusinessLogo } from "@/components/business-logo";
import { pickLibraryImage } from "@/components/draft-post-modal";
import { useSession } from "@/lib/session";

const tones = ["Friendly", "Professional", "Warm", "Direct"];
const zones = [
  ["America/Chicago", "Central"],
  ["America/New_York", "Eastern"],
  ["America/Denver", "Mountain"],
  ["America/Los_Angeles", "Pacific"],
] as const;
const tabs = [
  { id: "names", label: "Names" },
  { id: "where", label: "Where" },
  { id: "services", label: "Services" },
  { id: "contact", label: "Contact" },
  { id: "posts", label: "Posts" },
] as const;

type ProfileTab = (typeof tabs)[number]["id"];

export function BusinessProfileForm({
  title,
  detail,
  saveLabel = "Save",
  onSaved,
}: {
  title: string;
  detail: string;
  saveLabel?: string;
  onSaved: () => void;
}) {
  const { me, refresh } = useSession();
  const business = me?.business;
  const [tab, setTab] = useState<ProfileTab>("names");
  const [ownerName, setOwnerName] = useState(business?.ownerName || me?.user.name || "");
  const [businessName, setBusinessName] = useState(business?.name ?? "");
  const [categories, setCategories] = useState(() => parseCategories(business?.categories?.length ? business.categories : business?.category));
  const [categoryDraft, setCategoryDraft] = useState("");
  const [town, setTown] = useState(business?.town ?? "");
  const [towns, setTowns] = useState(business?.cities?.length ? business.cities : [business?.town ?? ""]);
  const [zip, setZip] = useState(business?.zip ?? "77354");
  const [timeZone, setTimeZone] = useState(business?.timeZone || "America/Chicago");
  const [about, setAbout] = useState(business?.about ?? "");
  const [serviceTypes, setServiceTypes] = useState(() => parseServiceTypes(business?.serviceTypes?.length ? business.serviceTypes : business?.services));
  const [serviceDraft, setServiceDraft] = useState("");
  const [offerings, setOfferings] = useState(business?.offerings ?? "");
  const [audience, setAudience] = useState(business?.audience ?? "");
  const [serviceArea, setServiceArea] = useState(business?.serviceArea ?? "");
  const [hours, setHours] = useState(business?.hours ?? "");
  const [website, setWebsite] = useState(business?.website ?? "");
  const [phone, setPhone] = useState(business?.phone ?? "");
  const [email, setEmail] = useState(business?.email ?? "");
  const [contact, setContact] = useState(business?.contact ?? "");
  const [boundaries, setBoundaries] = useState(business?.boundaries ?? "");
  const [tone, setTone] = useState(business?.tone || "Friendly");
  const [reminders, setReminders] = useState(business?.remindersOptIn ?? false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);

  if (!business) return null;

  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 6 }}>
        <Text style={{ fontSize: 32, lineHeight: 36, color: colors.ink, fontWeight: "700" }}>{title}</Text>
        <Text style={{ color: colors.muted, lineHeight: 21 }}>{detail}</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {tabs.map((item) => {
          const selected = tab === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setTab(item.id)}
              style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, justifyContent: "center", backgroundColor: selected ? colors.forest : colors.paper, borderWidth: 1, borderColor: selected ? colors.forest : colors.line }}
            >
              <Text style={{ color: selected ? "#ffffff" : colors.ink, fontWeight: "700" }}>{item.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {tab === "names" ? (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <BusinessLogo name={businessName || business.name} logoUrl={business.logoUrl} size={72} radius={20} />
            <View style={{ flex: 1, gap: 8 }}>
              <Text style={{ color: colors.ink, fontWeight: "700" }}>Logo</Text>
              <Text style={{ color: colors.muted, lineHeight: 20 }}>Shown on your listing and in the directory.</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Chip
                  label={logoBusy ? "Saving…" : business.logoUrl ? "Replace logo" : "Add logo"}
                  onPress={async () => {
                    if (logoBusy) return;
                    setLogoBusy(true);
                    setError(null);
                    try {
                      const image = await pickLibraryImage();
                      if (!image) return;
                      const dataUrl = image.base64
                        ? `data:${image.mime};base64,${image.base64}`
                        : null;
                      if (!dataUrl) throw new Error("The logo could not be read.");
                      if (image.size > 2 * 1024 * 1024) throw new Error("Choose a logo under 2 MB.");
                      await api.saveBusinessLogo(dataUrl);
                      await refresh();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "The logo could not be saved.");
                    } finally {
                      setLogoBusy(false);
                    }
                  }}
                />
                {business.logoUrl ? (
                  <Chip
                    label="Remove"
                    onPress={async () => {
                      if (logoBusy) return;
                      setLogoBusy(true);
                      setError(null);
                      try {
                        await api.clearBusinessLogo();
                        await refresh();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "The logo could not be removed.");
                      } finally {
                        setLogoBusy(false);
                      }
                    }}
                  />
                ) : null}
              </View>
            </View>
          </View>
          <Field label="Your name" value={ownerName} onChangeText={setOwnerName} placeholder="The name people should see" />
          <Field label="Business name" value={businessName} onChangeText={setBusinessName} placeholder="Clay's Hut" />
          <Text style={{ color: colors.ink, fontWeight: "700", fontSize: 13 }}>Categories</Text>
          <Text style={{ color: colors.muted, lineHeight: 20 }}>Pick from the list or add your own. Each category is stored as a type people can use to find you.</Text>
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
        </View>
      ) : null}

      {tab === "where" ? (
        <View style={{ gap: 12 }}>
          {towns.map((item, index) => (
            <View key={index} style={{ gap: 8 }}>
              <Field label={index === 0 ? "Town" : `Town ${index + 1}`} value={item} onChangeText={(next) => setTowns(towns.map((value, itemIndex) => itemIndex === index ? next : value))} placeholder="Magnolia" />
              {towns.length > 1 ? <Button label="Remove town" kind="ghost" onPress={() => setTowns(towns.filter((_, itemIndex) => itemIndex !== index))} /> : null}
            </View>
          ))}
          {towns.length < 12 ? <Button label="Add another town" kind="ghost" onPress={() => setTowns([...towns, ""])} /> : null}
          <Field label="ZIP" value={zip} onChangeText={setZip} placeholder="77354" keyboardType="number-pad" />
          <Text style={{ color: colors.ink, fontWeight: "700", fontSize: 13 }}>Timezone</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {zones.map(([value, name]) => (
              <Chip key={value} label={name} selected={timeZone === value} onPress={() => setTimeZone(value)} />
            ))}
          </View>
          <Field label="Where else you work" value={serviceArea} onChangeText={setServiceArea} placeholder="The Woodlands, Tomball" />
        </View>
      ) : null}

      {tab === "services" ? (
        <View style={{ gap: 12 }}>
          <Field label="About" value={about} onChangeText={setAbout} placeholder="A short description people can read on your listing." multiline />
          <Text style={{ color: colors.ink, fontWeight: "700", fontSize: 13 }}>Services</Text>
          <Text style={{ color: colors.muted, lineHeight: 20 }}>Each service is stored as a type people can use to find you.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {serviceTypes.map((item) => (
              <Chip key={item} label={`${item} ×`} selected onPress={() => setServiceTypes(serviceTypes.filter((value) => value !== item))} />
            ))}
          </View>
          <Field label="Add a service" value={serviceDraft} onChangeText={setServiceDraft} placeholder="Family sessions" />
          <Button
            label="Add service"
            kind="ghost"
            disabled={!serviceDraft.trim()}
            onPress={() => {
              setServiceTypes(parseServiceTypes([...serviceTypes, serviceDraft]));
              setServiceDraft("");
            }}
          />
          <Field label="What you actually offer" value={offerings} onChangeText={setOfferings} placeholder="Family sessions and brand portraits at the studio." multiline />
          <Field label="Who it is for" value={audience} onChangeText={setAudience} placeholder="Families and local brands" multiline />
        </View>
      ) : null}

      {tab === "contact" ? (
        <View style={{ gap: 12 }}>
          <Field label="Website" value={website} onChangeText={setWebsite} placeholder="clayshut.com" autoCapitalize="none" keyboardType="url" />
          <Field label="Phone" value={phone} onChangeText={setPhone} placeholder="A number you are willing to share" keyboardType="phone-pad" />
          <Field label="Public email" value={email} onChangeText={setEmail} placeholder="hello@yourbusiness.com" autoCapitalize="none" keyboardType="email-address" />
          <Field label="Hours" value={hours} onChangeText={setHours} placeholder="Tue–Fri, 9–5, or by appointment" />
          <Field label="Other ways to reach you" value={contact} onChangeText={setContact} placeholder="A booking note or extra contact detail" />
        </View>
      ) : null}

      {tab === "posts" ? (
        <View style={{ gap: 12 }}>
          <Field label="Do not mention" value={boundaries} onChangeText={setBoundaries} placeholder="Prices, discounts, years in business, customer names." multiline />
          <Text style={{ color: colors.ink, fontWeight: "700", fontSize: 13 }}>Voice</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {tones.map((item) => (
              <Chip key={item} label={item} selected={tone === item} onPress={() => setTone(item)} />
            ))}
          </View>
          <CheckRow label="Send a notification when I can post in a group. Set the exact time in Settings." checked={reminders} onPress={() => setReminders((value) => !value)} />
        </View>
      ) : null}

      {error ? <Text style={{ color: colors.clay }}>{error}</Text> : null}
      <Button
        label={pending ? "Saving…" : saveLabel}
        disabled={pending}
        onPress={async () => {
          const savedCategories = parseCategories([...categories, categoryDraft]);
          if (!businessName.trim() || !savedCategories.length) {
            setTab("names");
            setError("Add the business name and category.");
            return;
          }
          const selectedTowns = towns.map((item) => item.trim()).filter(Boolean);
          if (!selectedTowns.length || !/^\d{5}$/.test(zip.trim())) {
            setTab("where");
            setError("Add at least one town and a 5-digit ZIP.");
            return;
          }
          setPending(true);
          setError(null);
          try {
            await api.saveProfile({
              ownerName: ownerName.trim(),
              businessName: businessName.trim(),
              category: joinCategories(savedCategories),
              town: selectedTowns[0],
              cities: selectedTowns,
              zip: zip.trim(),
              timeZone,
              about: about.trim(),
              services: joinServiceTypes([...serviceTypes, serviceDraft]),
              offerings: offerings.trim(),
              audience: audience.trim(),
              serviceArea: selectedTowns.slice(1).join(", ") || serviceArea.trim(),
              hours: hours.trim(),
              website: website.trim(),
              phone: phone.trim(),
              email: email.trim(),
              contact: contact.trim(),
              boundaries: boundaries.trim(),
              tone,
              remindersOptIn: reminders,
            });
            await refresh();
            onSaved();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not save.");
          } finally {
            setPending(false);
          }
        }}
      />
    </View>
  );
}
