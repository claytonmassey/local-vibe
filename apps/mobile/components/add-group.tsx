import { useEffect, useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, Text, View } from "react-native";
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { townsWithinRadius } from "@marketmap/domain";
import { api } from "@/lib/api";
import { KeyboardAvoid, KeyboardScrollView } from "@/components/keyboard";
import { TownSearch } from "@/components/town-search";
import { Button, colors, Field, serif } from "@/components/ui";

const SAMPLE_HINT = "Group Name, Facebook Group URL, City, County, Region, ZIP codes, posting days, and rules.";
const STEPS = ["Link", "Place", "Area", "Rules", "Review"] as const;
const STEP_HINTS = [
  "Paste the Facebook group.",
  "Name the group, set a coverage radius, and add the towns it serves.",
  "County, region, ZIP codes, and who the group is for.",
  "When posting is allowed.",
  "Check the details, then add it.",
] as const;
const COVER_RADII = ["5", "10", "15", "25", "50"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const FREQUENCIES = ["Daily", "Once a week", "Twice a week", "Special days"];

type Props = {
  visible: boolean;
  onClose: () => void;
  onAdded: () => Promise<void> | void;
};

export function AddGroupModal({ visible, onClose, onAdded }: Props) {
  const [path, setPath] = useState<"choose" | "csv" | "steps">("choose");
  const [step, setStep] = useState(0);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [towns, setTowns] = useState([""]);
  const [coverage, setCoverage] = useState("15");
  const [county, setCounty] = useState("");
  const [region, setRegion] = useState("");
  const [zips, setZips] = useState("");
  const [memberCount, setMemberCount] = useState("");
  const [category, setCategory] = useState("");
  const [audience, setAudience] = useState("");
  const [promotion, setPromotion] = useState("");
  const [postingDays, setPostingDays] = useState("");
  const [postingFrequency, setPostingFrequency] = useState("");
  const [approvalRequired, setApprovalRequired] = useState("");
  const [privacy, setPrivacy] = useState("");
  const [rules, setRules] = useState("");
  const [notes, setNotes] = useState("");
  const [image, setImage] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<{ total: number; accepted: number; issues: Array<{ row: number; message: string }> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const previewTicket = useRef(0);

  useEffect(() => {
    const value = url.trim();
    if (value.length < 12) {
      setReading(false);
      setDuplicate(null);
      return;
    }
    const ticket = ++previewTicket.current;
    const timer = setTimeout(() => {
      setReading(true);
      setDuplicate(null);
      api.previewGroup(value).then((page) => {
        if (ticket !== previewTicket.current) return;
        if (page.existing) {
          setDuplicate(page.existing.message);
          setHint(null);
          return;
        }
        if (page.name) setName((current) => current.trim() ? current : page.name!);
        if (page.city) setTowns((current) => current[0]?.trim() ? current : [page.city!, ...current.slice(1)]);
        if (page.about) setRules((current) => current.trim() ? current : page.about!);
        if (page.image) setImage(page.image);
        setHint(!page.name && !page.image ? "Type the name and town. Facebook did not share the public page." : "Filled what Facebook shared.");
      }).catch((err) => {
        if (ticket === previewTicket.current) setHint(err instanceof Error ? err.message : "The preview did not return.");
      }).finally(() => {
        if (ticket === previewTicket.current) setReading(false);
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [url]);

  function reset() {
    previewTicket.current += 1;
    setPath("choose");
    setStep(0);
    setUrl("");
    setName("");
    setTowns([""]);
    setCoverage("15");
    setCounty("");
    setRegion("");
    setZips("");
    setMemberCount("");
    setCategory("");
    setAudience("");
    setPromotion("");
    setPostingDays("");
    setPostingFrequency("");
    setApprovalRequired("");
    setPrivacy("");
    setRules("");
    setNotes("");
    setImage("");
    setHint(null);
    setDuplicate(null);
    setReading(false);
    setCsv("");
    setFileName("");
    setPreview(null);
    setError(null);
    setDone(null);
    setPending(false);
  }

  function close() {
    reset();
    onClose();
  }

  async function readCsv(text: string, label: string) {
    setPending(true);
    setError(null);
    setDone(null);
    setCsv(text);
    setFileName(label);
    try {
      const result = await api.importGroupCsv({ csv: text, commit: false });
      setPreview(result.preview);
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : "Could not read that CSV.");
    } finally {
      setPending(false);
    }
  }

  async function pickCsv() {
    try {
      // The current TestFlight binary does not include this native module. Load it only when
      // someone uploads a file so opening Groups does not crash.
      const DocumentPicker = await import("expo-document-picker");
      const picked = await DocumentPicker.getDocumentAsync({ type: ["text/csv", "text/comma-separated-values", "text/plain"], copyToCacheDirectory: true });
      if (picked.canceled || !picked.assets?.[0]) return;
      const asset = picked.assets[0];
      const text = await fetch(asset.uri).then((response) => response.text());
      await readCsv(text, asset.name || "groups.csv");
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      setError(message.includes("ExpoDocumentPicker") || message.includes("native module")
        ? "File upload needs the next TestFlight build. Paste the CSV instead."
        : message || "Could not open that file. Paste the CSV instead.");
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={close}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={["top", "right", "bottom", "left"]}>
        <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line }}>
          <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: colors.forest, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="people-outline" size={26} color={colors.cream} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: colors.olive, fontWeight: "700", letterSpacing: 0.4 }}>FACEBOOK GROUPS</Text>
            <Text style={{ fontFamily: serif, fontSize: 28, color: colors.ink }}>Add a group</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
            <Ionicons name="close" size={22} color={colors.ink} />
          </Pressable>
        </View>
        <KeyboardAvoid>
        <KeyboardScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 40 }}>
          {path === "choose" ? <Text style={{ color: colors.muted, lineHeight: 22 }}>Upload a CSV, or add one group step by step. New groups stay not verified until the rules are checked.</Text> : null}

          {path === "choose" ? (
            <View style={{ gap: 14 }}>
              <ChoiceCard
                icon="document-text-outline"
                title="Upload a CSV"
                body="Add many groups from a spreadsheet export."
                tint="#f4f4f5"
                onPress={() => setPath("csv")}
              />
              <ChoiceCard
                icon="footsteps-outline"
                title="Add step by step"
                body="Paste one link, then fill the place and posting rules."
                tint="#f4f4f5"
                onPress={() => setPath("steps")}
              />
            </View>
          ) : null}

          {path === "csv" ? (
            <View style={{ gap: 14 }}>
              <Pressable onPress={() => { setPath("choose"); setError(null); setPreview(null); setDone(null); }}>
                <Text style={{ color: colors.forest, fontWeight: "700" }}>Back to choices</Text>
              </Pressable>
              <View style={{ backgroundColor: colors.paper, borderRadius: 24, padding: 20, gap: 12, borderWidth: 1, borderColor: colors.line, alignItems: "center" }}>
                <View style={{ width: 72, height: 72, borderRadius: 20, backgroundColor: "#f4f4f5", alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name="cloud-upload-outline" size={34} color={colors.forest} />
                </View>
                <Text style={{ fontFamily: serif, fontSize: 24, textAlign: "center" }}>{fileName || "Choose a CSV file"}</Text>
                <Text style={{ color: colors.muted, textAlign: "center", lineHeight: 20 }}>{SAMPLE_HINT}</Text>
                <Button label={pending ? "Reading…" : "Upload CSV"} disabled={pending} onPress={() => { void pickCsv(); }} />
              </View>
              <Field
                label="Or paste CSV text"
                value={csv}
                onChangeText={setCsv}
                multiline
                placeholder="Group Name,Facebook Group URL,City"
                accessibilityLabel="CSV text"
              />
              <Button label="Preview pasted CSV" kind="ghost" disabled={pending || !csv.trim()} onPress={() => { void readCsv(csv, "Pasted CSV"); }} />
              {preview ? (
                <View style={{ backgroundColor: colors.paper, borderRadius: 18, padding: 16, gap: 8 }}>
                  <Text style={{ fontWeight: "700" }}>{preview.accepted} of {preview.total} rows are ready to add.</Text>
                  {preview.issues.slice(0, 8).map((issue) => (
                    <Text key={`${issue.row}-${issue.message}`} style={{ color: colors.clay }}>Row {issue.row}: {issue.message}</Text>
                  ))}
                </View>
              ) : null}
              {done ? <Text style={{ color: colors.forest, fontWeight: "700" }}>{done}</Text> : null}
              {error ? <Text accessibilityRole="alert" style={{ color: colors.clay }}>{error}</Text> : null}
              <Button
                label={pending ? "Adding…" : "Add these groups"}
                disabled={pending || !preview || preview.accepted === 0}
                onPress={async () => {
                  setPending(true);
                  setError(null);
                  try {
                    const result = await api.importGroupCsv({ csv, commit: true });
                    setDone(`Added ${result.inserted ?? 0} ${(result.inserted ?? 0) === 1 ? "group" : "groups"}${result.existing ? `. ${result.existing} already listed.` : "."}`);
                    await onAdded();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Could not import that CSV.");
                  } finally {
                    setPending(false);
                  }
                }}
              />
            </View>
          ) : null}

          {path === "steps" ? (
            <View style={{ gap: 14 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <Pressable onPress={() => { setPath("choose"); setStep(0); setError(null); }}>
                  <Text style={{ color: colors.forest, fontWeight: "700" }}>Back to choices</Text>
                </Pressable>
                <Text style={{ color: colors.muted, fontWeight: "700" }}>Step {step + 1} of {STEPS.length}</Text>
              </View>
              <StepRail step={step} onSelect={(index) => { if (index < step) { setError(null); setStep(index); } }} />
              <View style={{ gap: 4 }}>
                <Text style={{ fontFamily: serif, fontSize: 26, color: colors.ink }}>{STEPS[step]}</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>{STEP_HINTS[step]}</Text>
              </View>
              {step === 0 ? <Field label="Facebook link" value={url} onChangeText={(value) => { setUrl(value); setDuplicate(null); setError(null); }} autoCapitalize="none" placeholder="https://www.facebook.com/groups/…" accessibilityLabel="Facebook group URL" /> : null}
              {step === 0 && reading ? <Text style={{ color: colors.muted, lineHeight: 20 }}>Checking that group…</Text> : null}
              {step === 0 && duplicate ? <Text accessibilityRole="alert" style={{ color: colors.clay }}>{duplicate}</Text> : null}
              {step === 0 && hint ? <Text style={{ color: colors.muted, lineHeight: 20 }}>{hint}</Text> : null}
              {step === 1 ? (
                <>
                  <Field label="Group name" value={name} onChangeText={setName} placeholder="Magnolia Makers" accessibilityLabel="Group name" />
                  {towns.map((town, index) => (
                    <View key={index} style={{ gap: 8 }}>
                      <TownSearch label={index === 0 ? "Town" : `Town ${index + 1}`} value={town} placeholder={index === 0 ? "Search a town" : "Search another town"} onChange={(value) => setTowns((current) => current.map((item, itemIndex) => itemIndex === index ? value : item))} />
                      {towns.length > 1 ? <Button label="Remove town" kind="ghost" onPress={() => setTowns((current) => current.filter((_, itemIndex) => itemIndex !== index))} /> : null}
                    </View>
                  ))}
                  {towns.length < 12 ? <Button label="Add another town" kind="ghost" onPress={() => setTowns((current) => [...current, ""])} /> : null}
                  <ChipRow label="Coverage radius" values={COVER_RADII.map((miles) => `${miles} mi`)} selected={`${coverage} mi`} onSelect={(label) => setCoverage(label.replace(" mi", ""))} />
                  {towns[0]?.trim() ? (
                    <View style={{ gap: 8 }}>
                      <Text style={{ color: colors.muted }}>Towns within {coverage} miles of {towns[0]}</Text>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        {townsWithinRadius(towns[0], Number(coverage)).filter((item) => !towns.some((town) => town.toLowerCase().includes(item.town.toLowerCase()))).map((item) => (
                          <Pressable
                            key={item.town}
                            onPress={() => setTowns((current) => current.filter((town) => town.trim()).length >= 12 ? current : [...current.filter((town) => town.trim()), item.town])}
                            style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line }}
                          >
                            <Text style={{ fontWeight: "700" }}>{item.town} · {item.miles.toFixed(1)} mi</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  ) : <Text style={{ color: colors.muted }}>Pick a town to see nearby towns in this radius.</Text>}
                </>
              ) : null}
              {step === 2 ? (
                <>
                  <Field label="County" value={county} onChangeText={setCounty} placeholder="County" accessibilityLabel="Group county" />
                  <Field label="Region" value={region} onChangeText={setRegion} placeholder="Region" accessibilityLabel="Group region" />
                  <Field label="ZIP codes" value={zips} onChangeText={setZips} placeholder="77354, 77355" accessibilityLabel="ZIP codes" />
                  <Field label="Member count" value={memberCount} onChangeText={setMemberCount} keyboardType="number-pad" placeholder="Member count" accessibilityLabel="Member count" />
                  <Field label="Business category" value={category} onChangeText={setCategory} placeholder="Business category" accessibilityLabel="Business category" />
                  <Field label="Community / audience" value={audience} onChangeText={setAudience} placeholder="Community or audience" accessibilityLabel="Community or audience" />
                </>
              ) : null}
              {step === 3 ? (
                <>
                  <ChipRow label="Promotion allowed" values={["Unknown", "Yes", "Conditional", "No"]} selected={promotion === "yes" ? "Yes" : promotion === "conditional" ? "Conditional" : promotion === "no" ? "No" : "Unknown"} onSelect={(label) => setPromotion(label === "Yes" ? "yes" : label === "Conditional" ? "conditional" : label === "No" ? "no" : "")} />
                  <ChipRow
                    label="Allowed posting days"
                    values={DAY_NAMES.map((day) => day.slice(0, 3))}
                    selected={DAY_NAMES.filter((day) => postingDays.toLowerCase().includes(day.toLowerCase())).map((day) => day.slice(0, 3))}
                    onSelect={(label) => {
                      const day = DAY_NAMES.find((item) => item.slice(0, 3) === label);
                      if (!day) return;
                      const selected = DAY_NAMES.filter((item) => postingDays.toLowerCase().includes(item.toLowerCase()));
                      const next = selected.includes(day) ? selected.filter((item) => item !== day) : [...selected, day];
                      setPostingDays(DAY_NAMES.filter((item) => next.includes(item)).join(", "));
                    }}
                  />
                  <ChipRow label="Posting frequency" values={["Unknown", ...FREQUENCIES]} selected={postingFrequency || "Unknown"} onSelect={(label) => setPostingFrequency(label === "Unknown" ? "" : label)} />
                  <ChipRow label="Approval required" values={["Unknown", "Yes", "No"]} selected={approvalRequired === "yes" ? "Yes" : approvalRequired === "no" ? "No" : "Unknown"} onSelect={(label) => setApprovalRequired(label === "Yes" ? "yes" : label === "No" ? "no" : "")} />
                  <ChipRow label="Privacy" values={["Unknown", "Public", "Private"]} selected={privacy === "public" ? "Public" : privacy === "private" ? "Private" : "Unknown"} onSelect={(label) => setPrivacy(label === "Public" ? "public" : label === "Private" ? "private" : "")} />
                  <Field label="Rules summary" value={rules} onChangeText={setRules} placeholder="What the group allows" accessibilityLabel="Rules summary" />
                  <Field label="Research notes" value={notes} onChangeText={setNotes} placeholder="Notes" accessibilityLabel="Research notes" />
                </>
              ) : null}
              {step === 4 ? (
                <View style={{ backgroundColor: colors.paper, borderRadius: 22, padding: 18, gap: 10, borderWidth: 1, borderColor: colors.line }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <Ionicons name="checkmark-circle-outline" size={28} color={colors.forest} />
                    <Text style={{ fontFamily: serif, fontSize: 24 }}>Review</Text>
                  </View>
                  <Text>{name || "No name yet"} · {towns.map((town) => town.trim()).filter(Boolean).join(" · ") || "No town yet"}</Text>
                  <Text style={{ color: colors.muted }}>{towns[0]?.trim() ? `Within ${coverage} miles of ${towns[0]}` : "Coverage can wait."}</Text>
                  <Text style={{ color: colors.muted }}>{url}</Text>
                  <Text>{[county, region, zips].filter(Boolean).join(" · ") || "Area details can wait."}</Text>
                  <Text>{[postingDays, postingFrequency].filter(Boolean).join(" · ") || "Posting times can wait."}</Text>
                  <Text>{rules || "Rules can wait."}</Text>
                </View>
              ) : null}
              {error ? <Text accessibilityRole="alert" style={{ color: colors.clay }}>{error}</Text> : null}
              <View style={{ flexDirection: "row", gap: 10 }}>
                {step > 0 ? <View style={{ flex: 1 }}><Button label="Back" kind="ghost" onPress={() => { setError(null); setStep((current) => current - 1); }} /></View> : null}
                <View style={{ flex: 1 }}>
                  <Button
                    label={step === STEPS.length - 1 ? (pending ? "Adding…" : "Add group") : "Continue"}
                    disabled={pending || (step === 0 && (reading || Boolean(duplicate)))}
                    onPress={async () => {
                      if (step === 0 && url.trim().length < 12) {
                        setError("Paste a facebook.com/groups link.");
                        return;
                      }
                      if (step === 0 && duplicate) {
                        setError(duplicate);
                        return;
                      }
                      if (step === 0 && reading) {
                        setError("Checking that group…");
                        return;
                      }
                      if (step === 1 && (name.trim().length < 2 || !towns.some((town) => town.trim().length >= 2))) {
                        setError("Enter the group name and at least one town.");
                        return;
                      }
                      if (step < STEPS.length - 1) {
                        setError(null);
                        setStep((current) => current + 1);
                        return;
                      }
                      setPending(true);
                      setError(null);
                      try {
                        await api.submitGroup({
                          name,
                          url,
                          city: towns.find((town) => town.trim()) ?? "",
                          cities: towns.map((town) => town.trim()).filter(Boolean),
                          note: rules,
                          image,
                          county,
                          region,
                          zips,
                          memberCount,
                          category,
                          audience,
                          promotion: choice(promotion, ["yes", "conditional", "no"]),
                          postingDays,
                          postingFrequency,
                          approvalRequired: choice(approvalRequired, ["yes", "no"]),
                          privacy: choice(privacy, ["public", "private"]),
                          rules,
                          notes,
                        });
                        close();
                        await onAdded();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Could not add that group.");
                      } finally {
                        setPending(false);
                      }
                    }}
                  />
                </View>
              </View>
            </View>
          ) : null}
        </KeyboardScrollView>
        </KeyboardAvoid>
      </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function StepRail({ step, onSelect }: { step: number; onSelect: (index: number) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
      {STEPS.map((label, index) => {
        const on = index === step;
        const done = index < step;
        return (
          <View key={label} style={{ flex: 1, alignItems: "center", gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", width: "100%" }}>
              <View style={{ flex: 1, height: 2, backgroundColor: index === 0 ? "transparent" : done || on ? colors.forest : colors.line }} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${index + 1} ${label}`}
                accessibilityState={{ selected: on, disabled: index > step }}
                disabled={index > step}
                onPress={() => onSelect(index)}
                style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: on || done ? colors.forest : colors.paper, borderWidth: 1, borderColor: on || done ? colors.forest : colors.line }}
              >
                <Text style={{ color: on || done ? "#ffffff" : colors.muted, fontWeight: "700", fontSize: 12 }}>{index + 1}</Text>
              </Pressable>
              <View style={{ flex: 1, height: 2, backgroundColor: index === STEPS.length - 1 ? "transparent" : done ? colors.forest : colors.line }} />
            </View>
            <Text style={{ color: on ? colors.ink : colors.muted, fontWeight: on ? "700" : "600", fontSize: 11 }} numberOfLines={1}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

function ChipRow({
  label,
  values,
  selected,
  onSelect,
}: {
  label: string;
  values: string[];
  selected: string | string[];
  onSelect: (value: string) => void;
}) {
  const selectedValues = Array.isArray(selected) ? selected : [selected];
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.ink, fontWeight: "700" }}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {values.map((value) => {
          const on = selectedValues.includes(value);
          return (
            <Pressable
              key={value}
              onPress={() => onSelect(value)}
              style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", backgroundColor: on ? colors.forest : colors.paper, borderWidth: 1, borderColor: on ? colors.forest : colors.line }}
            >
              <Text style={{ color: on ? "#ffffff" : colors.ink, fontWeight: "700" }}>{value}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function choice(value: string, allowed: string[]) {
  const normalized = value.trim().toLowerCase();
  return allowed.includes(normalized) ? normalized : "";
}

function ChoiceCard({ icon, title, body, tint, onPress }: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string; tint: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ backgroundColor: colors.paper, borderRadius: 24, padding: 18, gap: 10, borderWidth: 1, borderColor: colors.line }}>
      <View style={{ width: 64, height: 64, borderRadius: 18, backgroundColor: tint, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={icon} size={30} color={colors.forest} />
      </View>
      <Text style={{ fontFamily: serif, fontSize: 26, color: colors.ink }}>{title}</Text>
      <Text style={{ color: colors.muted, lineHeight: 20 }}>{body}</Text>
    </Pressable>
  );
}
