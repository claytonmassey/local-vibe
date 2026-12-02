import { isFacebookGroupUrl } from "./eligibility";
import { isIsoDate } from "./time";

export type WorkbookRow = {
  rowNumber: number;
  name?: string;
  city?: string;
  urlText?: string;
  linkTarget?: string;
  memberCount?: string;
  countCheckedOn?: string;
  promotion?: string;
  zip?: string;
};

export type ImportIssue = { row: number; field: string; code: string; message: string };

export type ImportPreview = {
  issues: ImportIssue[];
  accepted: number;
  skipped: number;
};

export function validateFacebookGroupRows(rows: WorkbookRow[]): ImportPreview {
  const issues: ImportIssue[] = [];
  let accepted = 0;
  let skipped = 0;
  for (const row of rows) {
    const name = row.name?.trim() ?? "";
    const urlText = row.urlText?.trim() ?? "";
    const target = row.linkTarget?.trim() ?? "";
    if (!name && !urlText && !target) {
      skipped += 1;
      continue;
    }
    if (!name) issues.push({ row: row.rowNumber, field: "name", code: "missing_name", message: "Group name is required." });
    const href = target || urlText;
    if (!href) issues.push({ row: row.rowNumber, field: "url", code: "missing_url", message: "A direct group link is required." });
    else if (!isFacebookGroupUrl(href)) {
      issues.push({ row: row.rowNumber, field: "url", code: "invalid_group_url", message: "The hyperlink target must be a direct Facebook group link." });
    }
    const displayedUrl = parsedWebUrl(urlText);
    if (target && displayedUrl && !sameDestination(displayedUrl, parsedWebUrl(target))) {
      issues.push({
        row: row.rowNumber,
        field: "url",
        code: "misleading_hyperlink",
        message: "The visible URL and the hyperlink target point at different destinations.",
      });
    }
    if (row.promotion && !["yes", "conditional", "no", ""].includes(row.promotion.trim().toLowerCase())) {
      issues.push({
        row: row.rowNumber,
        field: "promotion",
        code: "unmapped_value",
        message: `“${row.promotion}” is not a recognized promotion value.`,
      });
    }
    const count = row.memberCount?.trim();
    if (count && (!/^\d+$/.test(count) || !Number.isSafeInteger(Number(count)))) {
      issues.push({ row: row.rowNumber, field: "memberCount", code: "bad_count", message: "Member count must be a whole number." });
    }
    const promotion = row.promotion?.trim().toLowerCase();
    if ((promotion === "yes" || promotion === "conditional") && !isIsoDate(row.countCheckedOn?.trim() ?? "")) {
      issues.push({
        row: row.rowNumber,
        field: "countCheckedOn",
        code: "insufficient_evidence",
        message: "A verified cell without a valid count date cannot be published.",
      });
    }
    if (row.zip && !/^\d{5}$/.test(row.zip.trim())) {
      issues.push({ row: row.rowNumber, field: "zip", code: "bad_zip", message: "ZIP codes stay five digits, including leading zeros." });
    }
    const rowIssues = issues.filter((issue) => issue.row === row.rowNumber && issue.code !== "insufficient_evidence");
    if (name && href && rowIssues.length === 0) accepted += 1;
  }
  return { issues, accepted, skipped };
}

function parsedWebUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

function sameDestination(displayed: URL, target: URL | null): boolean {
  if (!target) return false;
  const host = (url: URL) => url.hostname.replace(/^(www|m|mbasic|web)\./, "");
  const path = (url: URL) => url.pathname.replace(/\/+$/, "").replace(/\/about$/i, "").toLowerCase();
  return host(displayed) === host(target) && path(displayed) === path(target) && displayed.port === target.port;
}

export function mapPromotionCell(value: string): "confirmed_allowed" | "restricted" | "not_allowed" | "unknown" {
  const normalized = value.trim().toLowerCase();
  if (normalized === "yes") return "confirmed_allowed";
  if (normalized === "conditional") return "restricted";
  if (normalized === "no") return "not_allowed";
  return "unknown";
}
