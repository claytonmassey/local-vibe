import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFString } from "pdf-lib";
import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GroupListing } from "@marketmap/domain";
import type { Edition, Store } from "./model";
import type { Actor } from "./services";
import { buildEditionExportData } from "./export-data";
import { buildEditionAssets, downloadAsset } from "./exports";
import { readStore, updateStore } from "./store";

vi.mock("./store", () => ({ readStore: vi.fn(), updateStore: vi.fn() }));

const asOf = "2026-12-02";
const edition: Edition = {
  id: "test-edition", name: "Synthetic export test edition", version: "test-2026-12-02-1", status: "published", publishedOn: asOf,
  anchorZip: "77354", coverage: ["Magnolia", "Tomball"], edge: [], summary: "Synthetic data used only for export verification.",
  supportEmail: "support@example.test", refundSummary: "Test terms", updateSummary: "Updates require a new edition version.",
  priceLabel: "Test only", amountCents: 0, currency: "usd", includes: ["PDF", "Spreadsheet", "Calendar"], assets: [],
};

function group(id: string, overrides: Partial<GroupListing> = {}): GroupListing {
  return {
    id, name: `Test ${id}`, url: `https://www.facebook.com/groups/test-${id}`, city: "Magnolia", county: "Montgomery", zips: ["77354"],
    locality: "core", distanceMiles: 4, distanceMethod: "straight-line", memberCount: 2000, countCheckedOn: "2026-11-30", countProvenance: "live",
    privacy: "public", joinAccess: "open_request", promotionStatus: "confirmed_allowed", ruleSummary: "A synthetic promotion rule for testing.",
    categories: ["home_services", "retail"], audience: "local_community", evidenceDate: "2026-11-30", confidence: "high",
    windows: [{ id: `${id}-morning`, weekdays: [1, 3], startLocal: "09:00", endLocal: "12:00", timeZone: "America/Chicago", maxPerWeek: 2, conditions: "Use the weekly promotion thread." }],
    listingStatus: "published", stale: false, correction: null, evidenceSummary: "Synthetic dated rules evidence.", internalNotes: "Do not export this internal note.", ambiguousRecurrence: null, fixture: true,
    ...overrides,
  };
}

function examples(): GroupListing[] {
  const allowed = group("allowed");
  allowed.windows.push({ ...allowed.windows[0], id: "allowed-evening", weekdays: [5], startLocal: "18:00", endLocal: "20:00", conditions: "Product photos only." });
  allowed.windows.push({ ...allowed.windows[0], id: "invalid-window", weekdays: [4], timeZone: "Invalid/Zone" });
  return [
    allowed,
    group("restricted", { promotionStatus: "restricted", windows: [{ ...allowed.windows[0], id: "restricted-window", weekdays: [2], maxPerWeek: 1, conditions: "Local owners only; administrator approval required." }] }),
    group("unknown", { promotionStatus: "unknown", evidenceDate: null, evidenceSummary: "" }),
    group("prohibited", { promotionStatus: "not_allowed" }),
    group("stale", { evidenceDate: "2026-01-01" }),
    group("small", { memberCount: 999 }),
    group("undated", { countCheckedOn: null }),
    group("bad-link", { url: "https://example.test/groups/wrong" }),
    group("outside", { locality: "outside" }),
  ];
}

function linksIn(doc: PDFDocument): string[] {
  return doc.getPages().flatMap((page) => {
    const annotations = page.node.Annots();
    if (!annotations) return [];
    const links: string[] = [];
    for (let i = 0; i < annotations.size(); i += 1) {
      const annotation = doc.context.lookup(annotations.get(i), PDFDict);
      const action = annotation.lookup(PDFName.of("A"), PDFDict);
      links.push(action.lookup(PDFName.of("URI"), PDFString).decodeText());
    }
    return links;
  });
}

function drawnTextIn(doc: PDFDocument): string {
  return doc.getPages().flatMap((page) => {
    const contents = page.node.Contents();
    if (!contents) return [];
    const streams = contents instanceof PDFArray ? contents.asArray() : [contents];
    return streams.flatMap((reference) => {
      const stream = doc.context.lookup(reference);
      if (!(stream instanceof PDFRawStream)) throw new Error("Expected a PDF content stream.");
      const operations = new TextDecoder().decode(decodePDFRawStream(stream).decode());
      return [...operations.matchAll(/<([0-9a-f]+)>\s*Tj/gi)].map((match) => Buffer.from(match[1], "hex").toString("latin1"));
    });
  }).join("\n");
}

