import { createHash } from "node:crypto";
import { PDFDocument, PDFString, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import ExcelJS from "exceljs";
import { formatCivilDate, type GroupListing } from "@marketmap/domain";
import type { AssetRecord, Edition } from "./model";
import type { Actor } from "./services";
import { readStore, updateStore } from "./store";
import { ApiError } from "./errors";
import { buildEditionExportData, EXPORT_DAYS, type EditionExportData, type ExportGroup, type ExportWindow } from "./export-data";

const forest = rgb(0.12, 0.3, 0.22);
const ink = rgb(0.1, 0.16, 0.13);
const muted = rgb(0.35, 0.4, 0.37);
const ASSET_IDS = ["directory-pdf", "directory-xlsx", "calendar-pdf"] as const;
const calendarNote = "These are recurring opportunities verified as of the edition date. Times use the timezone shown for each window. Follow the group's conditions and weekly frequency limit; these windows are not a schedule to post in every slot. Open Facebook and post manually.";
const fixtureNote = "Fixture preview: these group records and rules are sample data, not verified real-world posting opportunities.";

export async function downloadAsset(actor: Actor | null, assetId: string): Promise<{ bytes: Uint8Array; contentType: string; filename: string }> {
  if (!actor) throw new ApiError(401, "unauthenticated", "Sign in to download edition files.");
  if (!actor.entitled) throw new ApiError(403, "not_entitled", "Downloads belong to the paid edition.");
  if (!ASSET_IDS.some((id) => id === assetId)) throw new ApiError(404, "not_found", "That file is not part of this edition.");
  let edition = structuredClone(readStore().edition);
  if (!edition.publishedGroups) {
    // Legacy files were generated independently. Freeze records once and replace
    // the complete asset batch so every format has the same publication inputs.
    edition = updateStore((store) => {
      if (!store.edition.publishedGroups) {
        store.edition.publishedGroups = structuredClone(store.groups.filter((group) => group.listingStatus === "published"));
        store.edition.assets = [];
      }
      return structuredClone(store.edition);
    });
  }
  const cached = edition.assets.find((asset) => asset.id === assetId);
  if (cached && completeBatch(edition.assets)) return assetResponse(cached);
  const assets = await buildEditionAssets(edition, edition.publishedGroups!);
  const asset = updateStore((store) => {
    if (store.edition.version !== edition.version) {
      throw new ApiError(409, "edition_changed", "A newer edition was published while the files were being prepared. Refresh the library to download it.");
    }
    if (!completeBatch(store.edition.assets)) store.edition.assets = assets;
    return store.edition.assets.find((entry) => entry.id === assetId)!;
  });
  return assetResponse(asset);
}

function completeBatch(assets: AssetRecord[]): boolean {
  return ASSET_IDS.every((id) => assets.some((asset) => asset.id === id));
}

function assetResponse(asset: AssetRecord) {
  const bytes = Buffer.from(asset.bytesBase64, "base64");
  if (checksum(bytes) !== asset.checksum) throw new ApiError(409, "asset_mismatch", "The file no longer matches the published edition. Publish again.");
  return { bytes, contentType: asset.kind === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", filename: asset.filename };
}

/** Build every file from one explicit edition/group snapshot. No live reads. */
export async function buildEditionAssets(edition: Edition, groups: GroupListing[]): Promise<AssetRecord[]> {
  const data = buildEditionExportData(edition, groups);
  const stem = `PostLocal-${filenamePart(edition.name)}-${filenamePart(edition.version)}`;
  const descriptions = {
    "directory-pdf": { label: "Directory PDF", filename: `${stem}-Directory.pdf` },
    "directory-xlsx": { label: "Directory spreadsheet", filename: `${stem}-Directory.xlsx` },
    "calendar-pdf": { label: "Weekly calendar", filename: `${stem}-Calendar.pdf` },
  };
  return Promise.all(ASSET_IDS.map(async (id): Promise<AssetRecord> => {
    const bytes = id === "directory-xlsx" ? await workbookBytes(data) : await pdfBytes(data, id === "calendar-pdf" ? "calendar" : "directory");
    return { id, ...descriptions[id], kind: id === "directory-xlsx" ? "xlsx" : "pdf", checksum: checksum(bytes), bytesBase64: Buffer.from(bytes).toString("base64") };
  }));
}

function checksum(bytes: Uint8Array): string { return createHash("sha256").update(bytes).digest("hex"); }
function filenamePart(value: string): string { return value.normalize("NFKD").replace(/[^a-zA-Z0-9.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90) || "Edition"; }
function windowSummary(window: ExportWindow): string {
  return `${window.days}: ${window.time} (${window.timeZone}); up to ${window.maxPerWeek} ${window.maxPerWeek === 1 ? "post" : "posts"} per week. Conditions: ${window.conditions}`;
}

/** Wrap long URLs and words as well as ordinary paragraphs inside the margins. */
function wrapText(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r/g, "").split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) { line = candidate; continue; }
      if (line) lines.push(line);
      line = "";
      for (const char of word) {
        if (line && font.widthOfTextAtSize(line + char, size) > width) { lines.push(line); line = ""; }
        line += char;
      }
    }
    lines.push(line);
  }
  return lines;
}

