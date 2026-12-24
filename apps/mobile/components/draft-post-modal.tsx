import { useEffect, useState } from "react";
import * as Clipboard from "expo-clipboard";
import * as ImagePicker from "expo-image-picker";
import * as Linking from "expo-linking";
import { Ionicons } from "@expo/vector-icons";
import { Alert, Image, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { cleanPostBody, themeForDate } from "@marketmap/domain";
import { api, apiBase, getToken } from "@/lib/api";
import { Button, colors, Field, serif } from "@/components/ui";
import { useSession } from "@/lib/session";

type GroupOption = {
  id: string;
  name: string;
  ruleSummary: string;
  statusLabel: string;
  promotionStatus: string;
  postingLabel: string;
  postingFrequency: string;
  conditions: string;
  approvalRequired: boolean | null;
};
type DraftModeration = { allowed: boolean; summary: string; issues: string[]; source: "agent" | "rules" };
type DraftVersion = {
  id: string;
  title: string;
  body: string;
  reminders: string[];
  revision: number;
  groupId: string | null;
  groupUrl: string | null;
  groupName: string | null;
  version: number;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
  rules: GroupOption | null;
  moderation: DraftModeration | null;
};

function initials(name: string) {
  return name.split(/\s+/).map((word) => word.replace(/[^A-Za-z]/g, "")[0] ?? "").filter(Boolean).slice(0, 2).join("").toUpperCase() || "PL";
}

function postLabel(item: DraftVersion, items: DraftVersion[]) {
  const name = item.groupName || "No group";
  const same = items.filter((entry) => (entry.groupName || "No group") === name);
  return same.length > 1 ? `${name} · ${item.version}` : name;
}

function selectedGroupsLabel(count: number) {
  if (!count) return "Choose";
  return count === 1 ? "1 selected" : `${count} selected`;
}

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function wasEdited(item: DraftVersion) {
  return Boolean(item.updatedAt && item.createdAt && item.updatedAt !== item.createdAt);
}

function postSnippet(body: string) {
  return cleanPostBody(body).replace(/\s+/g, " ").trim() || "Untitled post";
}

type PickedImage = { uri: string; mime: string; name: string; size: number; base64?: string | null };

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return btoa(binary);
}

