import { useCallback, useRef, useState } from "react";
import * as Clipboard from "expo-clipboard";
import * as Linking from "expo-linking";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { civilToday, cleanPostBody, themeForDate } from "@marketmap/domain";
import { Alert, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { Button, Card, Chip, colors, Field, PageScroll, Screen, SkeletonScreen, Title } from "@/components/ui";
import { useSession } from "@/lib/session";
import { FacebookPreview } from "@/components/draft-post-modal";

type Draft = { id: string; title: string; body: string; reminders: string[]; revision: number; groupUrl: string | null; groupName?: string | null };

const tones = ["Friendly", "Professional", "Warm", "Direct"];

export default function StudioScreen() {
  const { me } = useSession();
  const params = useLocalSearchParams<{ date?: string }>();
  const zone = me?.business?.timeZone || "America/Chicago";
  const date = typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : civilToday(zone);
  const theme = themeForDate(date);
  const [groups, setGroups] = useState<Array<{ id: string; name: string }>>([]);
  const [groupId, setGroupId] = useState("");
  const [tone, setTone] = useState(me?.business?.tone || "Friendly");
  const [points, setPoints] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [editing, setEditing] = useState(false);
  const loadId = useRef(0);

  const load = useCallback(() => {
    const id = ++loadId.current;
    let left = 2;
    const finish = () => {
      left -= 1;
      if (left === 0 && id === loadId.current) setReady(true);
    };
    api.home(date).then((home) => setGroups(home.followed.map((group) => ({ id: group.id, name: group.name })))).catch(() => setGroups([])).finally(finish);
    api.latestDraft(date).then((found) => {
      if (!found) return;
      setDraft(found);
      setBody(cleanPostBody(found.body));
    }).catch(() => undefined).finally(finish);
  }, [date]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function write() {
    if (!me?.business) return;
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      const next = await api.generateDraft({ date, tone, talkingPoints: points, groupId: groupId || undefined });
      setDraft(next);
      setBody(cleanPostBody(next.body));
      setReviewing(true);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The draft could not be written. Your notes are still above.");
    } finally {
      setPending(false);
    }
  }

  async function save() {
    if (!draft) return false;
    setPending(true);
    setError(null);
    try {
      const next = await api.saveDraft(draft.id, { body, revision: draft.revision });
      setDraft({ ...draft, body: next.body, revision: next.revision });
      setSaved(true);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed. Your text is still in the box.");
      return false;
    } finally {
      setPending(false);
    }
  }

  async function approve() {
    if (!draft) return;
    if (body !== draft.body && !(await save())) return;
    setReviewing(false);
    setEditing(false);
  }

  async function remove() {
    if (!draft) return;
    setPending(true);
    setError(null);
    try {
      await api.deleteDraft(draft.id);
      setDraft(null);
      setBody("");
      setReviewing(false);
      setEditing(false);
      setSaved(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The post could not be removed.");
    } finally {
      setPending(false);
    }
  }

  function confirmRemove() {
    Alert.alert("Remove this post?", "This post will be deleted.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => { void remove(); } },
    ]);
  }

  return (
    <Screen>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <PageScroll keyboardShouldPersistTaps="handled">
          {ready ? <>
          <View style={{ gap: 6 }}>
            <Title kicker={theme.name}>Write the post.</Title>
            <Text style={{ color: colors.muted, lineHeight: 21 }}>{theme.prompt}</Text>
            <Text style={{ color: colors.muted }}>{me?.business ? `${me.business.name} · ${date}` : "Add a business in More before drafting."}</Text>
          </View>
          <Card>
            <View style={{ gap: 8 }}>
              <Text style={{ fontWeight: "700" }}>Group</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Chip label="No group yet" selected={groupId === ""} onPress={() => setGroupId("")} />
                {groups.map((group) => <Chip key={group.id} label={group.name} selected={groupId === group.id} onPress={() => setGroupId(group.id)} />)}
              </View>
              <Text style={{ color: colors.muted, lineHeight: 20 }}>{groups.length === 0 ? "Join a group and it will show here." : "The draft can follow that group’s rules."}</Text>
            </View>
            <View style={{ gap: 8 }}>
              <Text style={{ fontWeight: "700" }}>Tone</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {tones.map((item) => <Chip key={item} label={item} selected={tone === item} onPress={() => setTone(item)} />)}
              </View>
            </View>
            <Field label="Talking points" value={points} onChangeText={setPoints} multiline placeholder="A detail you want included." />
            <Text style={{ color: colors.muted, lineHeight: 20 }}>Optional. Leave this blank and no testimonial or offer will be invented.</Text>
            <Button label={pending ? "Creating the post…" : "Create post"} disabled={pending || !me?.business} onPress={write} />
            {error ? <Text style={{ color: colors.clay }}>{error}</Text> : null}
          </Card>
          <Card>
            <Text style={{ color: colors.olive, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", fontSize: 12 }}>{reviewing ? "Review post" : "Draft"}</Text>
            {draft && reviewing ? (
              <>
                <Text>Approve this post, edit it, or remove it.</Text>
                <FacebookPreview businessName={me?.business?.name || "Your business"} groupName={draft.groupName ?? null} body={body} imageSrc={null} />
                {editing ? <Field value={body} onChangeText={(value) => { setBody(value); setSaved(false); }} multiline style={{ minHeight: 160 }} /> : null}
                <Button label="Approve" disabled={pending} onPress={() => { void approve(); }} />
                <Button label="Edit" kind="ghost" disabled={pending} onPress={() => setEditing(true)} />
                <Button label="Remove" kind="ghost" disabled={pending} onPress={confirmRemove} />
              </>
            ) : draft ? (
              <>
                {draft.groupName ? <Text style={{ color: colors.muted }}>{draft.groupName}</Text> : null}
                <Field value={body} onChangeText={(value) => { setBody(value); setSaved(false); }} multiline style={{ minHeight: 160 }} />
                <Button label={saved ? "Saved" : "Save draft"} kind="ghost" disabled={pending} onPress={save} />
                <Button label="Copy draft" kind="ghost" onPress={() => Clipboard.setStringAsync(body)} />
                {draft.groupUrl ? <Button label="Open group" kind="ghost" onPress={() => Linking.openURL(draft.groupUrl!)} /> : null}
                <Button label="Remove post" kind="ghost" disabled={pending} onPress={confirmRemove} />
              </>
            ) : <Text style={{ color: colors.muted }}>Nothing drafted yet.</Text>}
          </Card>
          </> : <SkeletonScreen variant="studio" />}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}

