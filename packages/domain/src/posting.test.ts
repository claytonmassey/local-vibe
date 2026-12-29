import { describe, expect, it } from "vitest";
import { isEverydayPosting, normalizePostingSchedule, postingDates, postingDaysLabel, postingWeekdaysForGroup, weekdaysFromPostingDays } from "./posting";

describe("posting schedules", () => {
  it("keeps unique weekdays and clock times", () => {
    const schedule = normalizePostingSchedule({
      weekdays: [4, 2, 2, 9],
      startLocal: "09:00",
      endLocal: "11:00",
      timeZone: "America/Chicago",
      notes: "  One post.  ",
    });
    expect(schedule.weekdays).toEqual([2, 4]);
    expect(schedule.startLocal).toBe("09:00");
    expect(schedule.notes).toBe("One post.");
    expect(postingDaysLabel(schedule.weekdays)).toBe("Tuesday, Thursday");
  });

  it("lists the dates a joined group can take a post", () => {
    const schedule = normalizePostingSchedule({ weekdays: [2, 4], startLocal: "09:00", endLocal: "11:00" });
    expect(postingDates(schedule, "2026-12-22", "2026-12-25")).toEqual(["2026-12-22", "2026-12-24"]);
  });

  it("reads weekly posting days and leaves monthly recurrences unknown", () => {
    expect(weekdaysFromPostingDays("Tuesday and Thursday mornings")).toEqual([2, 4]);
    expect(weekdaysFromPostingDays("Mon, Wed")).toEqual([1, 3]);
    expect(weekdaysFromPostingDays("First Tuesday of the month")).toEqual([]);
    expect(weekdaysFromPostingDays("No Specific Date")).toEqual([]);
    expect(weekdaysFromPostingDays("Every Day")).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(weekdaysFromPostingDays("Monday (paid) Wednesday Every Day")).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(weekdaysFromPostingDays("Monday and Wednesay")).toEqual([1, 3]);
  });

  it("treats seven named days as everyday posting", () => {
    expect(postingWeekdaysForGroup({ postingDays: "Every Day" })).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(isEverydayPosting([0, 1, 2, 3, 4, 5, 6])).toBe(true);
    expect(isEverydayPosting([1, 3, 6])).toBe(false);
  });
});