function mimeFromBytes(bytes: Uint8Array, fallback: string) {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length > 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image/gif";
  if (bytes.length > 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return fallback;
}

async function imageDataUrl(image: PickedImage) {
  if (image.base64) return `data:${image.mime};base64,${image.base64}`;
  const response = await fetch(image.uri);
  if (!response.ok) throw new Error("The image could not be read.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  return `data:${mimeFromBytes(bytes, image.mime)};base64,${bytesToBase64(bytes)}`;
}

async function uploadPickedImage(draftId: string, image: PickedImage) {
  const dataUrl = await imageDataUrl(image);
  if (dataUrl.length > 8_000_000) throw new Error("Choose an image under 5 MB.");
  const next = await api.saveDraftImage(draftId, dataUrl);
  return next as { imageUrl: string | null; updatedAt?: string };
}

async function loadRemoteImage(path: string) {
  const token = await getToken();
  const response = await fetch(`${apiBase()}${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (!response.ok) return null;
  const mime = response.headers.get("content-type") || "image/jpeg";
  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return `data:${mime};base64,${btoa(binary)}`;
}

export function FacebookPreview({ businessName, groupName, body, imageSrc }: { businessName: string; groupName: string | null; body: string; imageSrc: string | null }) {
  return (
    <View style={{ backgroundColor: colors.paper }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.forest, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: "#ffffff", fontWeight: "700" }}>{initials(businessName)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "700", color: colors.ink }}>{businessName}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{groupName ? `${groupName} · Just now` : "Just now · Facebook"}</Text>
        </View>
      </View>
      <Text style={{ paddingHorizontal: 12, paddingBottom: 12, color: colors.ink, lineHeight: 22 }}>{cleanPostBody(body) || "Your post text will show here."}</Text>
      {imageSrc ? <Image source={{ uri: imageSrc }} style={{ width: "100%", height: 360, backgroundColor: "#000000" }} resizeMode="contain" /> : null}
      <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: colors.line }}>
        {["Like", "Comment", "Share"].map((label) => (
          <Text key={label} style={{ flex: 1, textAlign: "center", paddingVertical: 10, color: colors.muted, fontWeight: "700", fontSize: 13 }}>{label}</Text>
        ))}
      </View>
    </View>
  );
}

async function pickLibraryImage() {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: false,
    quality: 0.7,
    base64: true,
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (picked.canceled || !picked.assets?.[0]) return null;
  const asset = picked.assets[0];
  const size = asset.fileSize ?? 0;
  if (size > 5_000_000) throw new Error("Choose an image under 5 MB.");
  const mime = asset.mimeType && asset.mimeType.startsWith("image/") && asset.mimeType !== "image/heic" && asset.mimeType !== "image/heif"
    ? asset.mimeType
    : "image/jpeg";
  return {
    uri: asset.uri,
    mime,
    name: asset.fileName || (mime === "image/png" ? "post.png" : "post.jpg"),
    size,
    base64: asset.base64,
  } satisfies PickedImage;
}

function imageError(err: unknown, fallback: string) {
  const message = err instanceof Error ? err.message : fallback;
  return message.includes("ExponentImagePicker") || message.includes("native module") || message.includes("unknown module")
    ? "Photo upload is not available in this app build."
    : message;
}

export function DraftPostModal({
  visible,
  date,
  onClose,
}: {
  visible: boolean;
  date: string;
  onClose: () => void;
}) {
  const { me } = useSession();
  const theme = themeForDate(date);
  const [groups, setGroups] = useState<GroupOption[]>([]);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [points, setPoints] = useState("");
  const [versions, setVersions] = useState<DraftVersion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [wrote, setWrote] = useState(false);
  const [pending, setPending] = useState(false);
  const [localImage, setLocalImage] = useState<string | null>(null);
  const [pendingImage, setPendingImage] = useState<PickedImage | null>(null);
  const [reviewIds, setReviewIds] = useState<string[]>([]);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewBody, setReviewBody] = useState("");
  const [editingReview, setEditingReview] = useState(false);
  const [reviewImage, setReviewImage] = useState<string | null>(null);
  const reviewing = reviewIds.length > 0;
  const reviewPost = versions.find((item) => item.id === reviewIds[reviewIndex]) ?? null;
  const selectedGroups = groups.filter((group) => groupIds.includes(group.id));
  const ruleCards = selectedGroups;
  const writeLabel = pending
    ? (groupIds.length > 1 ? "Creating the posts…" : "Creating the post…")
    : groupIds.length > 1
      ? `Create ${groupIds.length} posts`
      : "Create post";

  function toggleGroup(id: string) {
    setGroupIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  async function load() {
    if (!me?.business) {
      setGroups([]);
      setVersions([]);
      setLocalImage(null);
      setPendingImage(null);
      return [];
    }
    const [available, drafts] = await Promise.all([
      api.draftGroups(date),
      api.draftsForDate(date),
    ]);
    setGroups(available.items);
    setGroupIds((current) => current.filter((id) => available.items.some((group) => group.id === id)));
    setVersions(drafts.items);
    return drafts.items;
  }

  function finishReview() {
    setReviewIds([]);
    setReviewIndex(0);
    setReviewBody("");
    setEditingReview(false);
    setReviewImage(null);
    setWrote(true);
  }

  function showReviewAt(ids: string[], index: number, items: DraftVersion[]) {
    if (!ids.length || index >= ids.length) {
      finishReview();
      return;
    }
    const next = items.find((item) => item.id === ids[index]) ?? null;
    setReviewIds(ids);
    setReviewIndex(index);
    setReviewBody(cleanPostBody(next?.body ?? ""));
    setEditingReview(false);
  }

  useEffect(() => {
    if (!visible) {
      setGroupsOpen(false);
      setRulesOpen(false);
      setReviewIds([]);
      setReviewIndex(0);
      setEditingReview(false);
      setReviewImage(null);
      return;
    }
    setError(null);
    setWrote(false);
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not load drafts."));
  }, [date, visible, me?.business]);

  useEffect(() => {
    if (!reviewPost?.imageUrl) {
      setReviewImage(null);
      return;
    }
    let cancel = false;
    void loadRemoteImage(reviewPost.imageUrl).then((value) => {
      if (!cancel) setReviewImage(value);
    }).catch(() => {
      if (!cancel) setReviewImage(null);
    });
    return () => { cancel = true; };
  }, [reviewPost?.id, reviewPost?.imageUrl]);

  async function generate() {
    if (!me?.business) return;
    setPending(true);
    setError(null);
    setWrote(false);
    try {
      const createdIds: string[] = [];
      const targets = groupIds.length ? groupIds : [undefined];
      for (const groupId of targets) {
        const created = await api.generateDraft({ date, tone: me.business.tone || "Friendly", talkingPoints: points, groupId });
        if (pendingImage) await uploadPickedImage(created.id, pendingImage);
        createdIds.push(created.id);
      }
      const items = await load();
      setLocalImage(null);
      setPendingImage(null);
      const first = items.find((item) => item.id === createdIds[0]) ?? null;
      setReviewIds(createdIds);
      setReviewIndex(0);
      setReviewBody(cleanPostBody(first?.body ?? ""));
      setEditingReview(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The draft could not be written.");
    } finally {
      setPending(false);
    }
  }

  async function saveReviewEdits() {
    if (!reviewPost || reviewBody === reviewPost.body) return;
    const next = await api.saveDraft(reviewPost.id, { body: reviewBody, revision: reviewPost.revision });
    setVersions((current) => current.map((item) => item.id === reviewPost.id ? { ...item, body: next.body, revision: next.revision, updatedAt: next.updatedAt || new Date().toISOString(), moderation: next.moderation ?? item.moderation } : item));
  }

  async function approveReview() {
    if (!reviewPost) return;
    setPending(true);
    setError(null);
    try {
      await saveReviewEdits();
      const items = await load();
      showReviewAt(reviewIds, reviewIndex + 1, items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The post could not be approved.");
    } finally {
      setPending(false);
    }
  }

  function confirmRemove(onRemove: () => void) {
    Alert.alert("Remove this post?", "This post will be deleted.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: onRemove },
    ]);
  }

  async function removeReview() {
    if (!reviewPost) return;
    setPending(true);
    setError(null);
    try {
      await api.deleteDraft(reviewPost.id);
      const remaining = reviewIds.filter((id) => id !== reviewPost.id);
      const items = await load();
      showReviewAt(remaining, reviewIndex, items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The post could not be removed.");
    } finally {
      setPending(false);
    }
  }

  async function pickImage() {
    setError(null);
    try {
      const image = await pickLibraryImage();
      if (!image) return;
      setPendingImage(image);
      setLocalImage(image.uri);
    } catch (err) {
      setError(imageError(err, "The image could not be read."));
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={["top", "right", "bottom", "left"]}>
          <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: colors.olive, fontWeight: "700", letterSpacing: 0.4 }}>{theme.name.toUpperCase()}</Text>
              <Text style={{ fontFamily: serif, fontSize: 28, color: colors.ink }}>{reviewing ? "Review post" : "Draft a post"}</Text>
              {reviewing && reviewIds.length > 1 ? <Text style={{ color: colors.muted }}>{reviewIndex + 1} of {reviewIds.length}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
              <Ionicons name="close" size={22} color={colors.ink} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}>
            {!me?.business ? <Text>Add a business in More before drafting.</Text> : reviewing && reviewPost ? (
              <View style={{ gap: 14 }}>
                <Text style={{ color: colors.ink }}>Approve this post, edit it, or remove it.</Text>
                <FacebookPreview businessName={me.business.name} groupName={reviewPost.groupName} body={reviewBody} imageSrc={reviewImage} />
                {editingReview ? <Field value={reviewBody} onChangeText={setReviewBody} multiline style={{ minHeight: 160 }} /> : null}
                <Button label="Approve" disabled={pending} onPress={() => { void approveReview(); }} />
                <Button label="Edit" kind="ghost" disabled={pending} onPress={() => setEditingReview(true)} />
                <Button label="Remove" kind="ghost" disabled={pending} onPress={() => confirmRemove(() => { void removeReview(); })} />
              </View>
            ) : (
              <>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Groups, ${selectedGroupsLabel(selectedGroups.length)}`}
                    onPress={() => setGroupsOpen(true)}
                    style={{ flex: 1, minHeight: 52, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}
                  >
                    <Text style={{ fontWeight: "700", fontSize: 16, color: colors.ink }}>Groups</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <Text style={{ color: colors.muted, fontWeight: "650" }}>{selectedGroups.length || "Choose"}</Text>
                      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                    </View>
                  </Pressable>
                  {ruleCards.length ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Rules"
                      onPress={() => setRulesOpen(true)}
                      style={{ flex: 1, minHeight: 52, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}
                    >
                      <Text style={{ fontWeight: "700", fontSize: 16, color: colors.ink }}>Rules</Text>
                      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                    </Pressable>
                  ) : null}
                </View>
                <Field label="Talking points" value={points} onChangeText={setPoints} multiline placeholder="A detail you want included." />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper }}>
                  {localImage ? (
                    <Image
                      source={{ uri: localImage }}
                      style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: colors.wash }}
                      resizeMode="cover"
                      accessibilityLabel="Post image"
                    />
                  ) : (
                    <View style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: colors.wash, alignItems: "center", justifyContent: "center" }}>
                      <Ionicons name="image-outline" size={22} color={colors.muted} />
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
                    <Text style={{ fontWeight: "700", color: colors.ink }}>{localImage ? "Post image" : "No image yet"}</Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={localImage ? "Replace image" : "Upload a post image"}
                        disabled={pending}
                        onPress={() => { void pickImage(); }}
                        style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}
                      >
                        <Text style={{ color: colors.ink, fontWeight: "700", fontSize: 13 }}>{localImage ? "Replace" : "Upload"}</Text>
                      </Pressable>
                      {localImage ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Remove image"
                          disabled={pending}
                          onPress={() => { setLocalImage(null); setPendingImage(null); }}
                          style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 999, alignItems: "center", justifyContent: "center" }}
                        >
                          <Text style={{ color: colors.muted, fontWeight: "700", fontSize: 13 }}>Remove</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </View>
                <Button label={writeLabel} disabled={pending} onPress={() => { void generate(); }} />
                <Text style={{ color: colors.muted }}>{wrote ? "Post approved. Open Post to copy it or share it." : "Write a post for each group you want to share with today, then review the preview."}</Text>
              </>
            )}
            {error ? <Text accessibilityRole="alert" style={{ color: colors.clay }}>{error}</Text> : null}
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
      <Modal visible={groupsOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setGroupsOpen(false)}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={["top", "right", "bottom", "left"]}>
            <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: serif, fontSize: 28, color: colors.ink }}>Groups</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>{groups.length ? `${selectedGroupsLabel(groupIds.length)} · posting available today` : "Only groups with posting available today."}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close groups" onPress={() => setGroupsOpen(false)} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 10, paddingBottom: 40 }}>
              {groups.length ? groups.map((group) => {
                const selected = groupIds.includes(group.id);
                return (
                  <Pressable
                    key={group.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => toggleGroup(group.id)}
                    style={{ padding: 14, borderRadius: 16, borderWidth: 1, borderColor: selected ? colors.ink : colors.line, backgroundColor: selected ? colors.ink : colors.paper, flexDirection: "row", alignItems: "center", gap: 12 }}
                  >
                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <Text style={{ fontWeight: "700", color: selected ? "#ffffff" : colors.ink }}>{group.name}</Text>
                      <Text style={{ color: selected ? "rgba(255,255,255,0.78)" : colors.muted }}>{group.postingLabel} · {group.statusLabel}</Text>
                    </View>
                    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: selected ? "#ffffff" : colors.line, alignItems: "center", justifyContent: "center", backgroundColor: "#ffffff" }}>
                      {selected ? <Ionicons name="checkmark" size={14} color={colors.ink} /> : null}
                    </View>
                  </Pressable>
                );
              }) : <Text style={{ color: colors.muted }}>None of your groups have posting available today.</Text>}
              <Button label="Done" onPress={() => setGroupsOpen(false)} />
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
      <Modal visible={rulesOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setRulesOpen(false)}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={["top", "right", "bottom", "left"]}>
            <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: serif, fontSize: 28, color: colors.ink }}>Rules</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Broken down by group.</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close rules" onPress={() => setRulesOpen(false)} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 40 }}>
              {ruleCards.map((group) => (
                <View key={group.id} style={{ gap: 6, padding: 14, borderRadius: 16, backgroundColor: colors.wash, borderWidth: 1, borderColor: colors.line }}>
                  <Text style={{ fontWeight: "700", lineHeight: 20 }}>{group.name}</Text>
                  <Text style={{ color: colors.muted }}>{group.statusLabel} · {group.postingLabel}</Text>
                  <Text style={{ color: colors.muted, lineHeight: 20 }}>{group.conditions || group.ruleSummary}</Text>
                  {group.postingFrequency !== "Not stated" ? <Text style={{ color: colors.muted }}>Frequency: {group.postingFrequency}</Text> : null}
                </View>
              ))}
              <Button label="Done" onPress={() => setRulesOpen(false)} />
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </Modal>
  );
}

