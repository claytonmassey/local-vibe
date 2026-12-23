import { addDays, civilToday, reminderMoments } from "@marketmap/domain";
import type { MeDto } from "@marketmap/contracts";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api } from "./api";
import { getToken } from "./api";

const GRACE_MS = 12 * 60 * 60 * 1000;
const SENT_KEY = "pn_reminded_on";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export type ReminderPermission = "granted" | "denied" | "undetermined" | "off";

let syncQueue: Promise<unknown> = Promise.resolve();

function momentKey(date: string, at: Date) {
  return `${date}|${at.toISOString()}`;
}

async function rememberSent(key: string) {
  const SecureStore = await import("expo-secure-store");
  await SecureStore.setItemAsync(SENT_KEY, key);
}

async function alreadySent(key: string) {
  const SecureStore = await import("expo-secure-store");
  return (await SecureStore.getItemAsync(SENT_KEY)) === key;
}

export async function reminderPermission(): Promise<Exclude<ReminderPermission, "off">> {
  const settings = await Notifications.getPermissionsAsync();
  if (settings.granted) return "granted";
  if (settings.canAskAgain) return "undetermined";
  return "denied";
}

export async function requestReminderPermission(): Promise<Exclude<ReminderPermission, "off">> {
  const settings = await Notifications.requestPermissionsAsync();
  if (settings.granted) return "granted";
  if (settings.canAskAgain) return "undetermined";
  return "denied";
}

async function clearScheduled() {
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    existing
      .filter((item) => item.content.data?.source === "posternia")
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );
}

async function syncRemindersNow(business: MeDto["business"]): Promise<ReminderPermission> {
  if (!business?.remindersOptIn) {
    await clearScheduled();
    return "off";
  }
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("reminders", {
      name: "Planning reminders",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let permission = await reminderPermission();
  if (permission === "undetermined") permission = await requestReminderPermission();
  if (permission !== "granted") return permission;
  const token = await getToken();
  if (!token) return permission;
  const today = civilToday(business.timeZone);
  const through = addDays(today, 14);
  const [plan, posting] = await Promise.all([api.plan(today, through), api.postingReminders(today, through).catch(() => ({ items: [] }))]);
  const moments = reminderMoments(
    [...plan.items, ...posting.items],
    {
      enabled: true,
      windows: business.notifyWindows !== false,
      personal: business.notifyPersonal !== false,
      time: business.notificationTime,
    },
    business.timeZone,
    new Date(),
    { graceMs: GRACE_MS },
  );
  await clearScheduled();
  for (const moment of moments) {
    const overdue = moment.at.getTime() <= Date.now();
    const key = momentKey(moment.date, moment.at);
    if (overdue && (await alreadySent(key))) continue;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: moment.title,
        body: moment.body,
        data: { source: "posternia", date: moment.date, at: moment.at.toISOString() },
      },
      trigger: overdue
        ? null
        : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: moment.at },
    });
    if (overdue) await rememberSent(key);
  }
  return "granted";
}

export async function syncReminders(business: MeDto["business"]): Promise<ReminderPermission> {
  const run = syncQueue.then(() => syncRemindersNow(business), () => syncRemindersNow(business));
  syncQueue = run.then(() => undefined, () => undefined);
  return run;
}
