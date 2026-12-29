import { addDays, civilWeekday } from "./time";

export type PostingSchedule = {
  weekdays: number[];
  startLocal: string | null;
  endLocal: string | null;
  timeZone: string;
  notes: string;
};

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function isPostingClock(value: string | null | undefined): boolean {
  return value == null || value === "" || CLOCK.test(value);
}

export function normalizePostingSchedule(input: {
  weekdays: number[];
  startLocal?: string | null;
  endLocal?: string | null;
  timeZone?: string | null;
  notes?: string | null;
}): PostingSchedule {
  const weekdays = [...new Set(input.weekdays)]
    .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    .sort((left, right) => left - right);
  const startLocal = input.startLocal && CLOCK.test(input.startLocal) ? input.startLocal : null;
  const endLocal = input.endLocal && CLOCK.test(input.endLocal) ? input.endLocal : null;
  return {
    weekdays,
    startLocal,
    endLocal,
    timeZone: input.timeZone?.trim() || "America/Chicago",
    notes: (input.notes ?? "").trim().slice(0, 400),
  };
}

export function postingDaysLabel(weekdays: number[]): string {
  return weekdays.map((day) => DAY_NAMES[day] ?? "").filter(Boolean).join(", ");
}

export function postingDates(schedule: PostingSchedule, from: string, to: string): string[] {
  if (schedule.weekdays.length === 0 || from > to) return [];
  const dates: string[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    if (schedule.weekdays.includes(civilWeekday(date))) dates.push(date);
  }
  return dates;
}

const WEEKDAY_PATTERNS = [
  /\b(sunday|sundays|sun)\b/i,
  /\b(monday|mondays|mon)\b/i,
  /\b(tuesday|tuesdays|tue|tues)\b/i,
  /\b(wednesday|wednesdays|wed)\b/i,
  /\b(thursday|thursdays|thu|thur|thurs)\b/i,
  /\b(friday|fridays|fri)\b/i,
  /\b(saturday|saturdays|sat)\b/i,
];

const DAY_SPELLINGS: Array<[RegExp, string]> = [
  [/\bwednesay\b/gi, "Wednesday"],
  [/\bwensday\b/gi, "Wednesday"],
  [/\bwednsday\b/gi, "Wednesday"],
  [/\bwendsday\b/gi, "Wednesday"],
  [/\btusday\b/gi, "Tuesday"],
  [/\bthurday\b/gi, "Thursday"],
];

function normalizePostingDayText(text: string): string {
  return DAY_SPELLINGS.reduce((value, [pattern, replacement]) => value.replace(pattern, replacement), text);
}

export function postingWeekdaysForGroup(group: {
  windows?: Array<{ weekdays: number[] }>;
  postingDays?: string | null;
  ruleSummary?: string | null;
  postingFrequency?: string | null;
}): number[] {
  const fromWindows = [...new Set((group.windows ?? []).flatMap((window) => window.weekdays))]
    .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    .sort((left, right) => left - right);
  if (fromWindows.length) return fromWindows;
  const named = weekdaysFromPostingDays(group.postingDays);
  if (named.length) return named;
  const fromRules = weekdaysFromPostingDays(group.ruleSummary);
  if (fromRules.length) return fromRules;
  return weekdaysFromPostingDays(group.postingFrequency);
}

export function isEverydayPosting(weekdays: number[]): boolean {
  return weekdays.length === 7;
}

/** Weekly posting days named in a group listing. Monthly recurrences stay unknown. */
export function weekdaysFromPostingDays(text: string | null | undefined): number[] {
  const raw = normalizePostingDayText((text ?? "").trim());
  if (!raw) return [];
  if (/\b(first|second|third|fourth|fifth|last)\b/i.test(raw) || /\bof the month\b/i.test(raw)) return [];
  if (/\b(every\s*day|everyday|daily)\b/i.test(raw)) return [0, 1, 2, 3, 4, 5, 6];
  return WEEKDAY_PATTERNS.flatMap((pattern, day) => (pattern.test(raw) ? [day] : []));
}
