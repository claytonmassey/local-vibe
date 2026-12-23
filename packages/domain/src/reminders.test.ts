import { describe, expect, it } from "vitest";
import { joinReminderTime, reminderMoments, reminderTimeLabel, splitReminderTime, zonedLocalToDate } from "./reminders";

const item = {
  date: "2026-12-10",
  kind: "verified" as const,
  status: "planned" as const,
  groupName: "Magnolia Neighbors",
  timeLabel: "9–11 AM",
  notes: "",
};

describe("reminder clock", () => {
  it("splits and joins an exact hour and minute", () => {
    expect(splitReminderTime("13:07")).toEqual({ hour: 1, minute: 7, period: "PM" });
    expect(joinReminderTime(1, 7, "PM")).toBe("13:07");
    expect(joinReminderTime(12, 0, "AM")).toBe("00:00");
    expect(reminderTimeLabel("13:07")).toBe("1:07 PM");
  });
});

describe("reminder moments", () => {
  it("places 8:00 America/Chicago on the matching UTC instant in winter", () => {
    expect(zonedLocalToDate("2026-12-10", "08:00", "America/Chicago").toISOString()).toBe("2026-12-10T14:00:00.000Z");
  });

  it("keeps the chosen minutes on the reminder instant", () => {
    expect(zonedLocalToDate("2026-12-23", "13:31", "America/Chicago").toISOString()).toBe("2026-12-23T19:31:00.000Z");
    const now = new Date("2026-12-23T19:20:00.000Z");
    const moments = reminderMoments(
      [{ ...item, date: "2026-12-23", timeLabel: "can take a post" }],
      { enabled: true, windows: true, personal: false, time: "13:31" },
      "America/Chicago",
      now,
    );
    expect(moments).toHaveLength(1);
    expect(moments[0].at.toISOString()).toBe("2026-12-23T19:31:00.000Z");
  });

  it("schedules a planned posting window and skips finished or turned-off kinds", () => {
    const now = new Date("2026-12-09T15:00:00.000Z");
    const moments = reminderMoments(
      [
        item,
        { ...item, date: "2026-12-11", status: "done" },
        { ...item, date: "2026-12-12", kind: "personal_reminder", notes: "Bring cards" },
      ],
      { enabled: true, windows: true, personal: false, time: "08:00" },
      "America/Chicago",
      now,
    );
    expect(moments.map((moment) => moment.date)).toEqual(["2026-12-10"]);
    expect(moments[0].body).toBe("Magnolia Neighbors, 9–11 AM");
    expect(moments[0].title).toBe("Posternia");
  });

  it("returns nothing when reminders are off", () => {
    const moments = reminderMoments([item], { enabled: false, windows: true, personal: true, time: "08:00" }, "America/Chicago", new Date("2026-12-09T15:00:00.000Z"));
    expect(moments).toEqual([]);
  });

  it("uses a group posting time when one is set", () => {
    const now = new Date("2026-12-09T15:00:00.000Z");
    const moments = reminderMoments(
      [{ ...item, notifyAt: "09:00", timeLabel: "can take a post, 9:00–11:00" }],
      { enabled: true, windows: true, personal: true, time: "08:00" },
      "America/Chicago",
      now,
    );
    expect(moments).toHaveLength(1);
    expect(moments[0].at.toISOString()).toBe("2026-12-10T15:00:00.000Z");
    expect(moments[0].body).toBe("Magnolia Neighbors, can take a post, 9:00–11:00");
  });

  it("keeps a reminder from earlier today inside the grace window", () => {
    const now = new Date("2026-12-10T15:00:00.000Z");
    const moments = reminderMoments([item], { enabled: true, windows: true, personal: true, time: "08:00" }, "America/Chicago", now, { graceMs: 12 * 60 * 60 * 1000 });
    expect(moments).toHaveLength(1);
    expect(moments[0].at.toISOString()).toBe("2026-12-10T14:00:00.000Z");
  });
});
