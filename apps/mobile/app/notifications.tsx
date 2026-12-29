import { reminderTimeLabel } from "@marketmap/domain";
import { router } from "expo-router";
import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { requestReminderPermission, syncReminders, type ReminderPermission } from "@/lib/reminders";
import { useSession } from "@/lib/session";
import { appVersionLabel } from "@/lib/updates";
import { ReminderTimeFields } from "@/components/reminder-time";
import { BackLink, Button, Card, CheckRow, colors, PageScroll, Screen, serif } from "@/components/ui";

export default function NotificationsScreen() {
  const { me, refresh } = useSession();
  const business = me?.business;
  const [enabled, setEnabled] = useState(Boolean(business?.remindersOptIn && business.notifyWindows));
  const [time, setTime] = useState(business?.notificationTime || "08:00");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function permissionCopy(permission: ReminderPermission) {
    if (!enabled || permission === "off") return "Reminders are off.";
    if (permission === "granted") return `This phone will remind you at ${reminderTimeLabel(time)}.`;
    if (permission === "denied") return "Notifications are off for Posternia in system settings.";
    return "Allow notifications to deliver the reminder on this phone.";
  }

  if (!business) {
    return (
      <Screen>
        <SafeAreaView style={{ flex: 1 }}>
          <PageScroll>
            <BackLink label="More" fallback="/(tabs)/more" />
            <Text style={{ fontFamily: serif, fontSize: 32, color: colors.ink }}>Reminders</Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>{appVersionLabel()}</Text>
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
          <BackLink label="More" fallback="/(tabs)/more" />
          <View style={{ gap: 6 }}>
            <Text style={{ color: colors.olive, letterSpacing: 1.4, fontSize: 11, fontWeight: "700" }}>SETTINGS</Text>
            <Text style={{ fontFamily: serif, fontSize: 32, color: colors.ink }}>Reminders</Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>{appVersionLabel()}</Text>
            <Text style={{ color: colors.muted, lineHeight: 21 }}>Choose the hour and minutes for a notification when you can post in a group.</Text>
          </View>
          <Card>
            <CheckRow label="Send a notification when I can post in a group" checked={enabled} onPress={() => setEnabled((value) => !value)} />
            <Text style={{ fontWeight: "700" }}>Notify at</Text>
            <ReminderTimeFields value={time} disabled={!enabled} onChange={setTime} />
            <Text style={{ color: colors.muted, fontSize: 13 }}>{business.timeZone}</Text>
            <Button
              label={pending ? "Saving…" : "Save reminders"}
              disabled={pending}
              onPress={async () => {
                setPending(true);
                setError(null);
                setMessage(null);
                try {
                  const profile = await api.saveNotifications({ enabled, windows: true, personal: false, time });
                  await refresh();
                  const permission = enabled ? await requestReminderPermission() : await syncReminders(profile.business);
                  if (enabled && permission === "granted") {
                    await syncReminders(profile.business);
                  }
                  setMessage(permissionCopy(enabled ? permission : "off"));
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Could not save reminders.");
                } finally {
                  setPending(false);
                }
              }}
            />
            {message ? <Text style={{ color: colors.muted }}>{message}</Text> : null}
            {error ? <Text style={{ color: colors.clay }}>{error}</Text> : null}
          </Card>
          <Button label="Open system settings" kind="ghost" onPress={() => Linking.openSettings()} />
          <Text style={{ color: colors.muted, fontSize: 13 }}>{appVersionLabel()}</Text>
        </PageScroll>
      </SafeAreaView>
    </Screen>
  );
}
