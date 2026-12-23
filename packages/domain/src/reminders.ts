import { addDays, civilToday, isIsoDate } from "./time";

export type ReminderCandidate = {
  date: string;
  kind: "verified" | "personal_reminder";
  status: "planned" | "done";
  groupName: string;
  timeLabel: string;
  notes: string;
  /** Local clock for this reminder. Falls back to the account reminder time. */
  notifyAt?: string | null;
};

export type ReminderPreferences = {
  enabled: boolean;
  windows: boolean;
  personal: boolean;
  time: string;
};

export type ReminderMoment = {
  date: string;
  at: Date;
  title: string;
  body: string;
};

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isReminderTime(value: string): boolean {
  return CLOCK.test(value);
}

export type ReminderClock = {
  hour: number;
  minute: number;
  period: "AM" | "PM";
};

export function splitReminderTime(value: string): ReminderClock {
  const safe = isReminderTime(value) ? value : "08:00";
  const hour24 = Number(safe.slice(0, 2));
  const minute = Number(safe.slice(3, 5));
  return {
    hour: hour24 % 12 || 12,
    minute,
    period: hour24 < 12 ? "AM" : "PM",
  };
}

export function joinReminderTime(hour: number, minute: number, period: "AM" | "PM"): string {
  const shownHour = Math.min(12, Math.max(1, Math.round(hour) || 12));
  const shownMinute = Math.min(59, Math.max(0, Math.round(minute) || 0));
  const hour24 = period === "AM" ? (shownHour === 12 ? 0 : shownHour) : (shownHour === 12 ? 12 : shownHour + 12);
  return `${String(hour24).padStart(2, "0")}:${String(shownMinute).padStart(2, "0")}`;
}

export function reminderTimeLabel(value: string): string {
  const clock = splitReminderTime(value);
  return `${clock.hour}:${String(clock.minute).padStart(2, "0")} ${clock.period}`;
}

function zoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const pick = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(pick("year"), pick("month") - 1, pick("day"), pick("hour") % 24, pick("minute"), pick("second"));
  return asUtc - instant.getTime();
}

/** Civil date and clock time in a timezone, as an absolute instant. */
export function zonedLocalToDate(isoDate: string, time: string, timeZone: string): Date {
  if (!isIsoDate(isoDate) || !CLOCK.test(time)) throw new Error("Invalid reminder schedule.");
  const [year, month, day] = isoDate.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute, 0);
  let instant = new Date(desired);
  for (let pass = 0; pass < 2; pass += 1) instant = new Date(desired - zoneOffsetMs(instant, timeZone));
  return instant;
}

function line(item: ReminderCandidate): string {
  if (item.kind === "personal_reminder") {
    const note = item.notes.trim();
    return note ? `Personal reminder: ${note}` : "Personal reminder";
  }
  return item.timeLabel ? `${item.groupName}, ${item.timeLabel}` : item.groupName;
}

export function reminderMoments(
  items: ReminderCandidate[],
  preferences: ReminderPreferences,
  timeZone: string,
  now: Date,
  options?: { horizonDays?: number; graceMs?: number },
): ReminderMoment[] {
  if (!preferences.enabled || !isReminderTime(preferences.time)) return [];
  const horizonDays = options?.horizonDays ?? 14;
  const graceMs = options?.graceMs ?? 0;
  const start = civilToday(timeZone, now);
  const end = addDays(start, horizonDays);
  const grouped = new Map<string, { date: string; time: string; items: ReminderCandidate[] }>();
  for (const item of items) {
    if (item.status !== "planned") continue;
    if (item.date < start || item.date > end) continue;
    if (item.kind === "verified" && !preferences.windows) continue;
    if (item.kind === "personal_reminder" && !preferences.personal) continue;
    const time = item.notifyAt && CLOCK.test(item.notifyAt) ? item.notifyAt : preferences.time;
    const key = `${item.date}|${time}`;
    const bucket = grouped.get(key) ?? { date: item.date, time, items: [] };
    bucket.items.push(item);
    grouped.set(key, bucket);
  }
  const moments: ReminderMoment[] = [];
  for (const bucket of grouped.values()) {
    const at = zonedLocalToDate(bucket.date, bucket.time, timeZone);
    if (at.getTime() <= now.getTime() - graceMs) continue;
    if (at.getTime() <= now.getTime() && bucket.date !== start) continue;
    const first = line(bucket.items[0]);
    const body = bucket.items.length === 1 ? first : `${bucket.items.length} things are ready, including ${first}`;
    moments.push({ date: bucket.date, at, title: "Posternia", body });
  }
  moments.sort((left, right) => left.at.getTime() - right.at.getTime());
  return moments;
}
