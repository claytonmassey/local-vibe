import { useCallback, useRef, useState } from "react";
import * as Clipboard from "expo-clipboard";
import * as Linking from "expo-linking";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { civilToday, cleanPostBody, formatCivilDate } from "@marketmap/domain";
import { Alert, Image, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { Button, colors, PageScroll, Screen, SkeletonScreen, Title } from "@/components/ui";
import { useSession } from "@/lib/session";
import { DraftPostModal, FacebookPreview, ImageUploadProgress, loadRemoteImage, pickLibraryImage, uploadPickedImage } from "@/components/draft-post-modal";

type Draft = {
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
  moderation: { allowed: boolean; summary: string; issues: string[]; source: "agent" | "rules" } | null;
};

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function wasEdited(item: Draft) {
  return Boolean(item.updatedAt && item.createdAt && item.updatedAt !== item.createdAt);
}

function postSnippet(body: string) {
  return cleanPostBody(body).replace(/\s+/g, " ").trim() || "Untitled post";
}

export default function StudioScreen() {
  const { me } = useSession();
  const params = useLocalSearchParams<{ date?: string }>();
  const zone = me?.business?.timeZone || "America/Chicago";
  const date = typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : civilToday(zone);
  const [posts, setPosts] = useState<Draft[]>([]);
  const [listImages, setListImages] = useState<Record<string, string>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [localImage, setLocalImage] = useState<string | null>(null);
  const [remoteImage, setRemoteImage] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const loadId = useRef(0);
  const active = posts.find((item) => item.id === activeId) ?? null;
  const previewImage = localImage || remoteImage;

  const load = useCallback((keepId?: string | null) => {
    const id = ++loadId.current;
    if (!me?.business) {
      setPosts([]);
      setReady(true);
      return Promise.resolve();
    }
    return api.drafts().then(async (result) => {
      if (id !== loadId.current) return;
      const items = (result.items ?? []) as Draft[];
      setPosts(items);
      const withImages = items.filter((item) => item.imageUrl);
      const entries = await Promise.all(withImages.map(async (item) => [item.id, await loadRemoteImage(item.imageUrl!)] as const));
      if (id !== loadId.current) return;
      const next: Record<string, string> = {};
      for (const [postId, value] of entries) {
        if (value) next[postId] = value;
      }
      setListImages(next);
      if (keepId) {
        const latest = items.find((item) => item.id === keepId) ?? null;
        setActiveId(latest?.id ?? null);
        setBody(cleanPostBody(latest?.body ?? ""));
      }
    }).catch((err) => {
      if (id === loadId.current) setError(err instanceof Error ? err.message : "Could not load posts.");
    }).finally(() => {
      if (id === loadId.current) setReady(true);
    });
  }, [me?.business]);

  useFocusEffect(useCallback(() => { void load(activeId); }, [load]));

  async function openPost(item: Draft) {
    setActiveId(item.id);
    setBody(cleanPostBody(item.body));
    setSaved(false);
    setLocalImage(null);
    setError(null);
    if (item.imageUrl) {
      const value = await loadRemoteImage(item.imageUrl).catch(() => null);
      setRemoteImage(value);
    } else {
      setRemoteImage(null);
    }
    if (item.groupId && !item.moderation) {
      try {
        const next = await api.moderateDraft(item.id);
        setPosts((current) => current.map((entry) => entry.id === item.id ? { ...entry, moderation: next.moderation ?? null } : entry));
      } catch (err) {
        setError(err instanceof Error ? err.message : "The rules check could not finish.");
      }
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
      setPosts((current) => current.map((item) => item.id === active.id ? { ...item, imageUrl: next.imageUrl } : item));
    } catch (err) {
      const message = err instanceof Error ? err.message : "The image could not be saved.";
      setError(message.includes("ExponentImagePicker") || message.includes("native module") || message.includes("unknown module")
        ? "Photo upload is not available in this app build."
        : message);
    } finally {
      setPending(false);
      setUploadProgress(null);
    }
  }

  async function removeImage() {
    if (!active) return;
    setPending(true);
    setError(null);
    try {
      await api.clearDraftImage(active.id);
      setLocalImage(null);
      setRemoteImage(null);
      setPosts((current) => current.map((item) => item.id === active.id ? { ...item, imageUrl: null } : item));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The image could not be removed.");
    } finally {
      setPending(false);
    }
  }

  async function save() {
    if (!active) return;
    setPending(true);
    setError(null);
    try {
      const next = await api.saveDraft(active.id, { body, revision: active.revision });
      setPosts((current) => current.map((item) => item.id === active.id ? { ...item, body: next.body, revision: next.revision, updatedAt: next.updatedAt || new Date().toISOString(), moderation: next.moderation ?? item.moderation } : item));
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed. Your text is still in the box.");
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
      setActiveId(null);
      setBody("");
      setLocalImage(null);
      setRemoteImage(null);
      setPreviewOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The post could not be removed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <PageScroll keyboardShouldPersistTaps="handled">
          {ready ? <>
          <View style={{ gap: 6 }}>
            <Title kicker="Post studio">{active ? "Post" : "Your posts"}</Title>
            <Text style={{ color: colors.muted, lineHeight: 21 }}>{active ? formatCivilDate(active.date) : "See every post, then create a new one for the day or days it should run."}</Text>
          </View>
          {!me?.business ? <Text>Add a business in More before drafting.</Text> : active ? (
            <View style={{ gap: 10 }}>
              <Pressable accessibilityRole="button" onPress={() => { setActiveId(null); setLocalImage(null); setRemoteImage(null); void load(); }} style={{ alignSelf: "flex-start", minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", backgroundColor: colors.wash }}>
                <Text style={{ color: colors.ink, fontWeight: "700" }}>Back to posts</Text>
              </Pressable>
              <Text style={{ color: colors.muted }}>{active.groupName || "No group"} · Created {formatWhen(active.createdAt)}{wasEdited(active) ? ` · Edited ${formatWhen(active.updatedAt)}` : ""}</Text>
              <Text style={{ fontSize: 20, fontWeight: "700", color: colors.ink }}>{postSnippet(active.body)}</Text>
              <Button label="Preview post" onPress={() => setPreviewOpen(true)} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper }}>
                {previewImage ? (
                  <Image source={{ uri: previewImage }} style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: colors.wash }} resizeMode="cover" accessibilityLabel="Post image" />
                ) : (
                  <View style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: colors.wash, alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name="image-outline" size={22} color={colors.muted} />
                  </View>
                )}
                <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
                  <Text style={{ fontWeight: "700", color: colors.ink }}>{previewImage ? "Post image" : "No image yet"}</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    <Pressable accessibilityRole="button" accessibilityLabel={previewImage ? "Replace image" : "Upload a post image"} disabled={pending} onPress={() => { void pickImage(); }} style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
                      <Text style={{ color: colors.ink, fontWeight: "700", fontSize: 13 }}>{previewImage ? "Replace" : "Upload"}</Text>
                    </Pressable>
                    {previewImage ? (
                      <Pressable accessibilityRole="button" accessibilityLabel="Remove image" disabled={pending} onPress={() => { void removeImage(); }} style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 999, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ color: colors.muted, fontWeight: "700", fontSize: 13 }}>Remove</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <ImageUploadProgress percent={uploadProgress} />
                </View>
              </View>
              <FacebookPreview businessName={me.business.name} groupName={active.groupName} body={body} imageSrc={previewImage} editable onChangeBody={(value) => { setBody(value); setSaved(false); }} />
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
          ) : (
            <>
              <Button label="Create new" disabled={!me.business} onPress={() => setCreateOpen(true)} />
              {posts.length ? (
                <View style={{ gap: 8 }}>
                  {posts.map((item) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      onPress={() => { void openPost(item); }}
                      style={{ padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, flexDirection: "row", alignItems: "center", gap: 12 }}
                    >
                      {listImages[item.id] ? (
                        <Image source={{ uri: listImages[item.id] }} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.wash }} resizeMode="cover" accessibilityLabel="Post image" />
                      ) : (
                        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.wash, alignItems: "center", justifyContent: "center" }}>
                          <Ionicons name="image-outline" size={18} color={colors.muted} />
                        </View>
                      )}
                      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                        <Text numberOfLines={2} style={{ fontWeight: "700", color: colors.ink }}>{postSnippet(item.body)}</Text>
                        <Text style={{ color: colors.muted, fontSize: 13 }}>{formatCivilDate(item.date)} · {item.groupName || "No group"}</Text>
                        <Text style={{ color: colors.muted, fontSize: 13 }}>Created {formatWhen(item.createdAt)}{wasEdited(item) ? ` · Edited ${formatWhen(item.updatedAt)}` : ""}</Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              ) : <Text style={{ color: colors.muted }}>No posts yet. Create a post, pick the days it should run, then review it here.</Text>}
            </>
          )}
          {error ? <Text accessibilityRole="alert" style={{ color: colors.clay }}>{error}</Text> : null}
          </> : <SkeletonScreen variant="studio" />}
        </PageScroll>
      </SafeAreaView>
      <DraftPostModal
        visible={createOpen}
        date={date}
        chooseDays
        onClose={() => {
          setCreateOpen(false);
          void load();
        }}
      />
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
              <FacebookPreview businessName={me?.business?.name || "Your business"} groupName={active?.groupName ?? null} body={body} imageSrc={previewImage} />
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </Screen>
  );
}
