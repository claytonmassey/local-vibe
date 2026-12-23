import { router } from "expo-router";
import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { requestReminderPermission, syncReminders, type ReminderPermission } from "@/lib/reminders";
import { useSession } from "@/lib/session";
import { BackLink, Button, CheckRow, Chip, colors, PageScroll, Screen, serif } from "@/components/ui";

const HOURS = Array.from({ length: 15 }, (_, index) => index + 6);

function clock(hour: number) {
  return `${String(hour).padStart(2, "0")}:00`;
}

function clockLabel(value: string) {
  const hour = Number(value.slice(0, 2));
  const suffix = hour < 12 ? "AM" : "PM";
  return `${hour % 12 || 12}:00 ${suffix}`;
}

export default function NotificationsScreen() {
  const { me, refresh } = useSession();
  const business = me?.business;
  const [enabled, setEnabled] = useState(business?.remindersOptIn ?? false);
  const [windows, setWindows] = useState(business?.notifyWindows ?? true);
  const [personal, setPersonal] = useState(business?.notifyPersonal ?? true);
  const [time, setTime] = useState(business?.notificationTime || "08:00");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function permissionCopy(permission: ReminderPermission) {
    if (!enabled || permission === "off") return "Reminders are off.";
    if (permission === "granted") return `This phone will remind you at ${clockLabel(time)}.`;
    if (permission === "denied") return "Notifications are off for Posternia in system settings.";
    return "Allow notifications to deliver the reminder on this phone.";
  }

  if (!business) {
    return (
      <Screen>
        <SafeAreaView style={{ flex: 1 }}>
          <PageScroll>
            <BackLink />
            <Text style={{ fontFamily: serif, fontSize: 32, color: colors.ink }}>Reminders</Text>
            <Text style={{ color: colors.muted }}>Add a business first. Reminders use its timezone.</Text>
            <Button label="Business profile" onPress={() => router.push("/onboarding")} />
          </PageScroll>
        </SafeAreaView>
      </Screen>
    );
  }

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <PageScroll>
          <BackLink />
          <Text style={{ color: colors.olive, letterSpacing: 1.4, fontSize: 11, fontWeight: "700" }}>NOTIFICATIONS</Text>
          <Text style={{ fontFamily: serif, fontSize: 32, color: colors.ink }}>Reminders</Text>
          <Text style={{ color: colors.muted }}>Times use {business.timeZone}. On posting days for groups you follow, this phone can notify you at the time you choose.</Text>
          <CheckRow label="Remind me about the plan" checked={enabled} onPress={() => setEnabled((value) => !value)} />
          <CheckRow label="Posting days for joined groups" checked={windows} disabled={!enabled} onPress={() => setWindows((value) => !value)} />
          <CheckRow label="Personal reminders" checked={personal} disabled={!enabled} onPress={() => setPersonal((value) => !value)} />
          <Text style={{ fontWeight: "700", marginTop: 6 }}>Time</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {HOURS.map((hour) => {
              const value = clock(hour);
              const selected = time === value;
              return (
                <Chip key={value} label={clockLabel(value)} selected={selected} disabled={!enabled} onPress={() => setTime(value)} />
              );
            })}
          </View>
          <Button
            label={pending ? "Saving…" : "Save reminders"}
            disabled={pending}
            onPress={async () => {
              setPending(true);
              setError(null);
              setMessage(null);
              try {
                await api.saveNotifications({ enabled, windows, personal, time });
                await refresh();
                const permission = enabled ? await requestReminderPermission() : await syncReminders({ ...business, remindersOptIn: false, notifyWindows: windows, notifyPersonal: personal, notificationTime: time });
                if (enabled && permission === "granted") {
                  await syncReminders({ ...business, remindersOptIn: true, notifyWindows: windows, notifyPersonal: personal, notificationTime: time });
                }
                setMessage(permissionCopy(enabled ? permission : "off"));
              } catch (err) {
                setError(err instanceof Error ? err.message : "Could not save reminders.");
              } finally {
                setPending(false);
              }
            }}
          />
          <Button label="Open system settings" kind="ghost" onPress={() => Linking.openSettings()} />
          {message ? <Text style={{ color: colors.muted }}>{message}</Text> : null}
          {error ? <Text style={{ color: colors.clay }}>{error}</Text> : null}
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}
