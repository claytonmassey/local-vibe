import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GroupListing } from "@marketmap/domain";
import { captureGroupBody, isoDate } from "@marketmap/contracts";
import {
  commitImport, createPlanItem, getGroup, getHome, getOpportunities, getPlan, importGroupCsv, previewGroup,
  generateDraft, getBusiness, getPublisherGroup, listAllDrafts, listBusinesses, listDraftsForDate, listFollowedGroups, listGroups, patchPlanItem, postingReminders, recommendedGroups, resolveCorrection,
  saveBusiness, saveBusinessLogo, clearBusinessLogo, savePublisherGroup, setFavorite, submitCorrection, approveGroup, removeGroup, captureGroup, type Actor,
} from "./services";
import { parseGroupWorkbook } from "./workbook-import";
import { groupVerificationBody, type GroupVerificationInput } from "./verification";
import { readStore, updateStore } from "./store";

let directory: string;
let buyer: Actor;
let publisher: Actor;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "postlocal-services-"));
  vi.stubEnv("POSTLOCAL_STORE_PATH", join(directory, "store.json"));
  vi.stubEnv("DATABASE_URL", "");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T18:00:00Z"));
  updateStore((store) => { store.planItems = []; store.corrections = []; });
  const store = readStore();
  buyer = { user: store.users[0], business: store.businesses[0], entitled: true };
  publisher = { user: store.users[1], business: null, entitled: false };
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

async function workbook(overrides: Record<string, ExcelJS.CellValue> = {}) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Facebook Groups");
  sheet.addRow(["PostLocal — Facebook Groups Master Directory"]);
  sheet.addRow(["Business Category and Community / Audience Type are separate."]);
  sheet.addRow([]);
  const values: Record<string, ExcelJS.CellValue> = {
    "Group ID": "research-1", "Group Name": "Synthetic Magnolia Parents",
    "Facebook Group URL": { text: "(20+) Synthetic Magnolia Parents | Facebook", hyperlink: "https://www.facebook.com/groups/postlocal-synthetic-parents" },
    City: "Magnolia", County: "Montgomery", "ZIP Code(s) Served": "77354; 77355",
    "Member Count": 6300, "Member Count Checked On": "",
    "Business Category": "Photography; Home services", "Community / Audience Type": "Moms / Parents",
    "Promotion Allowed?": "Conditional", "Allowed Posting Days": "First Tuesday of the month",
    "Posting Frequency": "Monthly", "Rules Summary": "Use the designated local business thread.",
    "Group Privacy": "Private", "Last Verified Date": "", "Verification Status": "Verified",
    "Research Source / Notes": "Unverified source note for publisher review.",
    ...overrides,
  };
  sheet.addRow(Object.keys(values));
  sheet.addRow(Object.values(values));
  return new Uint8Array(await book.xlsx.writeBuffer());
}

function verifiedInput(id = "grp_magnolia"): GroupVerificationInput {
  const record = getPublisherGroup(publisher, id);
  return groupVerificationBody.parse({
    ...record,
    sourceType: "group_rules",
    sourceUrl: "https://www.facebook.com/groups/marketmap.fixture.magnolia/about",
  });
}

