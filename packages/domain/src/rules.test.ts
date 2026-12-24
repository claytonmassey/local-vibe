import { describe, expect, it } from "vitest";
import { cleanPostBody, composeDraft, postLinks, splitPostLinks, unsupportedClaims } from "./drafts";
import { assessDirectoryQualification, assessEligibility, isFacebookGroupUrl, verifiedWindows } from "./eligibility";
import { ZIP_77354_CENTROID, haversineMiles } from "./distance";
import { mapPromotionCell, validateFacebookGroupRows } from "./import";
import { addPlanItem, opportunitiesForDate } from "./planning";
import { LOCAL_EVENTS, MONTH_GLANCE } from "./glance";
import { themeForDate } from "./themes";
import { addDays, civilWeekday, isIsoDate, startOfWeekMonday, weekDates, zonedLocalToUtc } from "./time";
import type { GroupListing, PlanDraft, RuleWindow } from "./types";

function codeOf(result: { ok: boolean; code?: string }): string {
  return result.ok ? "ok" : (result.code ?? "");
}

function group(overrides: Partial<GroupListing> = {}): GroupListing {
  return {
    id: "grp_test",
    name: "Test Group",
    url: "https://facebook.com/groups/fixture",
    city: "Magnolia",
    county: "Montgomery",
    zips: ["77354"],
    locality: "core",
    distanceMiles: 4.2,
    distanceMethod: "straight-line fixture",
    memberCount: 1500,
    countCheckedOn: "2026-11-01",
    countProvenance: "live",
    privacy: "public",
    joinAccess: "open_request",
    promotionStatus: "confirmed_allowed",
    ruleSummary: "Promotions allowed on listed days.",
    categories: ["Professional services"],
    audience: "business_ads",
    evidenceDate: "2026-11-01",
    confidence: "high",
    windows: [
      {
        id: "win_test",
        weekdays: [1],
        startLocal: "13:00",
        endLocal: "16:00",
        timeZone: "America/Chicago",
        maxPerWeek: 1,
        conditions: "One promo per week.",
      },
    ],
    listingStatus: "published",
    stale: false,
    correction: null,
    evidenceSummary: "Checked Nov 1.",
    internalNotes: "fixture",
    ambiguousRecurrence: null,
    fixture: true,
    ...overrides,
  };
}

describe("Facebook group links", () => {
  it("accepts a group's About page without accepting feeds or individual posts", () => {
    expect(isFacebookGroupUrl("https://web.facebook.com/groups/local-parents/about")).toBe(true);
    expect(isFacebookGroupUrl("https://www.facebook.com/groups/local-parents/about/")).toBe(true);
    for (const url of ["https://facebook.com/groups/FEED/about", "https://facebook.com/groups/discover", "https://facebook.com/groups/local-parents/posts/123"]) {
      expect(isFacebookGroupUrl(url)).toBe(false);
    }
  });

  it("treats a displayed group root and its linked About page as the same destination", () => {
    const preview = validateFacebookGroupRows([{ rowNumber: 5, name: "Synthetic group", urlText: "https://facebook.com/groups/local-parents", linkTarget: "https://www.facebook.com/groups/local-parents/about" }]);
    expect(preview).toMatchObject({ accepted: 1, issues: [] });
  });
});