async function readWorkbook(base64: string) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(Buffer.from(base64, "base64") as unknown as Parameters<typeof book.xlsx.load>[0]);
  return book;
}

function column(sheet: ExcelJS.Worksheet, header: string): number {
  let index = 0;
  sheet.getRow(1).eachCell((cell, number) => { if (cell.text === header) index = number; });
  if (!index) throw new Error(`Missing column ${header}`);
  return index;
}

describe("edition export evidence and formats", () => {
  it("keeps qualifying unknown/prohibited listings out of calendar opportunities and retains every valid window", () => {
    const data = buildEditionExportData(edition, examples());
    expect(data.groups.map((item) => item.id).sort()).toEqual(["allowed", "prohibited", "restricted", "stale", "unknown"]);
    expect(data.opportunities.map((item) => [item.day, item.group.id, item.window.id])).toEqual([
      ["Monday", "allowed", "allowed-morning"], ["Tuesday", "restricted", "restricted-window"],
      ["Wednesday", "allowed", "allowed-morning"], ["Friday", "allowed", "allowed-evening"],
    ]);
    expect(data.groups.find((item) => item.id === "unknown")?.evidenceDate).toBe("Unknown");
    expect(data.opportunities.find((item) => item.group.id === "restricted")?.window.conditions).toContain("administrator approval");
    expect(JSON.stringify(data)).not.toContain("Do not export this internal note");
  });

  it("keeps unspecified times, conditions and categories explicit instead of inventing them", () => {
    const source = group("unspecified", { categories: [], city: "" });
    source.windows = [{ ...source.windows[0], weekdays: [0], startLocal: null, endLocal: null, conditions: "" }];
    const data = buildEditionExportData(edition, [source]);
    expect(data.groups[0].categories).toBe("Unknown");
    expect(data.groups[0].city).toBe("Unknown");
    expect(data.opportunities[0].window).toMatchObject({ time: "Time unknown / not specified", conditions: "Unknown", days: "Sunday" });
  });

  it("roundtrips the same verified opportunities and direct hyperlinks through PDF and XLSX", async () => {
    const assets = await buildEditionAssets(edition, examples());
    expect(assets.map((asset) => asset.id)).toEqual(["directory-pdf", "directory-xlsx", "calendar-pdf"]);
    const directoryAsset = assets.find((asset) => asset.id === "directory-pdf")!;
    const calendarAsset = assets.find((asset) => asset.id === "calendar-pdf")!;
    const directory = await PDFDocument.load(Buffer.from(directoryAsset.bytesBase64, "base64"));
    const calendar = await PDFDocument.load(Buffer.from(calendarAsset.bytesBase64, "base64"));
    expect(directory.getPageCount()).toBeGreaterThan(1);
    expect(directory.getSubject()).toContain(edition.version);
    expect(new Set(linksIn(directory))).toEqual(new Set(["allowed", "prohibited", "restricted", "stale", "unknown"].map((id) => group(id).url)));
    expect(linksIn(calendar)).toEqual([group("allowed").url, group("restricted").url, group("allowed").url, group("allowed").url]);

    const book = await readWorkbook(assets.find((asset) => asset.id === "directory-xlsx")!.bytesBase64);
    expect(book.worksheets.map((sheet) => sheet.name)).toEqual(["Edition", "Directory", "Weekly Calendar"]);
    expect(book.getWorksheet("Edition")!.getCell("B3").text).toBe(edition.version);
    expect(book.getWorksheet("Edition")!.getCell("B4").text).toBe(asOf);
    const sheet = book.getWorksheet("Weekly Calendar")!;
    expect(sheet.rowCount).toBe(5);
    const urlColumn = column(sheet, "Direct Facebook link");
    const conditionsColumn = column(sheet, "Conditions");
    const timezoneColumn = column(sheet, "Timezone");
    const weekdays = [];
    for (let row = 2; row <= sheet.rowCount; row += 1) {
      weekdays.push(sheet.getCell(row, 1).text);
      const cell = sheet.getCell(row, urlColumn);
      expect(cell.type).toBe(ExcelJS.ValueType.Hyperlink);
      expect((cell.value as ExcelJS.CellHyperlinkValue).hyperlink).toBe(linksIn(calendar)[row - 2]);
      expect(sheet.getCell(row, timezoneColumn).text).toBe("America/Chicago");
    }
    expect(weekdays).toEqual(["Monday", "Tuesday", "Wednesday", "Friday"]);
    expect(sheet.getCell(3, conditionsColumn).text).toContain("administrator approval");
    expect(sheet.getCell(5, conditionsColumn).text).toBe("Product photos only.");
    const dirSheet = book.getWorksheet("Directory")!;
    expect(dirSheet.rowCount).toBe(6);
    expect(dirSheet.getCell(2, column(dirSheet, "All verified windows and limits")).text).toContain("Friday");
    expect(dirSheet.getCell(2, column(dirSheet, "Business categories")).text).toBe("Home services; Retail");
    expect(dirSheet.getCell(2, column(dirSheet, "Community / audience")).text).toBe("Local community");

    // Optional internal layout inspection; normal test runs write no documents.
    const output = process.env.POSTLOCAL_EXPORT_CHECK_DIR;
    if (output) {
      await mkdir(output, { recursive: true });
      await Promise.all(assets.map((asset) => writeFile(join(output, `${asset.id}.${asset.kind}`), Buffer.from(asset.bytesBase64, "base64"))));
    }
  });

  it("exports unsupported PDF glyphs explicitly and preserves exact Unicode text in the spreadsheet", async () => {
    const source = group("unicode", { name: "Test café 🌻 社区" });
    source.windows[0].conditions = "Use the café thread ✓";
    const assets = await buildEditionAssets(edition, [source]);
    for (const asset of assets.filter((asset) => asset.kind === "pdf")) {
      const doc = await PDFDocument.load(Buffer.from(asset.bytesBase64, "base64"));
      const drawn = drawnTextIn(doc);
      expect(drawn).toContain("[U+1F33B] [U+793E][U+533A]");
      expect(drawn).toContain("[U+2713]");
      expect(drawn).toContain("PDF font fallback:");
      expect(drawn).toContain("Exact text is in the spreadsheet.");
    }
    const book = await readWorkbook(assets.find((asset) => asset.kind === "xlsx")!.bytesBase64);
    const directory = book.getWorksheet("Directory")!;
    expect(directory.getCell("A2").text).toBe(source.name);
    expect(directory.getCell(2, column(directory, "All verified windows and limits")).text).toContain(source.windows[0].conditions);
    const output = process.env.POSTLOCAL_EXPORT_CHECK_DIR;
    if (output) {
      await mkdir(output, { recursive: true });
      await writeFile(join(output, "unicode-directory.pdf"), Buffer.from(assets[0].bytesBase64, "base64"));
    }
  });
});

