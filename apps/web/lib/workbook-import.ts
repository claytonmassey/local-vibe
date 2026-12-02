import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import { mapPromotionCell, validateFacebookGroupRows, type GroupListing, type WorkbookRow } from "@marketmap/domain";
import { ApiError } from "./errors";
import { facebookGroupUrl } from "./group-page";

const MAX_ROWS = 5000;
export const MAX_WORKBOOK_BYTES = 5 * 1024 * 1024;
const REVIEW_CODES = new Set(["insufficient_evidence"]);

type ImportedRow = { rowNumber: number; group: GroupListing };

function text(cell: ExcelJS.Cell | undefined): string {
  if (!cell) return "";
  if (cell.value instanceof Date) return cell.value.toISOString().slice(0, 10);
  const value: unknown = cell.text;
  if (value && typeof value === "object" && "richText" in value && Array.isArray(value.richText)) {
    return value.richText.map((part: { text?: unknown }) => String(part.text ?? "")).join("").trim();
  }
  return String(value ?? "").trim();
}

function date(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(value + "T12:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : null;
}

function values(value: string): string[] {
  return [...new Set(value.split(/[,;\n]/).map((part) => part.trim()).filter(Boolean))];
}

/** Parse publisher uploads without claiming that imported rules are verified. */
export async function parseGroupWorkbook(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > MAX_WORKBOOK_BYTES) {
    throw new ApiError(422, "invalid_workbook", "Upload an XLSX workbook no larger than 5 MB.");
  }
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } catch {
    throw new ApiError(422, "invalid_workbook", "That file could not be read as an XLSX workbook.");
  }
  const sheet = workbook.getWorksheet("Facebook Groups");
  if (!sheet) throw new ApiError(422, "missing_sheet", "The workbook needs a Facebook Groups worksheet.");
  if (sheet.rowCount > MAX_ROWS + 20 || sheet.columnCount > 64) {
    throw new ApiError(422, "workbook_too_large", "Import at most 5,000 rows and 64 columns at a time.");
  }
  let headerRow = 0;
  const headers = new Map<string, number>();
  for (let n = 1; n <= Math.min(sheet.rowCount, 20); n += 1) {
    const row = sheet.getRow(n);
    const candidate = new Map<string, number>();
    row.eachCell((cell, col) => candidate.set(text(cell).toLowerCase(), col));
    if (candidate.has("group name") && candidate.has("facebook group url")) {
      headerRow = n;
      for (const [key, col] of candidate) headers.set(key, col);
      break;
    }
  }
  if (!headerRow) throw new ApiError(422, "missing_columns", "Include Group Name and Facebook Group URL columns.");

  const rows: WorkbookRow[] = [];
  const imported: ImportedRow[] = [];
  for (let n = headerRow + 1; n <= sheet.rowCount; n += 1) {
    const row = sheet.getRow(n);
    const cell = (name: string) => {
      const col = headers.get(name.toLowerCase());
      return col ? row.getCell(col) : undefined;
    };
    const get = (name: string) => text(cell(name));
    const urlCell = cell("Facebook Group URL");
    const hyperlink = urlCell?.hyperlink || "";
    const rawUrl = hyperlink || get("Facebook Group URL");
    const name = get("Group Name");
    const memberCount = get("Member Count");
    const countCheckedOn = get("Member Count Checked On");
    const zips = values(get("ZIP Code(s) Served"));
    rows.push({
      rowNumber: n,
      name,
      city: get("City"),
      urlText: get("Facebook Group URL"),
      linkTarget: hyperlink,
      memberCount,
      countCheckedOn,
      promotion: get("Promotion Allowed?"),
      zip: zips.length === 1 ? zips[0] : undefined,
    });
    if (!name && !rawUrl) continue;
    const url = facebookGroupUrl(rawUrl);
    if (!name || !url) continue;
    const sourceFields: Record<string, string> = {};
    for (const [header, col] of headers) sourceFields[header] = text(row.getCell(col));
    const count = memberCount ? Number(memberCount) : null;
    const privacy = get("Group Privacy").toLowerCase();
    const provenance = get("Count Provenance").toLowerCase();
    const id = "import_" + createHash("sha256").update(url.toLowerCase()).digest("hex").slice(0, 20);
    imported.push({
      rowNumber: n,
      group: {
        id,
        name,
        url,
        city: get("City") || "Unknown",
        county: get("County") || "Unknown",
        zips,
        locality: "unknown",
        distanceMiles: null,
        distanceMethod: "Not assessed",
        memberCount: count != null && Number.isSafeInteger(count) && count >= 0 ? count : null,
        countCheckedOn: date(countCheckedOn),
        countProvenance: ["live", "screenshot", "historical", "estimate"].includes(provenance)
          ? provenance as GroupListing["countProvenance"] : null,
        privacy: privacy === "public" || privacy === "private" ? privacy : "unknown",
        joinAccess: "unknown",
        promotionStatus: mapPromotionCell(get("Promotion Allowed?")),
        ruleSummary: get("Rules Summary") || "Posting rules need verification.",
        categories: values(get("Business Category")),
        audience: get("Community / Audience Type") || "Unknown",
        evidenceDate: date(get("Last Verified Date")),
        confidence: "low",
        windows: [],
        listingStatus: "review",
        stale: false,
        correction: null,
        evidenceSummary: get("Research Source / Notes"),
        internalNotes: "Imported for publisher review. The workbook's verification label is not proof of permission.",
        ambiguousRecurrence: get("Allowed Posting Days") || null,
        fixture: false,
        sourceFields,
      },
    });
  }
  const preview = validateFacebookGroupRows(rows);
  const seen = new Set<string>();
  for (const item of imported) {
    const key = item.group.url.toLowerCase();
    if (seen.has(key)) preview.issues.push({ row: item.rowNumber, field: "url", code: "duplicate_group", message: "This group appears more than once in the workbook." });
    seen.add(key);
    if (item.group.zips.some((zip) => !/^\d{5}$/.test(zip))) {
      preview.issues.push({ row: item.rowNumber, field: "zip", code: "bad_zip", message: "Each ZIP code must contain five digits." });
    }
  }
  const blocked = new Set(preview.issues.filter((issue) => !REVIEW_CODES.has(issue.code)).map((issue) => issue.row));
  const groups = imported.filter((item) => !blocked.has(item.rowNumber)).map((item) => item.group);
  return {
    groups,
    preview: {
      ...preview,
      accepted: groups.length,
      blockingIssues: preview.issues.filter((issue) => !REVIEW_CODES.has(issue.code)).length,
      reviewRequired: groups.length,
    },
  };
}