describe("publisher workbook import", () => {
  it("reads the template's real hyperlink and separate taxonomy, retaining incomplete records for review", async () => {
    const bytes = await workbook();
    const parsed = await parseGroupWorkbook(bytes);
    expect(parsed.preview).toMatchObject({ accepted: 1, blockingIssues: 0, reviewRequired: 1 });
    expect(parsed.preview.issues).toContainEqual(expect.objectContaining({ code: "insufficient_evidence" }));
    expect(parsed.groups[0]).toMatchObject({
      url: "https://www.facebook.com/groups/postlocal-synthetic-parents", memberCount: 6300,
      categories: ["Photography", "Home services"], audience: "Moms / Parents", zips: ["77354", "77355"],
      locality: "unknown", countCheckedOn: null, countProvenance: null,
      listingStatus: "review", fixture: false, windows: [], promotionStatus: "restricted",
      ambiguousRecurrence: "First Tuesday of the month",
    });
    expect(parsed.groups[0].sourceFields?.["verification status"]).toBe("Verified");
    expect(parsed.groups[0].sourceFields?.["posting frequency"]).toBe("Monthly");
  });

  it("requires the exact preview before committing, leaves previews unchanged, and safely handles a repeated import", async () => {
    const bytes = await workbook();
    const before = readStore().groups.length;
    const preview = await commitImport(publisher, { bytes, filename: "test.xlsx", commit: false });
    expect(readStore().groups).toHaveLength(before);
    await expect(commitImport(publisher, { bytes, filename: "test.xlsx", commit: true, previewHash: "wrong" })).rejects.toMatchObject({ code: "preview_required", status: 409 });
    const first = await commitImport(publisher, { bytes, filename: "test.xlsx", commit: true, previewHash: preview.previewHash });
    const second = await commitImport(publisher, { bytes, filename: "test.xlsx", commit: true, previewHash: preview.previewHash });
    expect(first).toMatchObject({ committed: true, inserted: 1, existing: 0 });
    expect(second).toMatchObject({ committed: true, inserted: 0, existing: 1 });
    expect(readStore().groups).toHaveLength(before + 1);
    expect(listGroups(buyer, {}).items.some((item) => item.name === "Synthetic Magnolia Parents")).toBe(false);
    const persisted = JSON.parse(readFileSync(join(directory, "store.json"), "utf8"));
    expect(persisted.groups.at(-1).listingStatus).toBe("review");
    updateStore((store) => { store.groups.at(-1)!.url = "https://www.facebook.com/groups/renamed-synthetic-parents"; });
    const afterUrlEdit = await commitImport(publisher, { bytes, filename: "test.xlsx", commit: true, previewHash: preview.previewHash });
    expect(afterUrlEdit).toMatchObject({ inserted: 1 });
    expect(new Set(readStore().groups.map((group) => group.id)).size).toBe(readStore().groups.length);
  });

  it("blocks misleading hyperlinks and rejects nonpublishers before parsing files", async () => {
    const bytes = await workbook({ "Facebook Group URL": { text: "https://www.facebook.com/groups/different", hyperlink: "https://www.facebook.com/groups/postlocal-synthetic-parents" } });
    const preview = await commitImport(publisher, { bytes, filename: "bad.xlsx", commit: false });
    expect(preview.preview.blockingIssues).toBeGreaterThan(0);
    const result = await commitImport(publisher, { bytes, filename: "bad.xlsx", commit: true, previewHash: preview.previewHash });
    expect(result.committed).toBe(false);
    await expect(commitImport(buyer, { bytes: new Uint8Array(), filename: "bad.xlsx", commit: true })).rejects.toMatchObject({ status: 403 });
  });

  it("preserves actual Excel dates instead of treating date cells as display text", async () => {
    const bytes = await workbook({ "Member Count Checked On": new Date("2026-11-30T00:00:00Z") });
    const parsed = await parseGroupWorkbook(bytes);
    expect(parsed.groups[0].countCheckedOn).toBe("2026-11-30");
    expect(parsed.preview.issues).not.toContainEqual(expect.objectContaining({ code: "insufficient_evidence" }));
  });

  it("normalizes a supported Facebook host without silently dropping its row", async () => {
    const bytes = await workbook({ "Facebook Group URL": "https://web.facebook.com/groups/postlocal-synthetic-parents" });
    const parsed = await parseGroupWorkbook(bytes);
    expect(parsed.preview).toMatchObject({ accepted: 1, blockingIssues: 0 });
    expect(parsed.groups[0].url).toBe("https://www.facebook.com/groups/postlocal-synthetic-parents");
  });

  it("reads rich-text hyperlink labels and group about links from the real template format", async () => {
    const label = "(20+) Synthetic Magnolia Parents | Facebook";
    const richLink = {
      text: { richText: [{ font: { underline: true }, text: label }] },
      hyperlink: "https://www.facebook.com/groups/postlocal-synthetic-parents/about",
    } as unknown as ExcelJS.CellHyperlinkValue;
    const parsed = await parseGroupWorkbook(await workbook({ "Facebook Group URL": richLink }));
    expect(parsed.preview).toMatchObject({ accepted: 1, blockingIssues: 0 });
    expect(parsed.groups[0].url).toBe("https://www.facebook.com/groups/postlocal-synthetic-parents");
    expect(parsed.groups[0].sourceFields?.["facebook group url"]).toBe(label);
  });
});

describe("group CSV import", () => {
  it("lists a staff CSV import without marking it as a verified posting slot", () => {
    const csv = [
      "Group Name,Facebook Group URL,City,County,ZIP Code(s) Served,Promotion Allowed?",
      "CSV Magnolia,https://www.facebook.com/groups/csv-magnolia,Magnolia,Montgomery,\"77354, 77355\",Conditional",
    ].join("\n");
    const preview = importGroupCsv(publisher, { csv, commit: false });
    expect(preview.preview.accepted).toBe(1);
    const result = importGroupCsv(publisher, { csv, commit: true });
    expect(result).toMatchObject({ committed: true, inserted: 1, existing: 0 });
    const group = readStore().groups.find((item) => item.url === "https://www.facebook.com/groups/csv-magnolia");
    expect(group).toMatchObject({
      listingStatus: "published",
      promotionStatus: "restricted",
      county: "Montgomery",
      windows: [],
      evidenceDate: null,
      fixture: false,
    });
    expect(group?.zips).toEqual(["77354", "77355"]);
  });

  it("keeps an already listed group out of the CSV preview", () => {
    const csv = [
      "Group Name,Facebook Group URL,City",
      "Magnolia Community Businesses,https://www.facebook.com/groups/Marketmap.Fixture.Magnolia/about,Magnolia",
      "CSV Magnolia,https://www.facebook.com/groups/csv-magnolia-new,Magnolia",
    ].join("\n");
    const preview = importGroupCsv(publisher, { csv, commit: false });
    expect(preview.preview.accepted).toBe(1);
    expect(preview.preview.issues.some((issue) => issue.message === "That group is already in the directory.")).toBe(true);
    const result = importGroupCsv(publisher, { csv, commit: true });
    expect(result).toMatchObject({ committed: true, inserted: 1, existing: 1 });
  });
});