describe("download snapshot consistency", () => {
  let store: Store;
  const actor = { entitled: true } as Actor;
  beforeEach(() => {
    vi.clearAllMocks();
    store = { edition: structuredClone(edition), groups: examples() } as Store;
    vi.mocked(readStore).mockReturnValue(store);
    vi.mocked(updateStore).mockImplementation((change) => change(store));
  });

  it("freezes a legacy edition and caches all three formats before later source changes", async () => {
    await downloadAsset(actor, "directory-pdf");
    expect(store.edition.assets).toHaveLength(3);
    expect(store.edition.publishedGroups?.[0].name).toBe("Test allowed");
    store.groups[0].name = "Changed after publication";
    const downloaded = await downloadAsset(actor, "directory-xlsx");
    const book = await readWorkbook(Buffer.from(downloaded.bytes).toString("base64"));
    expect(book.getWorksheet("Directory")!.getCell("A2").text).toBe("Test allowed");
  });

  it("generates an uncached publication from its frozen records instead of the live directory", async () => {
    store.edition.publishedGroups = [group("published")];
    store.groups = [group("live-only")];
    const downloaded = await downloadAsset(actor, "directory-xlsx");
    const book = await readWorkbook(Buffer.from(downloaded.bytes).toString("base64"));
    expect(book.getWorksheet("Directory")!.rowCount).toBe(2);
    expect(book.getWorksheet("Directory")!.getCell("A2").text).toBe("Test published");
    expect(store.edition.assets).toHaveLength(3);
  });

  it("never caches a completed batch over a newer publication", async () => {
    const pending = downloadAsset(actor, "calendar-pdf");
    store.edition.version = "newer-publication";
    await expect(pending).rejects.toMatchObject({ status: 409, code: "edition_changed" });
    expect(store.edition.assets).toHaveLength(0);
  });

  it("requires entitlement before capturing or generating a snapshot", async () => {
    await expect(downloadAsset(null, "directory-pdf")).rejects.toMatchObject({ status: 401 });
    await expect(downloadAsset({ entitled: false } as Actor, "directory-pdf")).rejects.toMatchObject({ status: 403 });
    expect(updateStore).not.toHaveBeenCalled();
  });
});
