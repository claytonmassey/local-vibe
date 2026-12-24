import { useState } from "react";
import { LOCAL_EVENTS, type LocalEvent } from "@marketmap/domain";
import { Modal, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoid } from "@/components/keyboard";
import { Appear, Button, colors, Field, PageScroll, Screen, Segmented, serif, Title } from "@/components/ui";

export default function EventsScreen() {
  const [tab, setTab] = useState<"upcoming" | "mine">("upcoming");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [extra, setExtra] = useState<LocalEvent[]>([]);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [place, setPlace] = useState("");
  const events = [...LOCAL_EVENTS, ...extra];
  const visible = tab === "mine" ? events.filter((event) => favorites.includes(event.id) || extra.some((item) => item.id === event.id)) : events;

  return (
    <Screen>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <PageScroll replayKey={tab}>
          <View style={{ gap: 6 }}>
            <Title kicker="Local">Networking and events</Title>
            <Text style={{ color: colors.muted, lineHeight: 21 }}>Meetings, mixers, and vendor opportunities. Sample listings, not a live feed.</Text>
          </View>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[{ value: "upcoming", label: "Upcoming Events" }, { value: "mine", label: "My Events" }]}
          />
          {visible.length === 0 ? <Text style={{ color: colors.muted, lineHeight: 21 }}>Nothing saved here yet.</Text> : null}
          {visible.map((event) => {
            const loved = favorites.includes(event.id);
            return (
              <View key={event.id} style={{ flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: colors.paper, borderRadius: 18, padding: 12 }}>
                <View style={{ width: 64, backgroundColor: "#f3e6cf", borderRadius: 14, alignItems: "center", paddingVertical: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700" }}>{event.month}</Text>
                  <Text style={{ fontFamily: serif, fontSize: 26 }}>{event.day}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "800", fontSize: 16 }}>{event.title}</Text>
                  <Text style={{ color: colors.muted }}>{event.when}</Text>
                  <Text style={{ color: colors.muted }}>{event.place}</Text>
                </View>
                <Pressable accessibilityLabel={loved ? "Remove from my events" : "Save event"} onPress={() => setFavorites((current) => loved ? current.filter((id) => id !== event.id) : [...current, event.id])}>
                  <Text style={{ color: loved ? colors.clay : colors.muted, fontWeight: "700" }}>{loved ? "Saved" : "Save"}</Text>
                </Pressable>
              </View>
            );
          })}
          <Button label="Submit a local event" onPress={() => setOpen(true)} />
          <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
            <KeyboardAvoid>
            <Pressable onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: "rgba(27,42,34,0.45)", justifyContent: "center", padding: 22 }}>
              <Pressable onPress={() => undefined}>
              <Appear style={{ backgroundColor: colors.paper, borderRadius: 24, padding: 18, gap: 14 }}>
                <Text style={{ fontFamily: serif, fontSize: 28 }}>Submit a local event</Text>
                <Text style={{ color: colors.muted }}>It stays on this phone with your saved events.</Text>
                <Field label="Event" value={title} onChangeText={setTitle} placeholder="Event name" />
                <Field label="When" value={when} onChangeText={setWhen} placeholder="Thu, Dec 4 · 5:30 PM" />
                <Field label="Place" value={place} onChangeText={setPlace} placeholder="Place" />
                <Button label="Save event" onPress={() => {
                  if (!title.trim() || !when.trim() || !place.trim()) return;
                  const next: LocalEvent = { id: `evt_${Date.now()}`, month: "NEW", day: "•", date: "", title: title.trim(), when: when.trim(), place: place.trim() };
                  setExtra((current) => [...current, next]);
                  setFavorites((current) => [...current, next.id]);
                  setTab("mine");
                  setOpen(false);
                  setTitle("");
                  setWhen("");
                  setPlace("");
                }} />
                <Button label="Cancel" kind="ghost" onPress={() => setOpen(false)} />
              </Appear>
              </Pressable>
            </Pressable>
            </KeyboardAvoid>
          </Modal>
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}