describe("duplicate group submissions", () => {
  const details = {
    county: "",
    region: "",
    zips: "",
    memberCount: "",
    category: "",
    audience: "",
    promotion: "",
    postingDays: "",
    postingFrequency: "",
    approvalRequired: "",
    privacy: "",
    rules: "",
    notes: "",
  };

  it("rejects a group that is already listed, even when the link uses different casing", async () => {
    const { submitGroup } = await import("./services");
    await expect(submitGroup(buyer, {
      name: "Magnolia Community Businesses",
      url: "https://www.facebook.com/groups/Marketmap.Fixture.Magnolia/about",
      city: "Magnolia",
      note: "Duplicate check.",
      image: "",
      ...details,
    })).rejects.toMatchObject({ code: "already_listed", message: "That group is already in the directory." });
  });

  it("reports an existing group before the rest of the form is filled", async () => {
    const page = await previewGroup(buyer, "https://m.facebook.com/groups/oldmagnolia");
    expect(page.existing).toMatchObject({ name: "Old Magnolia Business page", message: "That group is already in the directory." });
  });
});

describe("manual posting plan integrity", () => {
  it("revalidates moved dates, duplicate windows and weekly limits without partially saving failed edits", () => {
    const item = createPlanItem(buyer, { groupId: "grp_magnolia", windowId: "win_magnolia", date: "2026-12-01", kind: "verified", notes: "Keep this note" });
    const other = createPlanItem(buyer, { groupId: "grp_magnolia", windowId: "win_magnolia", date: "2026-12-03", kind: "verified" });
    expect(() => patchPlanItem(buyer, item.id, { revision: 1, date: "2026-12-02", notes: "Should not save" })).toThrowError(expect.objectContaining({ code: "outside_window" }));
    expect(() => patchPlanItem(buyer, item.id, { revision: 1, date: other.date })).toThrowError(expect.objectContaining({ code: "duplicate" }));
    expect(readStore().planItems.find((entry) => entry.id === item.id)).toMatchObject({ revision: 1, date: "2026-12-01", notes: "Keep this note" });

    updateStore((store) => { store.groups.find((group) => group.id === "grp_magnolia")!.windows[0].maxPerWeek = 1; });
    const previousWeek = createPlanItem(buyer, { groupId: "grp_magnolia", windowId: "win_magnolia", date: "2026-11-26", kind: "verified" });
    expect(() => patchPlanItem(buyer, previousWeek.id, { revision: 1, date: "2026-12-03" })).toThrowError(expect.objectContaining({ code: "duplicate" }));
    const next = patchPlanItem(buyer, item.id, { revision: 1, date: "2026-12-08", notes: "Next week" });
    expect(next).toMatchObject({ revision: 2, date: "2026-12-08", notes: "Next week", timeZone: "America/Chicago" });
    expect(() => patchPlanItem(buyer, previousWeek.id, { revision: 1, date: "2026-12-01" })).toThrowError(expect.objectContaining({ code: "frequency_limit" }));
    expect(() => patchPlanItem(buyer, item.id, { revision: 1, notes: "Stale write" })).toThrowError(expect.objectContaining({ status: 409 }));
  });

  it("requires renewed restricted acknowledgment for rescheduling, respects entitlement, and prevents another business editing", () => {
    updateStore((store) => { store.groups.find((group) => group.id === "grp_magnolia")!.promotionStatus = "restricted"; });
    const item = createPlanItem(buyer, { groupId: "grp_magnolia", windowId: "win_magnolia", date: "2026-12-01", kind: "verified", acknowledgeConditions: true });
    expect(() => patchPlanItem(buyer, item.id, { revision: 1, date: "2026-12-03" })).toThrowError(expect.objectContaining({ code: "needs_confirmation" }));
    expect(() => patchPlanItem({ ...buyer, entitled: false }, item.id, { revision: 1, date: "2026-12-03", acknowledgeConditions: true })).toThrowError(expect.objectContaining({ status: 403 }));
    const someoneElse = { ...buyer, business: { ...buyer.business!, id: "another-business" } };
    expect(() => patchPlanItem(someoneElse, item.id, { revision: 1, notes: "Not mine" })).toThrowError(expect.objectContaining({ status: 404 }));
    expect(patchPlanItem(buyer, item.id, { revision: 1, date: "2026-12-03", acknowledgeConditions: true })).toMatchObject({ revision: 2, date: "2026-12-03" });
  });

  it("uses today's evidence for future opportunities and flags plans when their rules change", () => {
    expect(getOpportunities(buyer, "2027-03-02").items.some((item) => item.groupId === "grp_magnolia")).toBe(true);
    expect(getHome(buyer, "2027-03-02").suggestions.some((item) => item.groupId === "grp_magnolia")).toBe(true);
    const item = createPlanItem(buyer, { groupId: "grp_magnolia", windowId: "win_magnolia", date: "2026-12-03", kind: "verified" });
    updateStore((store) => { store.groups.find((group) => group.id === "grp_magnolia")!.stale = true; });
    expect(getPlan(buyer, item.date, item.date).items[0]).toMatchObject({ kindLabel: "Needs rule review", statusLabel: "Review required" });
    expect(() => patchPlanItem(buyer, item.id, { revision: 1, date: "2026-12-08" })).toThrowError(expect.objectContaining({ code: "stale_evidence" }));
    expect(isoDate.safeParse("2026-02-30").success).toBe(false);
  });
});