export function PostsModal({
  visible,
  date,
  onClose,
}: {
  visible: boolean;
  date: string;
  onClose: () => void;
}) {
  const { me } = useSession();
  const businessName = me?.business?.name || "Your business";
  const [versions, setVersions] = useState<DraftVersion[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const [localImage, setLocalImage] = useState<string | null>(null);
  const [remoteImage, setRemoteImage] = useState<string | null>(null);
  const [listImages, setListImages] = useState<Record<string, string>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const active = versions.find((item) => item.id === activeId) ?? null;
  const previewImage = localImage || remoteImage;
  const listed = [...versions].reverse();

  async function load(keepId?: string | null) {
    if (!me?.business) {
      setVersions([]);
      setActiveId(null);
      setBody("");
      setLocalImage(null);
      setRemoteImage(null);
      return;
    }
    const drafts = await api.draftsForDate(date);
    setVersions(drafts.items);
    if (keepId) {
      const latest = drafts.items.find((item) => item.id === keepId) ?? null;
      setActiveId(latest?.id ?? null);
      setBody(cleanPostBody(latest?.body ?? ""));
      setSaved(false);
      setLocalImage(null);
      if (latest?.groupId && !latest.moderation) void checkRules(latest.id);
    }
  }

  async function checkRules(id: string) {
    try {
      const next = await api.moderateDraft(id);
      setVersions((current) => current.map((item) => item.id === id ? { ...item, moderation: next.moderation ?? null } : item));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The rules check could not finish.");
    }
  }

  useEffect(() => {
    if (!visible) {
      setPreviewOpen(false);
      setActiveId(null);
      return;
    }
    setError(null);
    setActiveId(null);
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not load posts."));
  }, [date, visible, me?.business]);

  useEffect(() => {
    if (!visible || activeId) return;
    let cancel = false;
    const withImages = versions.filter((item) => item.imageUrl);
    void Promise.all(withImages.map(async (item) => {
      const value = await loadRemoteImage(item.imageUrl!);
      return [item.id, value] as const;
    })).then((entries) => {
      if (cancel) return;
      const next: Record<string, string> = {};
      for (const [id, value] of entries) {
        if (value) next[id] = value;
      }
      setListImages(next);
    }).catch(() => {
      if (!cancel) setListImages({});
    });
    return () => { cancel = true; };
  }, [visible, activeId, versions]);

  useEffect(() => {
    if (localImage || !active?.imageUrl) {
      setRemoteImage(null);
      return;
    }
    let cancel = false;
    void loadRemoteImage(active.imageUrl).then((value) => {
      if (!cancel) setRemoteImage(value);
    }).catch(() => {
      if (!cancel) setRemoteImage(null);
    });
    return () => { cancel = true; };
  }, [active?.id, active?.imageUrl, localImage]);

  function openPost(item: DraftVersion) {
    setActiveId(item.id);
    setBody(cleanPostBody(item.body));
    setSaved(false);
    setLocalImage(null);
    setError(null);
    if (item.groupId && !item.moderation) void checkRules(item.id);
  }

  async function save() {
    if (!active) return;
    setPending(true);
    setError(null);
    try {
      const next = await api.saveDraft(active.id, { body, revision: active.revision });
      setVersions((current) => current.map((item) => item.id === active.id ? { ...item, body: next.body, revision: next.revision, updatedAt: next.updatedAt || new Date().toISOString(), moderation: next.moderation ?? item.moderation } : item));
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed. Your text is still in the box.");
    } finally {
      setPending(false);
    }
  }

  async function pickImage() {
    if (!active) return;
    setError(null);
    try {
      const image = await pickLibraryImage();
      if (!image) return;
      setLocalImage(image.uri);
      setPending(true);
      const next = await uploadPickedImage(active.id, image);
      setVersions((current) => current.map((item) => item.id === active.id ? { ...item, imageUrl: next.imageUrl, updatedAt: next.updatedAt || new Date().toISOString() } : item));
    } catch (err) {
      setError(imageError(err, "The image could not be saved."));
    } finally {
      setPending(false);
    }
  }

  async function removeImage() {
    if (!active) return;
    setLocalImage(null);
    setRemoteImage(null);
    if (!active.imageUrl) return;
    setPending(true);
    setError(null);
    try {
      await api.clearDraftImage(active.id);
      setVersions((current) => current.map((item) => item.id === active.id ? { ...item, imageUrl: null, updatedAt: new Date().toISOString() } : item));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The image could not be removed.");
    } finally {
      setPending(false);
    }
  }

  async function removePost() {
    if (!active) return;
    setPending(true);
    setError(null);
    try {
      await api.deleteDraft(active.id);
      setPreviewOpen(false);
      setActiveId(null);
      setBody("");
      setLocalImage(null);
      setRemoteImage(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The post could not be removed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={["top", "right", "bottom", "left"]}>
          <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: serif, fontSize: 28, color: colors.ink }}>{active ? "Post" : "Posts"}</Text>
              <Text style={{ color: colors.muted, lineHeight: 20 }} numberOfLines={2}>{active ? postLabel(active, versions) : "Created and edited posts for this day."}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close posts" onPress={onClose} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
              <Ionicons name="close" size={22} color={colors.ink} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}>
            {!me?.business ? <Text>Add a business in More before opening posts.</Text> : active ? (
              <View style={{ gap: 10 }}>
                <Pressable accessibilityRole="button" onPress={() => { setActiveId(null); setLocalImage(null); void load(); }} style={{ alignSelf: "flex-start", minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", backgroundColor: colors.wash }}>
                  <Text style={{ color: colors.ink, fontWeight: "700" }}>Back to posts</Text>
                </Pressable>
                <Text style={{ color: colors.muted }}>Created {formatWhen(active.createdAt)}{wasEdited(active) ? ` · Edited ${formatWhen(active.updatedAt)}` : ""}</Text>
                <Text style={{ fontSize: 20, fontWeight: "700", color: colors.ink }}>{active.title}</Text>
                <Button label="Preview post" onPress={() => setPreviewOpen(true)} />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper }}>
                  {previewImage ? (
                    <Image
                      source={{ uri: previewImage }}
                      style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: colors.wash }}
                      resizeMode="cover"
                      accessibilityLabel="Post image"
                    />
                  ) : (
                    <View style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: colors.wash, alignItems: "center", justifyContent: "center" }}>
                      <Ionicons name="image-outline" size={22} color={colors.muted} />
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
                    <Text style={{ fontWeight: "700", color: colors.ink }}>{previewImage ? "Post image" : "No image yet"}</Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={previewImage ? "Replace image" : "Upload a post image"}
                        disabled={pending}
                        onPress={() => { void pickImage(); }}
                        style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}
                      >
                        <Text style={{ color: colors.ink, fontWeight: "700", fontSize: 13 }}>{previewImage ? "Replace" : "Upload"}</Text>
                      </Pressable>
                      {previewImage ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Remove image"
                          disabled={pending}
                          onPress={() => { void removeImage(); }}
                          style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 999, alignItems: "center", justifyContent: "center" }}
                        >
                          <Text style={{ color: colors.muted, fontWeight: "700", fontSize: 13 }}>Remove</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </View>
                <Field value={body} onChangeText={(value) => { setBody(value); setSaved(false); }} multiline style={{ minHeight: 160 }} />
                {active.moderation ? (
                  <View style={{ gap: 6, padding: 12, borderRadius: 16, backgroundColor: active.moderation.allowed ? colors.wash : "#fff5f4", borderWidth: 1, borderColor: active.moderation.allowed ? colors.line : "rgba(180,35,24,0.25)" }}>
                    <Text style={{ fontWeight: "700", color: active.moderation.allowed ? colors.ink : colors.clay }}>{active.moderation.allowed ? "Rules check passed" : "Rules check found issues"}</Text>
                    <Text style={{ color: colors.muted, lineHeight: 20 }}>{active.moderation.summary}</Text>
                    {active.moderation.issues.map((issue) => <Text key={issue} style={{ color: colors.clay, lineHeight: 20 }}>{issue}</Text>)}
                  </View>
                ) : active.groupId ? <Text style={{ color: colors.muted }}>Checking this post against the group rules…</Text> : null}
                <Button label={saved ? "Saved" : "Save edits"} kind="ghost" disabled={pending} onPress={() => { void save(); }} />
                <Button label="Copy for Facebook" kind="ghost" onPress={() => { void Clipboard.setStringAsync(body); }} />
                <Button label="Open Facebook" kind="ghost" onPress={() => { void Linking.openURL(active.groupUrl || "https://www.facebook.com/"); }} />
                <Button
                  label="Remove post"
                  kind="ghost"
                  disabled={pending}
                  onPress={() => Alert.alert("Remove this post?", "This post will be deleted.", [
                    { text: "Cancel", style: "cancel" },
                    { text: "Remove", style: "destructive", onPress: () => { void removePost(); } },
                  ])}
                />
              </View>
            ) : listed.length ? (
              <View style={{ gap: 8 }}>
                {listed.map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() => openPost(item)}
                    style={{ padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, flexDirection: "row", alignItems: "center", gap: 12 }}
                  >
                    {listImages[item.id] ? (
                      <Image
                        source={{ uri: listImages[item.id] }}
                        style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.wash }}
                        resizeMode="cover"
                        accessibilityLabel="Post image"
                      />
                    ) : (
                      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.wash, alignItems: "center", justifyContent: "center" }}>
                        <Ionicons name="image-outline" size={18} color={colors.muted} />
                      </View>
                    )}
                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <Text numberOfLines={2} style={{ fontWeight: "700", color: colors.ink }}>{postSnippet(item.body)}</Text>
                      <Text style={{ color: colors.muted, fontSize: 13 }}>Created {formatWhen(item.createdAt)}{wasEdited(item) ? ` · Edited ${formatWhen(item.updatedAt)}` : ""}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : <Text style={{ color: colors.muted }}>No posts for this day yet. Draft a post, then open it here.</Text>}
            {error ? <Text accessibilityRole="alert" style={{ color: colors.clay }}>{error}</Text> : null}
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
      <Modal visible={previewOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setPreviewOpen(false)}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <SafeAreaView style={{ flex: 1, backgroundColor: "#f0f2f5" }} edges={["top", "right", "bottom", "left"]}>
            <View style={{ paddingHorizontal: 16, paddingVertical: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#ffffff", borderBottomWidth: 1, borderBottomColor: "#dddfe2" }}>
              <Text style={{ color: "#1877f2", fontWeight: "800", fontSize: 22 }}>Facebook</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close preview" onPress={() => setPreviewOpen(false)} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
              <FacebookPreview businessName={businessName} groupName={active?.groupName ?? null} body={body} imageSrc={previewImage} />
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </Modal>
  );
}