async function pdfBytes(data: EditionExportData, kind: "directory" | "calendar"): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const serifBold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const sansBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const margin = 48;
  const width = 516;
  const supportedCharacters = new Set(sans.getCharacterSet());
  let substitutedCharacters = false;
  const pdfText = (value: string) => [...value].map((character) => {
    const codePoint = character.codePointAt(0)!;
    if (/\s/.test(character) || supportedCharacters.has(codePoint)) return character;
    substitutedCharacters = true;
    return `[U+${codePoint.toString(16).toUpperCase().padStart(4, "0")}]`;
  }).join("");
  type TextOptions = { size?: number; font?: PDFFont; gap?: number; after?: number; link?: string; color?: ReturnType<typeof rgb> };
  type TextBlock = { text: string; options?: TextOptions };
  const heading: TextOptions = { size: 17, font: serifBold, gap: 21, after: 6 };
  const createPage = () => {
    const page = doc.addPage([612, 792]);
    page.drawRectangle({ x: 0, y: 742, width: 612, height: 50, color: forest });
    page.drawText("PostLocal", { x: margin, y: 762, size: 15, font: sansBold, color: rgb(1, 1, 1) });
    const label = kind === "directory" ? "Local group directory" : "Weekly posting opportunities";
    page.drawText(label, { x: 564 - sans.widthOfTextAtSize(label, 11), y: 764, size: 11, font: sans, color: rgb(1, 1, 1) });
    return page;
  };
  let current = createPage();
  let y = 710;
  const ensureSpace = (height: number) => { if (y - height < 62) { current = createPage(); y = 710; } };
  const write = (text: string, options: TextOptions = {}) => {
    const { size = 11, font = sans, gap = 14, after = 2, link, color = ink } = options;
    for (const line of wrapText(pdfText(text), font, size, width)) {
      ensureSpace(gap);
      if (line) {
        current.drawText(line, { x: margin, y, size, font, color: link ? forest : color });
        if (link) {
          const annotation = doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [margin, y - 2, margin + font.widthOfTextAtSize(line, size), y + size], Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(link) } }));
          current.node.addAnnot(annotation);
        }
      }
      y -= gap;
    }
    y -= after;
  };
  const writeBlock = (blocks: TextBlock[], after = 0) => {
    const height = blocks.reduce((sum, block) => {
      const { size = 11, font = sans, gap = 14, after = 2 } = block.options ?? {};
      return sum + wrapText(pdfText(block.text), font, size, width).length * gap + after;
    }, after);
    // Keep normal listings together. Oversized evidence still flows across as
    // many pages as needed instead of clipping or hiding the remaining text.
    ensureSpace(Math.min(648, height));
    for (const block of blocks) write(block.text, block.options);
    y -= after;
  };
  write(data.edition.name, { size: 26, font: serifBold, gap: 31, after: 9 });
  write(`Published ${formatCivilDate(data.edition.publishedOn, false)} | Version ${data.edition.version}`, { size: 10, color: muted });
  write(`Coverage: ${data.edition.coverage.join(", ") || "Unknown"}. Anchor ZIP: ${data.edition.anchorZip || "Unknown"}.`, { size: 10, color: muted, after: 10 });
  if (data.hasFixtures) write(fixtureNote, { font: sansBold, after: 8 });
  write(data.edition.summary, { font: serif, size: 12, gap: 17, after: 8 });
  if (kind === "directory") {
    write(`${data.groups.length} qualifying ${data.groups.length === 1 ? "listing" : "listings"}. Unknown and prohibited promotion statuses do not create verified posting opportunities.`, { size: 10, after: 10 });
    if (!data.groups.length) write("No qualifying listings were included in this published edition.");
    for (const group of data.groups) {
      const blocks: TextBlock[] = [
        { text: group.name, options: heading },
        { text: `${group.city}, ${group.county} | ${group.locality} | ${group.distance} (${group.distanceMethod})`, options: { size: 10, color: muted } },
        { text: `${group.memberCount.toLocaleString("en-US")} members | Count checked ${group.countCheckedOn} | ${group.countProvenance}`, options: { size: 10 } },
        { text: `Business categories: ${group.categories}. Community / audience: ${group.audience}.`, options: { size: 10 } },
        { text: `Privacy: ${group.privacy}. Join access: ${group.joinAccess}. Promotion: ${group.promotionStatus}.`, options: { size: 10 } },
      ];
      if (group.fixture) blocks.push({ text: "Fixture listing", options: { size: 10, font: sansBold } });
      blocks.push({ text: group.url, options: { size: 10, gap: 14, link: group.url, after: 7 } });
      blocks.push({ text: group.ruleSummary, options: { font: serif, size: 12, gap: 17 } });
      for (const window of group.windows) blocks.push({ text: windowSummary(window), options: { size: 10, gap: 14 } });
      if (!group.windows.length) blocks.push({ text: `No verified posting window: ${group.windowStatus}`, options: { size: 10 } });
      blocks.push({ text: `Evidence checked: ${group.evidenceDate} | Confidence: ${group.confidence}. ${group.evidenceSummary}`, options: { size: 10, gap: 14, color: muted } });
      if (group.correction) blocks.push({ text: `Correction: ${group.correction}`, options: { size: 10, font: sansBold, gap: 14 } });
      writeBlock(blocks, 6);
    }
  } else {
    write(calendarNote, { size: 11, gap: 16, after: 14 });
    for (const weekday of EXPORT_DAYS) {
      const opportunities = data.opportunities.filter((item) => item.weekday === weekday);
      const day: TextBlock = { text: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][weekday], options: heading };
      if (!opportunities.length) {
        writeBlock([day, { text: "No verified posting opportunities in this edition for this day.", options: { size: 10, color: muted, after: 12 } }]);
        continue;
      }
      for (const [index, { group, window }] of opportunities.entries()) {
        writeBlock([
          ...(index === 0 ? [day] : []),
          { text: group.name, options: { font: sansBold, size: 12, gap: 16 } },
          { text: `${window.time} (${window.timeZone}) | ${group.city} | ${group.promotionStatus}`, options: { size: 10 } },
          { text: `Limit: ${window.maxPerWeek} ${window.maxPerWeek === 1 ? "post" : "posts"} per week. Conditions: ${window.conditions}`, options: { size: 10, gap: 14 } },
          { text: `Business categories: ${group.categories}. Community / audience: ${group.audience}.`, options: { size: 10, gap: 14 } },
          { text: `Evidence checked: ${group.evidenceDate}${group.fixture ? " | Fixture listing" : ""}`, options: { size: 9, color: muted, gap: 13 } },
          { text: group.url, options: { size: 10, gap: 14, link: group.url, after: 11 } },
        ]);
      }
    }
  }
  writeBlock([
    { text: `Updates: ${data.edition.updateSummary || "Unknown"}`, options: { size: 10, gap: 14 } },
    { text: `Support and corrections: ${data.edition.supportEmail || "Unknown"}. ${data.edition.refundSummary || ""}`, options: { size: 10, gap: 14 } },
    { text: "Posting access and results depend on Facebook and group administrators. Recheck current rules before posting. PostLocal does not post for you.", options: { size: 10, gap: 14 } },
  ]);
  const pages = doc.getPages();
  const footer = pdfText(`Version ${data.edition.version} | ${data.edition.publishedOn}`);
  pages.forEach((page, index) => {
    if (substitutedCharacters) page.drawText("PDF font fallback: [U+....] marks unsupported characters. Exact text is in the spreadsheet.", { x: margin, y: 52, size: 8, font: sans, color: muted });
    page.drawLine({ start: { x: margin, y: 46 }, end: { x: 564, y: 46 }, color: rgb(0.82, 0.85, 0.83), thickness: 0.5 });
    page.drawText(footer, { x: margin, y: 31, size: 8, font: sans, color: muted });
    const numbering = `${index + 1} / ${pages.length}`;
    page.drawText(numbering, { x: 564 - sans.widthOfTextAtSize(numbering, 8), y: 31, size: 8, font: sans, color: muted });
  });
  const publicationDate = new Date(`${data.edition.publishedOn}T00:00:00.000Z`);
  doc.setTitle(`${data.edition.name} - ${kind === "directory" ? "Directory" : "Weekly posting opportunities"}`);
  doc.setAuthor("PostLocal");
  doc.setSubject(`Edition ${data.edition.version}; verified as of ${data.edition.publishedOn}`);
  doc.setCreationDate(publicationDate);
  doc.setModificationDate(publicationDate);
  return doc.save();
}