describe("publisher evidence and correction history", () => {
  it("requires evidence to publish and preserves both versions while rejecting a stale form", () => {
    const input = verifiedInput();
    input.sourceUrl = "";
    expect(() => savePublisherGroup(publisher, "grp_magnolia", input)).toThrowError(expect.objectContaining({ code: "missing_evidence" }));
    input.sourceUrl = "https://www.facebook.com/groups/marketmap.fixture.magnolia/about";
    input.group.ruleSummary = "Reviewed current weekday rule.";
    const saved = savePublisherGroup(publisher, "grp_magnolia", input);
    expect(saved.fingerprint).not.toBe(input.fingerprint);
    expect(saved.group.fixture).toBe(true);
    expect(readStore().verificationLog?.at(-1)).toMatchObject({ sourceType: "group_rules", verifierId: publisher.user.id, after: { ruleSummary: "Reviewed current weekday rule." } });
    expect(readStore().verificationLog?.at(-1)?.before.ruleSummary).not.toBe(saved.group.ruleSummary);
    expect(() => savePublisherGroup(publisher, "grp_magnolia", input)).toThrowError(expect.objectContaining({ status: 409 }));
    expect(() => getPublisherGroup(buyer, "grp_magnolia")).toThrowError(expect.objectContaining({ status: 403 }));
  });

  it("allows incomplete research saves but never promotes an unqualified record", () => {
    const input = verifiedInput();
    input.sourceType = "";
    input.sourceUrl = "";
    input.group.listingStatus = "review";
    input.group.memberCount = null;
    input.group.countCheckedOn = null;
    const saved = savePublisherGroup(publisher, "grp_magnolia", input);
    const publish = { ...input, fingerprint: saved.fingerprint, group: { ...input.group, listingStatus: "published" as const } };
    expect(() => savePublisherGroup(publisher, "grp_magnolia", publish)).toThrowError(expect.objectContaining({ code: "undated_count" }));
    expect(readStore().groups.find((group) => group.id === "grp_magnolia")?.listingStatus).toBe("review");
  });

  it("records correction resolution without duplicating it on retry", () => {
    const correction = submitCorrection(buyer, "grp_magnolia", "Please check the current Tuesday posting window.");
    const before = readStore().history.length;
    resolveCorrection(publisher, correction.id, "Checked the rules and updated the posting window.");
    resolveCorrection(publisher, correction.id, "Repeated request");
    expect(readStore().corrections.find((item) => item.id === correction.id)?.status).toBe("reviewed");
    expect(readStore().history).toHaveLength(before + 1);
    expect(readStore().history.at(-1)?.text).toContain("Checked the rules");
  });

  it("lists businesses that joined a group without exposing account emails", () => {
    const detail = getGroup(buyer, "grp_magnolia");
    expect(detail.members).toEqual([
      expect.objectContaining({
        id: "biz_sara",
        name: "Wild Orchid Photography",
        town: "Magnolia",
        category: "Photography",
        you: true,
        fixture: true,
      }),
    ]);
    expect(JSON.stringify(detail.members)).not.toContain("@");
    expect(getGroup(buyer, "grp_montgomery").members).toEqual([]);
  });

  it("filters groups by town radius and measures distance from that town", () => {
    const nearby = listGroups(buyer, { city: "Magnolia", radius: "15" });
    expect(nearby.items.some((group) => group.id === "grp_magnolia")).toBe(true);
    expect(nearby.items.some((group) => group.city === "Houston")).toBe(false);
    expect(nearby.items.every((group) => group.distanceLabel !== "Distance unknown")).toBe(true);
    const wider = listGroups(buyer, { city: "Magnolia", radius: "50" });
    expect(wider.items.some((group) => group.city === "Houston" || group.locationLabel.includes("Houston"))).toBe(true);
    expect(wider.total).toBeGreaterThan(nearby.total);
    const fromBusinessTown = listGroups(buyer, { radius: "15" });
    expect(fromBusinessTown.items.some((group) => group.city === "Houston")).toBe(false);
    expect(fromBusinessTown.total).toBe(nearby.total);
  });

  it("searches groups by town, ZIP, category, and rule text", () => {
    const byTown = listGroups(buyer, { q: "tomball" });
    expect(byTown.items.some((group) => group.locationLabel.toLowerCase().includes("tomball") || group.city.toLowerCase().includes("tomball"))).toBe(true);
    const byZip = listGroups(buyer, { q: "77354" });
    expect(byZip.items.length).toBeGreaterThan(0);
    const byRule = listGroups(buyer, { q: "personal items" });
    expect(byRule.items.some((group) => group.id === "grp_buysell")).toBe(true);
  });

  it("filters business type independently from community type and keeps all-business listings available", () => {
    updateStore((store) => {
      const template = store.groups[0];
      store.groups = [
        { ...template, id: "parents", categories: ["Photography"], audience: "Moms / Parents" },
        { ...template, id: "all", categories: ["All businesses"], audience: "General community" },
        { ...template, id: "retail", categories: ["Retail"], audience: "Moms / Parents" },
      ] as GroupListing[];
    });
    expect(listGroups(buyer, { category: "Photography" }).items.map((group) => group.id).sort()).toEqual(["all", "parents"]);
    expect(listGroups(buyer, { category: "Photography", audience: "Moms / Parents" }).items.map((group) => group.id)).toEqual(["parents"]);
    expect(listGroups(buyer, { category: "Photography" }).filterOptions.audiences).toContain("Moms / Parents");
  });

  it("lists followed groups on home and recommends groups from town and business type", async () => {
    const home = getHome(buyer);
    expect(home.followed.some((item) => item.id === "grp_magnolia")).toBe(true);
    expect(listFollowedGroups(buyer).map((group) => group.id)).toEqual(home.followed.map((group) => group.id));
    expect(listFollowedGroups({ ...buyer, entitled: false }).map((group) => group.id)).toEqual(home.followed.map((group) => group.id));
    expect(home.counts.groups).toBe(home.followed.length);
    expect(home.counts.groups).toBeGreaterThan(0);
    expect(home.businessCategory).toBe("Photography");
    expect(home.businessTown).toBe("Magnolia");
    const recommended = recommendedGroups(buyer);
    expect(recommended.items.every((item) => item.id !== "grp_magnolia")).toBe(true);
    expect(recommended.items.length).toBeGreaterThan(0);
    expect(recommended.items[0]?.reason.length).toBeGreaterThan(0);
    const directory = await listBusinesses(buyer);
    expect(directory.items.some((item) => item.name === "Wild Orchid Photography" && item.category === "Photography" && item.town === "Magnolia")).toBe(true);
    expect(directory.items.some((item) => item.offerings.toLowerCase().includes("brand portraits"))).toBe(true);
    expect(JSON.stringify(directory)).not.toContain("@");
    const byService = await listBusinesses(buyer, { q: "portraits" });
    expect(byService.items.some((item) => item.name === "Wild Orchid Photography")).toBe(true);
    const byTown = await listBusinesses(buyer, { town: "The Woodlands" });
    expect(byTown.items.some((item) => item.id === "biz_sara")).toBe(true);
    expect(byTown.filterOptions.categories).toContain("Photography");
  });

  it("saves website, services, and names on the business profile", async () => {
    const saved = await saveBusiness(buyer, {
      ownerName: "Sara Hale",
      businessName: "Wild Orchid Photography",
      category: "Photography",
      town: "Magnolia",
      zip: "77354",
      timeZone: "America/Chicago",
      about: "A Magnolia studio for family sessions.",
      services: "Family sessions\nBrand portraits",
      offerings: "Family sessions and brand portraits at the Magnolia studio.",
      audience: "Families and local brands",
      serviceArea: "Magnolia and The Woodlands",
      hours: "Sessions by appointment",
      website: "wildorchid.example",
      phone: "281-555-0100",
      email: "hello@wildorchid.example",
      contact: "",
      boundaries: "",
      tone: "Friendly",
    });
    expect(saved.business?.ownerName).toBe("Sara Hale");
    expect(saved.business?.website).toBe("https://wildorchid.example");
    expect(saved.business?.services).toContain("Brand portraits");
    expect(saved.business?.serviceTypes).toEqual(["Family sessions", "Brand portraits"]);
    expect(saved.business?.categories).toEqual(["Photography"]);
    const listing = await getBusiness(buyer, saved.business!.id);
    expect(listing.website).toBe("https://wildorchid.example");
    expect(listing.phone).toBe("281-555-0100");
    expect(listing.serviceTypes).toEqual(["Family sessions", "Brand portraits"]);
    const byService = await listBusinesses(buyer, { q: "brand portraits" });
    expect(byService.items.some((item) => item.id === saved.business?.id)).toBe(true);
    const byType = await listBusinesses(buyer, { category: "Brand portraits" });
    expect(byType.items.some((item) => item.id === saved.business?.id)).toBe(true);
    expect(byType.filterOptions.categories).toContain("Brand portraits");
    const multi = await saveBusiness(buyer, {
      ownerName: "Sara Hale",
      businessName: "Wild Orchid Photography",
      category: "Photography, Portraits",
      town: "Magnolia",
      zip: "77354",
      timeZone: "America/Chicago",
      offerings: "Family sessions and brand portraits at the Magnolia studio.",
      audience: "Families and local brands",
      serviceArea: "Magnolia and The Woodlands",
      hours: "Sessions by appointment",
      contact: "",
      boundaries: "",
      tone: "Friendly",
    });
    expect(multi.business?.categories).toEqual(["Photography", "Portraits"]);
    expect(multi.business?.category).toBe("Photography, Portraits");
    const byCategory = await listBusinesses(buyer, { category: "Portraits" });
    expect(byCategory.items.some((item) => item.id === multi.business?.id)).toBe(true);
    expect(byCategory.filterOptions.categories).toContain("Portraits");
  });

  it("saves and removes a business logo", async () => {
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const saved = await saveBusinessLogo(buyer, { image: png });
    expect(saved.business?.logoUrl).toBe(`/business-logos/${saved.business?.id}`);
    const listing = await getBusiness(buyer, saved.business!.id);
    expect(listing.logoUrl).toBe(saved.business?.logoUrl);
    const kept = await saveBusiness(buyer, {
      ownerName: "Sara Hale",
      businessName: "Wild Orchid Photography",
      category: "Photography",
      town: "Magnolia",
      zip: "77354",
      timeZone: "America/Chicago",
      offerings: "Family sessions and brand portraits at the Magnolia studio.",
      audience: "Families and local brands",
      serviceArea: "Magnolia and The Woodlands",
      hours: "Sessions by appointment",
      contact: "",
      boundaries: "",
      tone: "Friendly",
    });
    expect(kept.business?.logoUrl).toBe(saved.business?.logoUrl);
    const cleared = await clearBusinessLogo(buyer);
    expect(cleared.business?.logoUrl).toBeNull();
  });

  it("reminds on a followed group's allowed days even without a saved personal schedule", () => {
    updateStore((store) => { store.favorites = [{ businessId: "biz_sara", groupId: "grp_magnolia" }]; });
    const reminders = postingReminders(buyer, "2026-12-22", "2026-12-25");
    expect(reminders.items.map((item) => item.date)).toEqual(["2026-12-22", "2026-12-24"]);
    expect(reminders.items.every((item) => item.notifyAt == null && item.groupName === "Magnolia Community Businesses")).toBe(true);
    setFavorite(buyer, "grp_montgomery", true);
    expect(getHome(buyer).followed.some((item) => item.id === "grp_montgomery")).toBe(true);
    expect(getHome(buyer).counts.groups).toBe(2);
  });

  it("lets the person who added a group update it", async () => {
    const { submitGroup, updateGroupDetails } = await import("./services");
    const created = await submitGroup(buyer, {
      name: "Oceanside Test Group",
      url: "https://www.facebook.com/groups/oceanside-test-group",
      city: "Oceanside",
      note: "Member submission for edit check.",
      image: "",
      county: "",
      region: "",
      zips: "",
      memberCount: "",
      category: "",
      audience: "",
      promotion: "",
      postingDays: "",
      postingFrequency: "",
      approvalRequired: "",
      privacy: "",
      rules: "",
      notes: "",
    });
    expect(getGroup(buyer, created.id).canEdit).toBe(true);
    const updated = updateGroupDetails(buyer, created.id, {
      name: "Oceanside Test Group",
      city: "Oceanside",
      postingDays: "Wednesday",
      rules: "Business posts on Wednesday.",
    });
    expect(updated.postingDays).toBe("Wednesday");
    expect(updated.ruleSummary).toBe("Business posts on Wednesday.");
    expect(getGroup(buyer, "grp_magnolia").canEdit).toBe(false);
    expect(getGroup(buyer, "grp_magnolia").canRemove).toBe(false);
    expect(getGroup(buyer, "grp_magnolia").canManageAdmins).toBe(false);
    expect(getGroup(buyer, created.id).canManageAdmins).toBe(true);
  });

  it("lets group admins edit a listing and lets an owner or site admin remove it", async () => {
    const { submitGroup, addGroupAdmin, removeGroupAdmin, updateGroupDetails } = await import("./services");
    const created = await submitGroup(buyer, {
      name: "Admin Remove Test Group",
      url: "https://www.facebook.com/groups/admin-remove-test-group",
      city: "Magnolia",
      note: "Temporary listing for the remove check.",
      image: "",
      county: "",
      region: "",
      zips: "",
      memberCount: "",
      category: "",
      audience: "",
      promotion: "",
      postingDays: "",
      postingFrequency: "",
      approvalRequired: "",
      privacy: "",
      rules: "",
      notes: "",
    });
    approveGroup(publisher, created.id);
    setFavorite(buyer, created.id, true);
    updateStore((store) => {
      store.users.push({ id: "user_lee", name: "Lee Chen", email: "lee@example.com", role: "buyer", passwordHash: null });
    });
    const lee: Actor = { user: { id: "user_lee", name: "Lee Chen", email: "lee@example.com", role: "buyer", passwordHash: null }, business: null, entitled: true };
    expect(getGroup(publisher, created.id).canRemove).toBe(true);
    expect(getGroup(buyer, created.id).canRemove).toBe(true);
    await expect(addGroupAdmin(lee, created.id, "sara@wildorchid.example")).rejects.toMatchObject({ status: 403, code: "forbidden" });
    const added = await addGroupAdmin(buyer, created.id, "lee@example.com");
    expect(added.admins.map((person) => person.email)).toEqual(["sara@wildorchid.example", "lee@example.com"]);
    expect(getGroup(lee, created.id).canEdit).toBe(true);
    expect(updateGroupDetails(lee, created.id, { name: "Admin Remove Test Group", city: "Magnolia", postingDays: "Friday" }).postingDays).toBe("Friday");
    expect(removeGroupAdmin(buyer, created.id, "user_lee").admins.map((person) => person.id)).toEqual(["user_sara"]);
    await expect(removeGroup(lee, created.id)).rejects.toMatchObject({ status: 403, code: "forbidden" });
    const staffPublisher = { ...publisher, user: { ...publisher.user, role: "publisher" as const } };
    await expect(removeGroup(staffPublisher, created.id)).rejects.toMatchObject({ status: 403, code: "forbidden" });
    const removed = await removeGroup(publisher, created.id);
    expect(removed).toMatchObject({ id: created.id, name: "Admin Remove Test Group" });
    expect(() => getGroup(buyer, created.id)).toThrowError(expect.objectContaining({ status: 404 }));
    expect(readStore().favorites.some((item) => item.groupId === created.id)).toBe(false);
    expect(listGroups(buyer, {}).items.some((item) => item.id === created.id)).toBe(false);
  });

  it("lets staff capture a Facebook group page into the research queue", async () => {
    await expect(captureGroup(buyer, {
      url: "https://www.facebook.com/groups/captured-magnolia-makers",
      name: "Captured Magnolia Makers",
      city: "Magnolia",
    })).rejects.toMatchObject({ status: 403, code: "forbidden" });
    const created = await captureGroup(publisher, {
      url: "https://www.facebook.com/groups/captured-magnolia-makers/about",
      name: "Captured Magnolia Makers",
      city: "Magnolia",
      about: "Local makers sharing work in Magnolia.",
      rules: "Business posts on Thursday.",
      memberCount: "2400",
      privacy: "public",
    });
    expect(created).toMatchObject({ name: "Captured Magnolia Makers", created: true, listingStatus: "research" });
    const saved = getPublisherGroup(publisher, created.id).group;
    expect(saved.url).toBe("https://www.facebook.com/groups/captured-magnolia-makers");
    expect(saved.ruleSummary).toBe("Business posts on Thursday.");
    expect(saved.memberCount).toBe(2400);
    expect(saved.privacy).toBe("public");
    expect(saved.promotionStatus).toBe("unknown");
    expect(saved.listingStatus).toBe("research");
    const updated = await captureGroup(publisher, {
      url: "https://www.facebook.com/groups/captured-magnolia-makers",
      name: "Captured Magnolia Makers",
      city: "Magnolia",
      rules: "Business posts on Friday.",
      memberCount: "2500",
    });
    expect(updated).toMatchObject({ id: created.id, created: false });
    expect(getPublisherGroup(publisher, created.id).group.ruleSummary).toBe("Business posts on Friday.");
    expect(getPublisherGroup(publisher, created.id).group.memberCount).toBe(2500);
    expect(getPublisherGroup(publisher, created.id).group.listingStatus).toBe("research");
    expect(captureGroupBody.parse({
      url: "https://www.facebook.com/groups/captured-magnolia-makers",
      name: "Captured Magnolia Makers",
      city: "Magnolia",
      notes: `Visible page text: ${"x".repeat(1000)}`,
    }).notes).toHaveLength(1000);
  });

  it("saves every town on a group and finds it by any of those towns", async () => {
    const { submitGroup } = await import("./services");
    const created = await submitGroup(buyer, {
      name: "North County Makers",
      url: "https://www.facebook.com/groups/north-county-makers",
      city: "Oceanside",
      cities: ["Oceanside", "Carlsbad", "Oceanside"],
      note: "Serves more than one town.",
      image: "",
      county: "",
      region: "",
      zips: "",
      memberCount: "",
      category: "",
      audience: "",
      promotion: "",
      postingDays: "",
      postingFrequency: "",
      approvalRequired: "",
      privacy: "",
      rules: "",
      notes: "",
    });
    const saved = getGroup(buyer, created.id);
    expect(saved.cities).toEqual(["Oceanside", "Carlsbad"]);
    expect(saved.locationLabel).toBe("Oceanside · Carlsbad");
    expect(listGroups(publisher, { q: "Carlsbad", scope: "all" }).items.some((item) => item.id === created.id)).toBe(true);
  });

  it("lists a day's posts even when the saved business id differs from the signed-in business", () => {
    const business = buyer.business!;
    updateStore((store) => {
      store.businesses.push({ ...business, id: "biz_account_copy" });
      store.drafts.push({
        id: "drf_owner_copy",
        businessId: business.id,
        planItemId: null,
        groupId: null,
        date: "2026-12-02",
        title: "Owner copy",
        body: "A saved post",
        reminders: [],
        revision: 1,
        createdAt: "2026-12-02T18:00:00.000Z",
      });
    });
    const listed = listDraftsForDate({ ...buyer, business: { ...business, id: "biz_account_copy" } }, "2026-12-02");
    expect(listed.items.map((item) => item.id)).toContain("drf_owner_copy");
  });

  it("lists a day's posts even when the saved group is missing windows", () => {
    const business = buyer.business!;
    const group = readStore().groups[0];
    updateStore((store) => {
      const saved = store.groups.find((item) => item.id === group.id);
      if (saved) saved.windows = undefined as unknown as typeof saved.windows;
      store.drafts.push({
        id: "drf_missing_windows",
        businessId: business.id,
        planItemId: null,
        groupId: group.id,
        date: "2026-12-02",
        title: "Windowless group",
        body: "A saved post",
        reminders: [],
        revision: 1,
        createdAt: "2026-12-02T18:00:00.000Z",
      });
    });
    const listed = listDraftsForDate(buyer, "2026-12-02");
    expect(listed.items.map((item) => item.id)).toContain("drf_missing_windows");
    expect(listed.items.find((item) => item.id === "drf_missing_windows")?.body).toBe("A saved post");
  });

  it("creates a dated post that the day list can return", async () => {
    const created = await generateDraft(buyer, { date: "2026-12-02", talkingPoints: "", tone: "Friendly" });
    const listed = listDraftsForDate(buyer, "2026-12-02");
    expect(listed.items.map((item) => item.id)).toContain(created.id);
    expect(listed.items.find((item) => item.id === created.id)?.body).toBe(created.body);
  });

  it("saves the owner's typed post instead of rewriting it", async () => {
    const created = await generateDraft(buyer, { date: "2026-12-02", talkingPoints: "This is a new post", tone: "Friendly" });
    expect(created.body).toBe("This is a new post");
    const listed = listDraftsForDate(buyer, "2026-12-02");
    expect(listed.items.find((item) => item.id === created.id)?.body).toBe("This is a new post");
  });

  it("lists posts from every day for the studio", async () => {
    const first = await generateDraft(buyer, { date: "2026-12-02", talkingPoints: "Wednesday post", tone: "Friendly" });
    const second = await generateDraft(buyer, { date: "2026-12-03", talkingPoints: "Thursday post", tone: "Friendly" });
    const listed = listAllDrafts(buyer);
    expect(listed.items.map((item) => item.id)).toEqual(expect.arrayContaining([first.id, second.id]));
    expect(listed.items.find((item) => item.id === first.id)?.date).toBe("2026-12-02");
    expect(listed.items.find((item) => item.id === second.id)?.date).toBe("2026-12-03");
  });
});
