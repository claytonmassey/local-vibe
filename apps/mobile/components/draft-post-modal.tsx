import { useEffect, useRef, useState } from "react";
import * as Clipboard from "expo-clipboard";
import * as Linking from "expo-linking";
import { Ionicons } from "@expo/vector-icons";
import { Alert, Image, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { requireOptionalNativeModule } from "expo";
import { cleanPostBody, postLinks, splitPostLinks, themeForDate, weekdayShort, weekDates } from "@marketmap/domain";
import { api, apiBase, getToken } from "@/lib/api";
import { compressPickedImage, imageBytes, MAX_UPLOAD_IMAGE_BYTES } from "@/lib/compress-post-image";
import { KeyboardAvoid, KeyboardScrollView, keyboardInputProps, useScrollFocusedIntoView } from "@/components/keyboard";
import { Button, colors, serif } from "@/components/ui";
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
  availableDates?: string[];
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
  date: string;
  version: number;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
  rules: GroupOption | null;
  moderation: DraftModeration | null;
};

function initials(name: string) {
  return (name || "").split(/\s+/).map((word) => word.replace(/[^A-Za-z]/g, "")[0] ?? "").filter(Boolean).slice(0, 2).join("").toUpperCase() || "PL";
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

function studioDates(today: string) {
  return weekDates(today);
}

function selectedDaysLabel(dates: string[], choices: string[] = dates) {
  if (!dates.length) return "Choose";
  if (choices.length > 1 && choices.every((day) => dates.includes(day))) return "All days";
  if (dates.length === 1) return weekdayShort(dates[0]);
  return `${dates.length} days`;
}

function mergeDraftGroups(lists: GroupOption[][], dates: string[]) {
  const map = new Map<string, GroupOption>();
  lists.forEach((items, index) => {
    const date = dates[index];
    for (const group of items) {
      const current = map.get(group.id);
      if (current) current.availableDates = [...(current.availableDates ?? []), date];
      else map.set(group.id, { ...group, availableDates: [date] });
    }
  });
  return [...map.values()].sort((left, right) => left.name.localeCompare(right.name));
}

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function wasEdited(item: DraftVersion) {
  return Boolean(item.updatedAt && item.createdAt && item.updatedAt !== item.createdAt);
}

function postSnippet(body: string | null | undefined) {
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

export async function uploadPickedImage(draftId: string, image: PickedImage, onProgress?: (percent: number) => void) {
  onProgress?.(4);
  const prepared = await compressPickedImage(image);
  const bytes = await imageBytes(prepared);
  if (bytes.length > MAX_UPLOAD_IMAGE_BYTES) throw new Error("Choose a photo under 24 MB.");
  onProgress?.(8);
  const started = await api.startDraftImageUpload(draftId, bytes.length);
  for (let index = 0; index < started.chunkCount; index += 1) {
    const start = index * started.chunkSize;
    const chunk = bytes.subarray(start, Math.min(bytes.length, start + started.chunkSize));
    await api.saveDraftImageChunk(draftId, started.uploadId, index, bytesToBase64(chunk));
    onProgress?.(8 + Math.round(((index + 1) / started.chunkCount) * 84));
  }
  const next = await api.finishDraftImageUpload(draftId, started.uploadId);
  onProgress?.(100);
  if (!next?.imageUrl) throw new Error("The image could not be saved.");
  return next as { imageUrl: string | null; updatedAt?: string };
}

export async function loadRemoteImage(path: string) {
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

function linkHost(href: string) {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
}

function PostBodyText({ body }: { body: string }) {
  const parts = splitPostLinks(body);
  return (
    <Text style={{ paddingHorizontal: 12, paddingBottom: 12, color: colors.ink, lineHeight: 22 }}>
      {parts.map((part, index) => part.kind === "link" ? (
        <Text key={`${part.href}-${index}`} style={{ color: "#1877f2" }} onPress={() => { void Linking.openURL(part.href); }}>{part.value}</Text>
      ) : <Text key={`text-${index}`}>{part.value}</Text>)}
    </Text>
  );
}

function AssistPromptField({ value, onChangeText }: { value: string; onChangeText: (value: string) => void }) {
  const scrollIntoView = useScrollFocusedIntoView();
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder="A Thankful Thursday note about this week's sessions."
      placeholderTextColor={colors.muted}
      multiline
      accessibilityLabel="Prompt"
      onFocus={scrollIntoView}
      {...keyboardInputProps}
      style={{ minHeight: 140, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, color: colors.ink, textAlignVertical: "top", backgroundColor: colors.paper }}
    />
  );
}

function PostLinkCards({ body }: { body: string }) {
  const links = postLinks(body);
  if (!links.length) return null;
  return (
    <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 8 }}>
      {links.map((href) => (
        <Pressable
          key={href}
          accessibilityRole="link"
          onPress={() => { void Linking.openURL(href); }}
          style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 10, backgroundColor: colors.wash }}
        >
          <Text style={{ color: colors.muted, fontSize: 12 }}>{linkHost(href)}</Text>
          <Text style={{ color: colors.ink, fontWeight: "700" }}>{href}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function FacebookPreview({
  businessName,
  groupName,
  body,
  imageSrc,
  editable = false,
  onChangeBody,
  placeholder = "What's on your mind?",
}: {
  businessName: string;
  groupName: string | null;
  body: string | null | undefined;
  imageSrc: string | null;
  editable?: boolean;
  onChangeBody?: (value: string) => void;
  placeholder?: string;
}) {
  const text = editable ? (body ?? "") : cleanPostBody(body);
  const scrollIntoView = useScrollFocusedIntoView();
  return (
    <View style={{ backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, borderRadius: 16, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.forest, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: "#ffffff", fontWeight: "700" }}>{initials(businessName)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "700", color: colors.ink }}>{businessName}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{groupName ? `${groupName} · Just now` : "Just now · Facebook"}</Text>
        </View>
      </View>
      {editable ? (
        <TextInput
          value={body ?? ""}
          onChangeText={onChangeBody}
          multiline
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          accessibilityLabel="Post text"
          autoCapitalize="sentences"
          keyboardType="default"
          textContentType="none"
          onFocus={scrollIntoView}
          {...keyboardInputProps}
          style={{ paddingHorizontal: 12, paddingBottom: 12, minHeight: 140, color: colors.ink, fontSize: 16, lineHeight: 22, textAlignVertical: "top" }}
        />
      ) : (
        <PostBodyText body={text || "Your post text will show here."} />
      )}
      <PostLinkCards body={text} />
      {imageSrc ? <Image source={{ uri: imageSrc }} style={{ width: "100%", height: 360, backgroundColor: "#000000" }} resizeMode="contain" /> : null}
    </View>
  );
}

type ImagePickerNative = {
  launchImageLibraryAsync: (options: {
    mediaTypes?: string[];
    allowsEditing?: boolean;
    quality?: number;
    base64?: boolean;
    preferredAssetRepresentationMode?: string;
  }) => Promise<{
    canceled: boolean;
    assets?: Array<{
      uri: string;
      fileSize?: number;
      mimeType?: string | null;
      fileName?: string | null;
      base64?: string | null;
    }> | null;
  }>;
};

export async function pickLibraryImage() {
  const picker = requireOptionalNativeModule<ImagePickerNative>("ExponentImagePicker");
  if (!picker || typeof picker.launchImageLibraryAsync !== "function") {
    throw new Error("Photo upload is not available in this app build.");
  }
  const picked = await picker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: false,
    quality: 1,
    base64: false,
    preferredAssetRepresentationMode: "compatible",
  });
  if (picked.canceled || !picked.assets?.[0]) return null;
  const asset = picked.assets[0];
  if ((asset.fileSize ?? 0) > MAX_UPLOAD_IMAGE_BYTES) throw new Error("Choose a photo under 24 MB.");
  const mime = asset.mimeType && asset.mimeType.startsWith("image/") && asset.mimeType !== "image/heic" && asset.mimeType !== "image/heif"
    ? asset.mimeType
    : "image/jpeg";
  return compressPickedImage({
    uri: asset.uri,
    mime,
    name: asset.fileName || (mime === "image/png" ? "post.png" : "post.jpg"),
    size: asset.fileSize ?? 0,
    base64: asset.base64,
  });
}