export function editionDateLabel(iso: string) { return formatCivilDate(iso); }

function styleTable(sheet: ExcelJS.Worksheet, columns: number) {
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, sheet.rowCount), column: columns } };
  sheet.pageSetup = { orientation: "landscape", printTitlesRow: "1:1" };
  sheet.eachRow((row, index) => {
    row.font = { name: "Arial", size: 10, color: { argb: "FF193028" } };
    row.alignment = { vertical: "top", wrapText: true };
    if (index === 1) {
      row.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E4C38" } };
      row.height = 32;
    } else {
      let lines = 1;
      row.eachCell((cell, col) => {
        const width = sheet.getColumn(col).width ?? 16;
        lines = Math.max(lines, (cell.text || "").split("\n").reduce((total, line) => total + Math.max(1, Math.ceil(line.length / Math.max(1, width - 2))), 0));
        if (cell.type === ExcelJS.ValueType.Hyperlink) cell.font = { name: "Arial", size: 10, color: { argb: "FF145B43" }, underline: true };
      });
      row.height = Math.max(28, lines * 14 + 6);
      if (index % 2 === 0) row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F6F2" } };
    }
  });
}

function facebookLink(group: ExportGroup): ExcelJS.CellHyperlinkValue {
  return { text: group.url, hyperlink: group.url, tooltip: `Open ${group.name} on Facebook` };
}

