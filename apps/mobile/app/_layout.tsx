import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { KeyboardDoneBar } from "@/components/keyboard";
import { colors } from "@/components/ui";
import { syncReminders } from "@/lib/reminders";
import { SessionProvider, useSession } from "@/lib/session";
import { OtaSync } from "@/lib/updates";

function ReminderSync() {
  const { me } = useSession();
  useEffect(() => {
    let cancelled = false;
    function run() {
      if (!cancelled) syncReminders(me?.business ?? null).catch(() => undefined);
    }
    run();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [me]);
  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <ReminderSync />
        <OtaSync />
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream }, animation: "simple_push", animationDuration: 320 }} />
        <KeyboardDoneBar />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