export function PostImageAttach({
  imageSrc,
  pending,
  progress,
  onPick,
  onRemove,
}: {
  imageSrc: string | null;
  pending?: boolean;
  progress: number | null;
  onPick: () => void;
  onRemove: () => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={imageSrc ? "Replace photo" : "Add photo"}
          disabled={pending}
          onPress={onPick}
          style={{ width: 44, height: 44, borderRadius: 12, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}
        >
          {imageSrc ? (
            <Image source={{ uri: imageSrc }} style={{ width: 44, height: 44 }} resizeMode="cover" accessibilityLabel="Post image" />
          ) : (
            <Ionicons name="image-outline" size={22} color={colors.ink} />
          )}
        </Pressable>
        {imageSrc ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Remove photo" disabled={pending} onPress={onRemove} style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
            <Ionicons name="close" size={18} color={colors.ink} />
          </Pressable>
        ) : null}
      </View>
      <ImageUploadProgress percent={progress} />
    </View>
  );
}

export function ImageUploadProgress({ percent }: { percent: number | null }) {
  if (percent == null) return null;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ height: 6, borderRadius: 999, backgroundColor: colors.wash, overflow: "hidden" }}>
        <View style={{ width: `${Math.max(4, Math.min(100, percent))}%`, height: 6, backgroundColor: colors.blue }} />
      </View>
      <Text style={{ color: colors.muted, fontSize: 12, fontWeight: "700" }}>Uploading {Math.round(percent)}%</Text>
    </View>
  );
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
  chooseDays = false,
}: {
  visible: boolean;
  date: string;
  onClose: () => void;
  chooseDays?: boolean;
}) {
  const { me } = useSession();
  const loadSeq = useRef(0);
  const [selectedDates, setSelectedDates] = useState<string[]>([date]);
  const [daysOpen, setDaysOpen] = useState(false);
  const runDates = chooseDays ? selectedDates : [date];
  const theme = themeForDate(runDates[0] || date);
  const dayChoices = chooseDays ? studioDates(date) : [date];
  const [groups, setGroups] = useState<GroupOption[]>([]);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [points, setPoints] = useState("");
  const [assistPrompt, setAssistPrompt] = useState("");
  const [assistError, setAssistError] = useState<string | null>(null);
  const [assistOpen, setAssistOpen] = useState(false);
  const [assisting, setAssisting] = useState(false);
  const [versions, setVersions] = useState<DraftVersion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [wrote, setWrote] = useState(false);
  const [pending, setPending] = useState(false);
  const [localImage, setLocalImage] = useState<string | null>(null);
  const [pendingImage, setPendingImage] = useState<PickedImage | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [reviewIds, setReviewIds] = useState<string[]>([]);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewBody, setReviewBody] = useState("");
  const [editingReview, setEditingReview] = useState(false);
  const [reviewImage, setReviewImage] = useState<string | null>(null);
  const reviewing = reviewIds.length > 0;
  const reviewPost = (versions ?? []).find((item) => item.id === reviewIds[reviewIndex]) ?? null;
  const selectedGroups = groups.filter((group) => groupIds.includes(group.id));
  const ruleCards = selectedGroups;
  const plannedCount = runDates.reduce((count, runDate) => {
    if (!groupIds.length) return count + 1;
    return count + groupIds.filter((id) => {
      const group = groups.find((item) => item.id === id);
      return !chooseDays || (group?.availableDates ?? [date]).includes(runDate);
    }).length;
  }, 0);
  const writeLabel = pending
    ? (plannedCount > 1 ? "Creating the posts…" : "Creating the post…")
    : plannedCount > 1
      ? `Create ${plannedCount} posts`
      : "Create post";

  function toggleGroup(id: string) {
    setGroupIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function toggleDay(next: string) {
    setSelectedDates((current) => {
      const picked = current.includes(next) ? current.filter((item) => item !== next) : [...current, next].sort();
      return picked.length ? picked : current;
    });
  }

  async function load(dates = runDates) {
    const seq = ++loadSeq.current;
    if (!me?.business) {
      setGroups([]);
      setVersions([]);
      setLocalImage(null);
      setPendingImage(null);
      return [];
    }
    const days = dates.length ? dates : [date];
    const [availableLists, drafts] = await Promise.all([
      Promise.all(days.map((day) => api.draftGroups(day))),
      chooseDays ? api.drafts() : api.draftsForDate(date),
    ]);
    const groupsForDay = chooseDays
      ? mergeDraftGroups(availableLists.map((result) => result.items ?? []), days)
      : (availableLists[0]?.items ?? []);
    const items = drafts.items ?? [];
    if (seq !== loadSeq.current) return items;
    setGroups(groupsForDay);
    setGroupIds((current) => current.filter((id) => groupsForDay.some((group) => group.id === id)));
    setVersions(items);
    return items;
  }

  function finishReview() {
    setReviewIds([]);
    setReviewIndex(0);
    setReviewBody("");
    setEditingReview(false);
    setReviewImage(null);
    setLocalImage(null);
    setPendingImage(null);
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
      setAssistOpen(false);
      setReviewIds([]);
      setReviewIndex(0);
      setEditingReview(false);
      setReviewImage(null);
      return;
    }
    setError(null);
    setWrote(false);
    setSelectedDates([date]);
    setDaysOpen(false);
    void load([date]).catch((err) => setError(err instanceof Error ? err.message : "Could not load drafts."));
  }, [date, visible, me?.business]);

  useEffect(() => {
    if (!visible || !chooseDays || !me?.business) return;
    void load(selectedDates).catch((err) => setError(err instanceof Error ? err.message : "Could not load drafts."));
  }, [selectedDates.join("|"), chooseDays, visible, me?.business]);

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

  async function buildFromPrompt() {
    if (!me?.business) return;
    if (!assistPrompt.trim()) {
      setAssistError("Add a prompt for the post.");
      return;
    }
    setAssisting(true);
    setAssistError(null);
    try {
      const written = await api.assistDraft({
        prompt: assistPrompt.trim(),
        date: runDates[0] || date,
        tone: me.business.tone || "Friendly",
        groupId: groupIds.length === 1 ? groupIds[0] : undefined,
        currentBody: points.trim() || undefined,
      });
      setPoints(written.body || "");
      setAssistOpen(false);
    } catch (err) {
      setAssistError(err instanceof Error ? err.message : "The post writer could not build that post.");
    } finally {
      setAssisting(false);
    }
  }

  async function generate() {
    if (!me?.business) return;
    if (!points.trim()) {
      setError("Write the post first.");
      return;
    }
    if (!runDates.length) {
      setError("Pick at least one day.");
      return;
    }
    setPending(true);
    setError(null);
    setWrote(false);
    const createdIds: string[] = [];
    const createdPosts: DraftVersion[] = [];
    try {
      const imageToUpload = pendingImage ?? (localImage ? await compressPickedImage({ uri: localImage, mime: "image/jpeg", name: "post.jpg", size: 0 }) : null);
      setUploadProgress(imageToUpload ? 1 : null);
      for (const runDate of runDates) {
        const targets = groupIds.length
          ? groupIds.filter((id) => {
              const group = groups.find((item) => item.id === id);
              return !chooseDays || (group?.availableDates ?? [date]).includes(runDate);
            })
          : [undefined];
        for (const groupId of targets) {
          const created = await api.generateDraft({ date: runDate, tone: me.business.tone || "Friendly", talkingPoints: points, groupId });
          if (!created.id) throw new Error("The post could not be created.");
          createdIds.push(created.id);
          createdPosts.push({
            id: created.id,
            title: created.title,
            body: created.body,
            reminders: created.reminders ?? [],
            revision: created.revision,
            groupId: groupId ?? null,
            groupUrl: created.groupUrl,
            groupName: created.groupName ?? null,
            date: created.date ?? runDate,
            version: createdPosts.length + 1,
            imageUrl: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            rules: null,
            moderation: created.moderation ?? null,
          });
          if (imageToUpload) {
            const uploaded = await uploadPickedImage(created.id, imageToUpload, setUploadProgress);
            createdPosts[createdPosts.length - 1] = {
              ...createdPosts[createdPosts.length - 1],
              imageUrl: uploaded.imageUrl,
              updatedAt: uploaded.updatedAt || new Date().toISOString(),
            };
          }
        }
      }
      if (!createdIds.length) throw new Error("Those groups do not have posting available on the days you picked.");
      let items: DraftVersion[] = [];
      try {
        items = await load();
      } catch {
        items = createdPosts;
      }
      items = createdPosts.reduce((list, created) => {
        const index = list.findIndex((item) => item.id === created.id);
        if (index < 0) return [...list, created];
        return list.map((item) => item.id === created.id ? { ...item, imageUrl: created.imageUrl ?? item.imageUrl } : item);
      }, items);
      setVersions(items);
      const first = items.find((item) => item.id === createdIds[0]) ?? createdPosts[0] ?? null;
      setReviewIds(createdIds);
      setReviewIndex(0);
      setReviewBody(cleanPostBody(first?.body ?? ""));
      setEditingReview(false);
      if (localImage) setReviewImage(localImage);
    } catch (err) {
      const message = err instanceof Error ? err.message : "The draft could not be written.";
      if (createdIds.length) {
        setError(`${message} The post was saved. Open Post to add the photo.`);
        try {
          const items = await load();
          const merged = createdPosts.reduce((list, created) => list.some((item) => item.id === created.id) ? list : [...list, created], items);
          setVersions(merged);
          setReviewIds(createdIds);
          setReviewIndex(0);
          const first = merged.find((item) => item.id === createdIds[0]) ?? createdPosts[0] ?? null;
          setReviewBody(cleanPostBody(first?.body ?? ""));
          setEditingReview(false);
          if (localImage) setReviewImage(localImage);
        } catch {
          setVersions(createdPosts);
          setReviewIds(createdIds);
          setReviewIndex(0);
          setReviewBody(cleanPostBody(createdPosts[0]?.body ?? ""));
          setEditingReview(false);
          if (localImage) setReviewImage(localImage);
        }
      } else {
        setError(message);
      }
    } finally {
      setPending(false);
      setUploadProgress(null);
    }
  }

  async function saveReviewEdits() {
    if (!reviewPost || reviewBody === reviewPost.body) return;
    const next = await api.saveDraft(reviewPost.id, { body: reviewBody, revision: reviewPost.revision });
    setVersions((current) => current.map((item) => item.id === reviewPost.id ? { ...item, body: next.body, revision: next.revision, updatedAt: next.updatedAt || new Date().toISOString(), moderation: next.moderation ?? item.moderation } : item));
  }

  async function saveReview() {
    if (!reviewPost) return;
    setPending(true);
    setError(null);
    try {
      await saveReviewEdits();
      const items = await load();
      showReviewAt(reviewIds, reviewIndex + 1, items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The post could not be saved.");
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
              <Text style={{ color: colors.olive, fontWeight: "700", letterSpacing: 0.4 }}>{(chooseDays && runDates.length > 1 ? "Multiple days" : theme.name).toUpperCase()}</Text>
              <Text style={{ fontFamily: serif, fontSize: 28, color: colors.ink }}>{reviewing ? "Preview" : chooseDays ? "Create new" : "Draft a post"}</Text>
              {reviewing && reviewIds.length > 1 ? <Text style={{ color: colors.muted }}>{reviewIndex + 1} of {reviewIds.length}</Text> : null}
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {!reviewing && me?.business ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Post writer"
                  disabled={pending}
                  onPress={() => { setAssistError(null); setAssistOpen(true); }}
                  style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.blue }}
                >
                  <Ionicons name="sparkles" size={20} color="#ffffff" />
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
          </View>
          <KeyboardAvoid>
          <KeyboardScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}>
            {!me?.business ? <Text>Add a business in More before drafting.</Text> : reviewing ? (
              reviewPost ? (
              <View style={{ gap: 14 }}>
                <FacebookPreview businessName={me.business.name} groupName={reviewPost.groupName} body={reviewBody} imageSrc={reviewImage || localImage} editable={editingReview} onChangeBody={setReviewBody} />
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Pressable accessibilityRole="button" disabled={pending} onPress={() => { void saveReview(); }} style={{ flex: 1, minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.forest }}>
                    <Text style={{ color: "#ffffff", fontWeight: "700" }}>Save</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={pending} onPress={() => setEditingReview(true)} style={{ flex: 1, minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line }}>
                    <Text style={{ color: colors.ink, fontWeight: "700" }}>Edit</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={pending} onPress={() => confirmRemove(() => { void removeReview(); })} style={{ flex: 1, minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper, borderWidth: 1, borderColor: "rgba(180,35,24,0.28)" }}>
                    <Text style={{ color: colors.clay, fontWeight: "700" }}>Delete</Text>
                  </Pressable>
                </View>
              </View>
              ) : <Text style={{ color: colors.muted }}>Loading the preview…</Text>
            ) : (
              <>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {chooseDays ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Days, ${selectedDaysLabel(selectedDates, dayChoices)}`}
                      onPress={() => setDaysOpen(true)}
                      style={{ flex: 1, minWidth: 0, minHeight: 52, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}
                    >
                      <Text style={{ fontWeight: "700", fontSize: 16, color: colors.ink }}>Days</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <Text style={{ color: colors.muted, fontWeight: "700" }}>{selectedDaysLabel(selectedDates, dayChoices)}</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                      </View>
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Groups, ${selectedGroupsLabel(selectedGroups.length)}`}
                    onPress={() => setGroupsOpen(true)}
                    style={{ flex: 1, minWidth: 0, minHeight: 52, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}
                  >
                    <Text style={{ fontWeight: "700", fontSize: 16, color: colors.ink }}>Groups</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <Text style={{ color: colors.muted, fontWeight: "650" }}>{selectedGroups.length || "Choose"}</Text>
                      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                    </View>
                  </Pressable>
                </View>
                {ruleCards.length ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Rules"
                    onPress={() => setRulesOpen(true)}
                    style={{ minHeight: 52, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}
                  >
                    <Text style={{ fontWeight: "700", fontSize: 16, color: colors.ink }}>Rules</Text>
                    <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                  </Pressable>
                ) : null}
                <FacebookPreview
                  businessName={me.business.name}
                  groupName={selectedGroups.length === 1 ? selectedGroups[0].name : null}
                  body={points}
                  imageSrc={localImage}
                  editable
                  onChangeBody={setPoints}
                />
                <PostImageAttach
                  imageSrc={localImage}
                  pending={pending}
                  progress={uploadProgress}
                  onPick={() => { void pickImage(); }}
                  onRemove={() => { setLocalImage(null); setPendingImage(null); }}
                />
                <Button label={writeLabel} disabled={pending} onPress={() => { void generate(); }} />
                <Text style={{ color: colors.muted }}>{wrote ? "Post approved. Open Post to copy it or share it." : "Write the Facebook post, then review it before you copy it to the group."}</Text>
              </>
            )}
            {error ? <Text accessibilityRole="alert" style={{ color: colors.clay }}>{error}</Text> : null}
          </KeyboardScrollView>
          </KeyboardAvoid>
        </SafeAreaView>
      </SafeAreaProvider>
      <Modal visible={daysOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setDaysOpen(false)}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={["top", "right", "bottom", "left"]}>
            <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: serif, fontSize: 28, color: colors.ink }}>Days</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>{selectedDaysLabel(selectedDates, dayChoices)}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close days" onPress={() => setDaysOpen(false)} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 40 }}>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {dayChoices.map((day) => {
                  const selected = selectedDates.includes(day);
                  return (
                    <Pressable
                      key={day}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => toggleDay(day)}
                      style={{ flex: 1, minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: selected ? colors.ink : colors.line, backgroundColor: selected ? colors.ink : colors.paper, alignItems: "center", justifyContent: "center" }}
                    >
                      <Text style={{ color: selected ? "#ffffff" : colors.ink, fontSize: 12, fontWeight: "700" }}>{weekdayShort(day)}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: dayChoices.every((day) => selectedDates.includes(day)) }}
                onPress={() => setSelectedDates([...dayChoices])}
                style={{ minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: dayChoices.every((day) => selectedDates.includes(day)) ? colors.ink : colors.line, backgroundColor: dayChoices.every((day) => selectedDates.includes(day)) ? colors.ink : colors.paper, alignItems: "center", justifyContent: "center" }}
              >
                <Text style={{ color: dayChoices.every((day) => selectedDates.includes(day)) ? "#ffffff" : colors.ink, fontSize: 14, fontWeight: "700" }}>All days</Text>
              </Pressable>
              <Button label="Done" onPress={() => setDaysOpen(false)} />
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
      <Modal visible={groupsOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setGroupsOpen(false)}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={["top", "right", "bottom", "left"]}>
            <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: serif, fontSize: 28, color: colors.ink }}>Groups</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>{groups.length ? `${selectedGroupsLabel(groupIds.length)} · posting available ${chooseDays ? "on the days you picked" : "today"}` : chooseDays ? "Only groups with posting available on the days you picked." : "Only groups with posting available today."}</Text>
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
              }) : <Text style={{ color: colors.muted }}>{chooseDays ? "None of your groups have posting available on the days you picked." : "None of your groups have posting available today."}</Text>}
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
      <Modal visible={assistOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setAssistOpen(false)}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={["top", "right", "bottom", "left"]}>
            <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: serif, fontSize: 28, color: colors.ink }}>Post writer</Text>
                <Text style={{ color: colors.muted, lineHeight: 20 }}>Describe the post, then generate it.</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close post writer" onPress={() => setAssistOpen(false)} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
            <KeyboardAvoid>
            <KeyboardScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 40 }}>
              <Text style={{ fontWeight: "700", color: colors.ink }}>Prompt</Text>
              <AssistPromptField value={assistPrompt} onChangeText={setAssistPrompt} />
              {assistError ? <Text accessibilityRole="alert" style={{ color: colors.clay }}>{assistError}</Text> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Generate post"
                disabled={assisting}
                onPress={() => { void buildFromPrompt(); }}
                style={{ minHeight: 44, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: colors.blue }}
              >
                <Text style={{ color: "#ffffff", fontWeight: "700" }}>{assisting ? "Generating…" : "Generate post"}</Text>
              </Pressable>
            </KeyboardScrollView>
            </KeyboardAvoid>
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
  const [loading, setLoading] = useState(false);
  const [localImage, setLocalImage] = useState<string | null>(null);
  const [remoteImage, setRemoteImage] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [listImages, setListImages] = useState<Record<string, string>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const active = (versions ?? []).find((item) => item.id === activeId) ?? null;
  const previewImage = localImage || remoteImage;
  const listed = [...(versions ?? [])].reverse();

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
    const items = drafts.items ?? [];
    setVersions(items);
    if (keepId) {
      const latest = items.find((item) => item.id === keepId) ?? null;
      setActiveId(latest?.id ?? null);
      setBody(cleanPostBody(latest?.body ?? ""));
      setSaved(false);
      setEditing(false);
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
    setLoading(true);
    void load()
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load posts."))
      .finally(() => setLoading(false));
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
    setEditing(false);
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
      setEditing(false);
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
      setUploadProgress(1);
      const next = await uploadPickedImage(active.id, image, setUploadProgress);
      setVersions((current) => current.map((item) => item.id === active.id ? { ...item, imageUrl: next.imageUrl, updatedAt: next.updatedAt || new Date().toISOString() } : item));
    } catch (err) {
      setError(imageError(err, "The image could not be saved."));
    } finally {
      setPending(false);
      setUploadProgress(null);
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
          <KeyboardAvoid>
          <KeyboardScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}>
            {!me?.business ? <Text>Add a business in More before opening posts.</Text> : active ? (
              <View style={{ gap: 10 }}>
                <Pressable accessibilityRole="button" onPress={() => { setActiveId(null); setLocalImage(null); void load(); }} style={{ alignSelf: "flex-start", minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", backgroundColor: colors.wash }}>
                  <Text style={{ color: colors.ink, fontWeight: "700" }}>Back to posts</Text>
                </Pressable>
                <Text style={{ color: colors.muted }}>Created {formatWhen(active.createdAt)}{wasEdited(active) ? ` · Edited ${formatWhen(active.updatedAt)}` : ""}</Text>
                <Text style={{ fontSize: 20, fontWeight: "700", color: colors.ink }}>{active.title}</Text>
                <PostImageAttach
                  imageSrc={previewImage}
                  pending={pending}
                  progress={uploadProgress}
                  onPick={() => { void pickImage(); }}
                  onRemove={() => { void removeImage(); }}
                />
                <FacebookPreview businessName={businessName} groupName={active.groupName} body={body} imageSrc={previewImage} editable={editing} onChangeBody={(value) => { setBody(value); setSaved(false); }} />
                {active.moderation ? (
                  <View style={{ gap: 6, padding: 12, borderRadius: 16, backgroundColor: active.moderation.allowed ? colors.wash : "#fff5f4", borderWidth: 1, borderColor: active.moderation.allowed ? colors.line : "rgba(180,35,24,0.25)" }}>
                    <Text style={{ fontWeight: "700", color: active.moderation.allowed ? colors.ink : colors.clay }}>{active.moderation.allowed ? "Rules check passed" : "Rules check found issues"}</Text>
                    <Text style={{ color: colors.muted, lineHeight: 20 }}>{active.moderation.summary}</Text>
                    {active.moderation.issues.map((issue) => <Text key={issue} style={{ color: colors.clay, lineHeight: 20 }}>{issue}</Text>)}
                  </View>
                ) : active.groupId ? <Text style={{ color: colors.muted }}>Checking this post against the group rules…</Text> : null}
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Pressable accessibilityRole="button" disabled={pending} onPress={() => { void save(); }} style={{ flex: 1, minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.forest }}>
                    <Text style={{ color: "#ffffff", fontWeight: "700" }}>Save</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={pending} onPress={() => setEditing(true)} style={{ flex: 1, minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line }}>
                    <Text style={{ color: colors.ink, fontWeight: "700" }}>Edit</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={pending} onPress={() => Alert.alert("Delete this post?", "This post will be deleted.", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => { void removePost(); } }])} style={{ flex: 1, minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper, borderWidth: 1, borderColor: "rgba(180,35,24,0.28)" }}>
                    <Text style={{ color: colors.clay, fontWeight: "700" }}>Delete</Text>
                  </Pressable>
                </View>
                <Button label="Copy for Facebook" kind="ghost" onPress={() => { void Clipboard.setStringAsync(body); }} />
                <Button label="Open Facebook" kind="ghost" onPress={() => { void Linking.openURL(active.groupUrl || "https://www.facebook.com/"); }} />
              </View>
            ) : loading ? (
              <Text style={{ color: colors.muted }}>Loading posts…</Text>
            ) : error ? null : listed.length ? (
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
          </KeyboardScrollView>
          </KeyboardAvoid>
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