async function workbookBytes(data: EditionExportData): Promise<Uint8Array> {
  const book = new ExcelJS.Workbook();
  book.creator = "PostLocal";
  book.created = new Date(`${data.edition.publishedOn}T00:00:00.000Z`);
  book.modified = book.created;
  book.title = `${data.edition.name} - ${data.edition.version}`;
  book.subject = "Local Facebook group directory and verified weekly posting opportunities";
  const edition = book.addWorksheet("Edition");
  edition.columns = [{ header: "Edition detail", key: "field", width: 28 }, { header: "Value", key: "value", width: 95 }];
  for (const [field, value] of [
    ["Edition", data.edition.name], ["Version", data.edition.version], ["Published / verified as of", data.edition.publishedOn],
    ["Coverage", data.edition.coverage.join(", ") || "Unknown"], ["Anchor ZIP", data.edition.anchorZip || "Unknown"],
    ["Qualifying listings", String(data.groups.length)], ["About", data.edition.summary],
    ["Data", data.hasFixtures ? fixtureNote : "Published directory records; verification dates are shown for each group."],
    ["Calendar guidance", calendarNote],
    ["Promotion statuses", "Confirmed allowed: permission supported by dated evidence. Restricted: follow the displayed conditions. Not allowed: no promotional posting. Unknown: permission has not been verified."],
    ["Calendar inclusion", "Only eligible groups with current evidence and valid posting windows at the edition date appear in Weekly Calendar. Unknown, prohibited, stale and incomplete opportunities are excluded."],
    ["Updates", data.edition.updateSummary || "Unknown"], ["Support and corrections", data.edition.supportEmail || "Unknown"],
    ["Refund terms", data.edition.refundSummary || "Unknown"],
    ["Limitations", "Group access and results depend on third parties. Recheck current rules before posting. PostLocal does not post for you."],
  ]) edition.addRow({ field, value });
  styleTable(edition, 2);
  edition.autoFilter = undefined;
  const directory = book.addWorksheet("Directory");
  directory.columns = [
    { header: "Group name", key: "name", width: 34 }, { header: "City", key: "city", width: 18 },
    { header: "County", key: "county", width: 20 }, { header: "ZIP codes", key: "zips", width: 18 },
    { header: "Business categories", key: "categories", width: 28 }, { header: "Community / audience", key: "audience", width: 26 },
    { header: "Members", key: "memberCount", width: 12 }, { header: "Count checked on", key: "countCheckedOn", width: 16 },
    { header: "Count provenance", key: "countProvenance", width: 18 }, { header: "Privacy", key: "privacy", width: 12 },
    { header: "Join access", key: "joinAccess", width: 18 }, { header: "Promotion", key: "promotionStatus", width: 20 },
    { header: "Rules summary", key: "ruleSummary", width: 45 }, { header: "Verified posting days", key: "days", width: 25 },
    { header: "All verified windows and limits", key: "windows", width: 60 }, { header: "Window verification", key: "windowStatus", width: 45 },
    { header: "Evidence checked on", key: "evidenceDate", width: 18 }, { header: "Evidence summary", key: "evidenceSummary", width: 45 },
    { header: "Confidence", key: "confidence", width: 14 }, { header: "Direct Facebook link", key: "url", width: 45 },
    { header: "Locality", key: "locality", width: 12 }, { header: "Distance", key: "distance", width: 14 },
    { header: "Distance method", key: "distanceMethod", width: 20 }, { header: "Correction", key: "correction", width: 40 },
    { header: "Fixture data", key: "fixture", width: 14 },
  ];
  for (const group of data.groups) directory.addRow({
    ...group, url: facebookLink(group),
    days: group.windows.length ? [...new Set(group.windows.flatMap((window) => window.days.split(", ")))].join(", ") : "Unknown / no verified window",
    windows: group.windows.length ? group.windows.map(windowSummary).join("\n") : "No verified window",
    correction: group.correction || "None recorded", fixture: group.fixture ? "Yes - sample" : "No",
  });
  styleTable(directory, directory.columns.length);
  const calendar = book.addWorksheet("Weekly Calendar");
  calendar.columns = [
    { header: "Posting day", key: "day", width: 15 }, { header: "Group name", key: "name", width: 34 },
    { header: "City", key: "city", width: 18 }, { header: "Time", key: "time", width: 26 },
    { header: "Timezone", key: "timeZone", width: 24 }, { header: "Promotion", key: "promotionStatus", width: 20 },
    { header: "Conditions", key: "conditions", width: 50 }, { header: "Maximum posts / week", key: "maxPerWeek", width: 20 },
    { header: "Business categories", key: "categories", width: 28 }, { header: "Community / audience", key: "audience", width: 26 },
    { header: "Evidence checked on", key: "evidenceDate", width: 18 }, { header: "Direct Facebook link", key: "url", width: 45 },
    { header: "Fixture data", key: "fixture", width: 14 },
  ];
  for (const { day, group, window } of data.opportunities) calendar.addRow({ day, name: group.name, city: group.city, ...window, promotionStatus: group.promotionStatus, categories: group.categories, audience: group.audience, evidenceDate: group.evidenceDate, url: facebookLink(group), fixture: group.fixture ? "Yes - sample" : "No" });
  styleTable(calendar, calendar.columns.length);
  const buffer = await book.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}