describe("calendar dates", () => {
  it("accepts real calendar dates and rejects rollover dates", () => {
    expect(isIsoDate("2024-02-29")).toBe(true);
    for (const value of ["2026-02-29", "2026-04-31", "2026-13-01", "2026-2-01", "not-a-date", ""]) {
      expect(isIsoDate(value)).toBe(false);
    }
  });

  it("keeps Sunday as Setup Sunday and Monday as the week start", () => {
    expect(civilWeekday("2026-11-22")).toBe(0);
    expect(MONTH_GLANCE).toHaveLength(12);
    expect(MONTH_GLANCE[0].summary).toContain("New Year Goals");
    expect(LOCAL_EVENTS[0].place).toContain("Magnolia");
    expect(themeForDate("2026-11-22").name).toBe("Setup Sunday");
    expect(themeForDate("2026-11-16").name).toBe("Marketing Monday");
    expect(startOfWeekMonday("2026-11-22")).toBe("2026-11-16");
    expect(weekDates("2027-01-03")[0]).toBe("2026-12-28");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("converts Chicago civil times across standard time and daylight time", () => {
    const winter = zonedLocalToUtc("2026-01-15", "12:00", "America/Chicago");
    const summer = zonedLocalToUtc("2026-07-15", "12:00", "America/Chicago");
    expect(winter?.toISOString()).toBe("2026-01-15T18:00:00.000Z");
    expect(summer?.toISOString()).toBe("2026-07-15T17:00:00.000Z");
    expect(zonedLocalToUtc("2026-03-08", "02:30", "America/Chicago")).toBeNull();
  });
});

describe("eligibility", () => {
  const asOf = "2026-11-22";

  it("accepts a current allowed window", () => {
    expect(assessEligibility(group(), asOf).ok).toBe(true);
    expect(assessEligibility(group({ memberCount: 1000 }), asOf).ok).toBe(true);
  });

  it.each([NaN, Infinity, -Infinity, -1, 1000.5, Number.MAX_SAFE_INTEGER + 1])("rejects an unusable member count: %s", (memberCount) => {
    expect(codeOf(assessEligibility(group({ memberCount }), asOf))).toBe("invalid_count");
  });

  it("requires recognized count provenance without rejecting supported evidence sources", () => {
    expect(codeOf(assessEligibility(group({ countProvenance: null }), asOf))).toBe("missing_count_provenance");
    expect(codeOf(assessEligibility(group({ countProvenance: "unknown" as GroupListing["countProvenance"] }), asOf))).toBe("missing_count_provenance");
    for (const countProvenance of ["live", "screenshot", "historical"] as const) {
      expect(assessEligibility(group({ countProvenance }), asOf).ok).toBe(true);
    }
  });

  it("rejects absent, impossible and future count dates", () => {
    for (const countCheckedOn of [null, "", "   "]) {
      expect(codeOf(assessEligibility(group({ countCheckedOn }), asOf))).toBe("undated_count");
    }
    for (const countCheckedOn of ["2026-02-30", "2026-99-01", "not-a-date"]) {
      expect(codeOf(assessEligibility(group({ countCheckedOn }), asOf))).toBe("invalid_count_date");
    }
    expect(codeOf(assessEligibility(group({ countCheckedOn: "2026-11-23" }), asOf))).toBe("future_count_date");
  });

  it("requires a valid nonfuture rule check and a source summary", () => {
    expect(codeOf(assessEligibility(group({ evidenceDate: "not-a-date" }), asOf))).toBe("invalid_evidence_date");
    expect(codeOf(assessEligibility(group({ evidenceDate: "2026-02-30" }), asOf))).toBe("invalid_evidence_date");
    expect(codeOf(assessEligibility(group({ evidenceDate: "2026-11-23" }), asOf))).toBe("future_evidence_date");
    expect(codeOf(assessEligibility(group({ evidenceDate: null }), asOf))).toBe("missing_evidence");
    expect(codeOf(assessEligibility(group({ evidenceSummary: "   " }), asOf))).toBe("missing_evidence");
    expect(codeOf(assessEligibility(group(), "2026-02-30"))).toBe("invalid_date");
  });

  it("keeps directory qualification separate from permission to post", () => {
    for (const promotionStatus of ["unknown", "not_allowed"] as const) {
      const listing = group({ promotionStatus, evidenceDate: null, evidenceSummary: "", windows: [] });
      expect(assessDirectoryQualification(listing, asOf).ok).toBe(true);
      expect(assessEligibility(listing, asOf, { acknowledgeConditions: true }).ok).toBe(false);
    }
  });

  it("requires a direct group URL and assessed qualifying coverage", () => {
    for (const url of ["https://example.com/groups/test", "https://facebook.com/business-page", "https://facebook.com/groups/test/posts/123"]) {
      expect(codeOf(assessDirectoryQualification(group({ url }), asOf))).toBe("invalid_group_url");
    }
    for (const overrides of [
      { locality: "outside" }, { locality: "unknown" }, { distanceMiles: null },
      { distanceMiles: Infinity }, { distanceMiles: -1 }, { distanceMethod: "" },
    ] satisfies Partial<GroupListing>[]) {
      expect(codeOf(assessDirectoryQualification(group(overrides), asOf))).toBe("unverified_coverage");
    }
    expect(assessDirectoryQualification(group({ locality: "edge" }), asOf).ok).toBe(true);
  });

  it("retains day-only windows and rejects malformed or unsupported schedules", () => {
    const window = group().windows[0];
    expect(verifiedWindows(group({ windows: [{ ...window, startLocal: null, endLocal: null }] }))).toHaveLength(1);
    for (const overrides of [
      { weekdays: [] }, { weekdays: [1, 7] }, { weekdays: [1.5] }, { timeZone: "Not/AZone" },
      { startLocal: "25:00" }, { endLocal: "13:99" }, { startLocal: null, endLocal: "16:00" },
      { startLocal: "22:00", endLocal: "02:00" }, { maxPerWeek: 0 }, { maxPerWeek: NaN },
    ] satisfies Partial<RuleWindow>[]) {
      const listing = group({ windows: [{ ...window, ...overrides }] });
      expect(verifiedWindows(listing)).toHaveLength(0);
      expect(codeOf(assessEligibility(listing, asOf))).toBe("no_window");
    }
  });

  it("rejects thin, estimated, unknown, stale and undated evidence", () => {
    expect(assessEligibility(group({ memberCount: 999 }), asOf).ok).toBe(false);
    expect(codeOf(assessEligibility(group({ countProvenance: "estimate" }), asOf))).toBe("estimate_unapproved");
    expect(codeOf(assessEligibility(group({ promotionStatus: "unknown" }), asOf))).toBe("unknown_status");
    expect(codeOf(assessEligibility(group({ promotionStatus: "not_allowed" }), asOf))).toBe("not_allowed");
    expect(codeOf(assessEligibility(group({ stale: true }), asOf))).toBe("stale_evidence");
    expect(codeOf(assessEligibility(group({ evidenceDate: "2026-01-01" }), asOf))).toBe("stale_evidence");
    expect(codeOf(assessEligibility(group({ countCheckedOn: null }), asOf))).toBe("undated_count");
    expect(codeOf(assessEligibility(group({ windows: [], ambiguousRecurrence: "first Thursday" }), asOf))).toBe("no_window");
  });

  it("requires confirmation before a restricted slot is verified", () => {
    const restricted = group({ promotionStatus: "restricted" });
    expect(codeOf(assessEligibility(restricted, asOf))).toBe("needs_confirmation");
    const confirmed = assessEligibility(restricted, asOf, { acknowledgeConditions: true });
    expect(confirmed.ok && confirmed.kind).toBe("restricted_confirmed");
  });

  it("cannot acknowledge missing conditions on a restricted window", () => {
    const windows = [{ ...group().windows[0], conditions: "   " }];
    const restricted = group({ promotionStatus: "restricted", windows });
    expect(codeOf(assessEligibility(restricted, asOf))).toBe("missing_conditions");
    expect(codeOf(assessEligibility(restricted, asOf, { acknowledgeConditions: true }))).toBe("missing_conditions");
    expect(assessEligibility(group({ windows }), asOf).ok).toBe(true);
  });
});

describe("planning", () => {
  const listing = group();
  const existing: PlanDraft[] = [];

  it("suggests the Monday window and refuses a duplicate or a second weekly slot", () => {
    const monday = opportunitiesForDate([listing], "2026-11-16", existing);
    expect(monday).toHaveLength(1);
    expect(opportunitiesForDate([listing], "2026-11-17", existing)).toHaveLength(0);
    const added = addPlanItem({ group: listing, windowId: "win_test", date: "2026-11-16", kind: "verified", existing });
    expect(added.ok).toBe(true);
    const planned: PlanDraft[] = [{ groupId: listing.id, windowId: "win_test", date: "2026-11-16", status: "planned", kind: "verified" }];
    expect(codeOf(addPlanItem({ group: listing, windowId: "win_test", date: "2026-11-16", kind: "verified", existing: planned }))).toBe("duplicate");
    expect(addPlanItem({ group: listing, windowId: "win_test", date: "2026-11-23", kind: "verified", existing: planned }).ok).toBe(true);
    const done: PlanDraft[] = [{ ...planned[0], status: "done" }];
    expect(codeOf(addPlanItem({ group: listing, windowId: "win_test", date: "2026-11-16", kind: "verified", existing: done }))).toBe("duplicate");
  });

  it("lets an off-window note become a personal reminder without erasing the distinction", () => {
    const reminder = addPlanItem({ group: listing, date: "2026-11-18", kind: "personal_reminder", existing });
    expect(reminder.ok && reminder.kind).toBe("personal_reminder");
    expect(codeOf(addPlanItem({ group: listing, windowId: "win_test", date: "2026-11-18", kind: "verified", existing }))).toBe("outside_window");
  });

  it("rejects impossible dates for both verified slots and personal reminders", () => {
    for (const kind of ["verified", "personal_reminder"] as const) {
      expect(codeOf(addPlanItem({ group: listing, windowId: "win_test", date: "2026-02-30", kind, existing }))).toBe("invalid_date");
    }
    expect(opportunitiesForDate([listing], "2026-02-30", existing)).toEqual([]);
  });

  it("assesses evidence at the supplied current date rather than the requested posting date", () => {
    const futureCheck = group({ evidenceDate: "2026-11-23" });
    expect(opportunitiesForDate([futureCheck], "2026-11-23", existing, "2026-11-22")).toEqual([]);
    expect(codeOf(addPlanItem({ group: futureCheck, windowId: "win_test", date: "2026-11-23", asOf: "2026-11-22", kind: "verified", existing }))).toBe("future_evidence_date");
    expect(codeOf(addPlanItem({ group: listing, windowId: "win_test", date: "2026-11-16", asOf: "2027-03-01", kind: "verified", existing }))).toBe("stale_evidence");
  });

  it("requires acknowledgment for a restricted suggestion and keeps prohibited groups out", () => {
    const restricted = group({ promotionStatus: "restricted" });
    expect(opportunitiesForDate([restricted], "2026-11-16", existing)).toHaveLength(1);
    expect(codeOf(addPlanItem({ group: restricted, windowId: "win_test", date: "2026-11-16", kind: "verified", existing }))).toBe("needs_confirmation");
    expect(addPlanItem({ group: restricted, windowId: "win_test", date: "2026-11-16", kind: "verified", acknowledgeConditions: true, existing }).ok).toBe(true);
    for (const promotionStatus of ["unknown", "not_allowed"] as const) {
      expect(opportunitiesForDate([group({ promotionStatus })], "2026-11-16", existing)).toHaveLength(0);
    }
  });

  it("cannot select a malformed window just because another window qualifies", () => {
    const invalid = { ...listing.windows[0], id: "bad_window", timeZone: "Not/AZone" };
    const mixed = group({ windows: [...listing.windows, invalid] });
    expect(assessEligibility(mixed, "2026-11-16").ok).toBe(true);
    expect(codeOf(addPlanItem({ group: mixed, windowId: invalid.id, date: "2026-11-16", kind: "verified", existing }))).toBe("no_window");
    expect(opportunitiesForDate([mixed], "2026-11-16", existing)).toHaveLength(1);
  });
});

describe("drafts", () => {
  it("does not invent a testimonial or a discount", () => {
    const draft = composeDraft({
      businessName: "Wild Orchid Photography",
      category: "Photography",
      city: "Magnolia",
      zip: "77354",
      offerings: "Family sessions and brand portraits.",
      tone: "Friendly",
      themeName: "Thankful Thursday",
      themePrompt: "Share appreciation, an approved testimonial or community support.",
      talkingPoints: "",
      groupName: "Magnolia Community Businesses",
      conditions: "No direct booking links.",
    });
    expect(draft.body.toLowerCase()).not.toContain("% off");
    expect(draft.body.toLowerCase()).not.toContain("testimonial:");
    expect(draft.reminders.join(" ")).toMatch(/No testimonial was provided/);
    expect(draft.body).toContain("Family sessions and brand portraits.");
    expect(draft.body).not.toContain("Notes from you:");
    expect(draft.body).not.toContain("Written for");
    expect(draft.body).not.toContain("Group conditions:");
  });

  it("uses the owner's words as the post", () => {
    const draft = composeDraft({
      businessName: "Clay's Hut",
      category: "Photography",
      city: "Magnolia",
      zip: "77354",
      offerings: "",
      tone: "Friendly",
      themeName: "Thankful Thursday",
      themePrompt: "Share appreciation, an approved testimonial or community support.",
      talkingPoints: "This is a new post",
    });
    expect(draft.body).toBe("This is a new post");
    expect(draft.body).not.toContain("Offerings were not provided");
    expect(draft.body).not.toContain("Thankful Thursday for");
  });

  it("strips template notes so the preview is just the post", () => {
    expect(cleanPostBody([
      "Thankful Thursday for Clay's Hut.",
      "",
      "Notes from you:",
      "This is a new post",
      "",
      "Written for Moms of SPRING.",
      "Group conditions: Be respectful.",
    ].join("\n"))).toBe("Thankful Thursday for Clay's Hut.\n\nThis is a new post");
    expect(cleanPostBody(undefined)).toBe("");
    expect(cleanPostBody(null)).toBe("");
  });

  it("keeps links in the post text", () => {
    expect(splitPostLinks("See https://posternia.com and www.example.com.")).toEqual([
      { kind: "text", value: "See " },
      { kind: "link", value: "https://posternia.com", href: "https://posternia.com" },
      { kind: "text", value: " and " },
      { kind: "link", value: "www.example.com", href: "https://www.example.com" },
      { kind: "text", value: "." },
    ]);
    expect(postLinks("Book at https://clayshut.example/session")).toEqual(["https://clayshut.example/session"]);
  });

  it("includes only the profile facts that were saved", () => {
    const draft = composeDraft({
      businessName: "Wild Orchid Photography",
      category: "Photography",
      city: "Magnolia",
      zip: "77354",
      offerings: "Family sessions.",
      audience: "Families",
      serviceArea: "",
      hours: "By appointment",
      contact: "",
      boundaries: "No discounts",
      tone: "Friendly",
      themeName: "Work It Wednesday",
      themePrompt: "Show the work.",
      talkingPoints: "",
    });
    expect(draft.body).toContain("Who it is for: Families");
    expect(draft.body).toContain("Hours: By appointment");
    expect(draft.body).not.toContain("Also works in");
    expect(draft.body).not.toContain("No discounts");
    expect(draft.reminders.join(" ")).toContain("Leave out: No discounts");
  });

  it("flags a discount or a testimonial that was not in the notes", () => {
    expect(unsupportedClaims("Book this week and save 20% off.", "Family sessions.")).toEqual(["20%"]);
    expect(unsupportedClaims("A client left this testimonial.", "Family sessions.")).toEqual(["testimonial"]);
    expect(unsupportedClaims("We are running 10% off this week.", "Notes: 10% off this week.")).toEqual([]);
  });
});

describe("import and distance", () => {
  it("uses the hyperlink target when Excel displays a friendly label", () => {
    const preview = validateFacebookGroupRows([{
      rowNumber: 5,
      name: "Example Group",
      urlText: "(20+) Example Group | Facebook",
      linkTarget: "https://www.facebook.com/groups/example/?ref=share",
      memberCount: "1500",
      countCheckedOn: "2026-11-01",
      promotion: "Yes",
    }]);
    expect(preview.accepted).toBe(1);
    expect(preview.issues).toEqual([]);
  });

  it("flags different groups on the same host but tolerates equivalent direct links", () => {
    const bad = validateFacebookGroupRows([{
      rowNumber: 5, name: "Example Group", urlText: "https://facebook.com/groups/first",
      linkTarget: "https://www.facebook.com/groups/second",
    }]);
    expect(bad.accepted).toBe(0);
    expect(bad.issues.map((issue) => issue.code)).toContain("misleading_hyperlink");
    const good = validateFacebookGroupRows([{
      rowNumber: 5, name: "Example Group", urlText: "https://m.facebook.com/groups/example",
      linkTarget: "https://www.facebook.com/groups/example/?ref=share",
    }]);
    expect(good.accepted).toBe(1);
    expect(good.issues).toEqual([]);
  });

  it("rejects non-group targets and stages incomplete evidence only for review", () => {
    for (const linkTarget of ["https://example.com/groups/test", "https://facebook.com/page", "https://facebook.com/groups/discover", "not-a-url"]) {
      expect(isFacebookGroupUrl(linkTarget)).toBe(false);
      const preview = validateFacebookGroupRows([{ rowNumber: 5, name: "Example", urlText: "Open group", linkTarget }]);
      expect(preview.accepted).toBe(0);
      expect(preview.issues.map((issue) => issue.code)).toContain("invalid_group_url");
    }
    const incomplete = validateFacebookGroupRows([{
      rowNumber: 5, name: "Example", linkTarget: "https://facebook.com/groups/test",
      promotion: "Yes", memberCount: "1500", countCheckedOn: "2026-02-30",
    }]);
    expect(incomplete.accepted).toBe(1);
    expect(incomplete.issues.map((issue) => issue.code)).toEqual(["insufficient_evidence"]);
  });

  it("flags a misleading hyperlink and a verified row with no count date", () => {
    const preview = validateFacebookGroupRows([
      { rowNumber: 5, name: "", urlText: "" },
      {
        rowNumber: 6,
        name: "Example Group",
        urlText: "https://facebook.com/groups/example",
        linkTarget: "https://evil.example/groups/example",
        promotion: "Yes",
        memberCount: "1200",
      },
      { rowNumber: 7, name: "Thin", urlText: "https://facebook.com/groups/thin", promotion: "Maybe", zip: "7735" },
    ]);
    expect(preview.skipped).toBe(1);
    expect(preview.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining(["misleading_hyperlink", "insufficient_evidence", "unmapped_value", "bad_zip"]),
    );
    expect(mapPromotionCell("Conditional")).toBe("restricted");
  });

  it("measures a straight line from the fixture centroid", () => {
    const miles = haversineMiles(ZIP_77354_CENTROID, { lat: 30.2094, lng: -95.7508 });
    expect(miles).toBe(0);
  });
});
