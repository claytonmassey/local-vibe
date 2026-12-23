import { facebookGroupUrl } from "./group-page";
import { ApiError } from "./errors";

export const MAX_CSV_BYTES = 1_000_000;
export const MAX_CSV_ROWS = 500;

export const GROUP_CSV_HEADERS = [
  "Group Name",
  "Facebook Group URL",
  "City",
  "County",
  "Region",
  "ZIP Code(s) Served",
  "Member Count",
  "Business Category",
  "Community / Audience Type",
  "Promotion Allowed?",
  "Allowed Posting Days",
  "Posting Frequency",
  "Approval Required?",
  "Rules Summary",
  "Group Privacy",
  "Research Source / Notes",
] as const;

export type GroupCsvRow = {
  rowNumber: number;
  name: string;
  url: string;
  city: string;
  county: string;
  region: string;
  zips: string;
  memberCount: string;
  category: string;
  audience: string;
  promotion: string;
  postingDays: string;
  postingFrequency: string;
  approvalRequired: string;
  rules: string;
  privacy: string;
  notes: string;
};

export type GroupCsvIssue = { row: number; message: string };

const ALIASES: Record<string, keyof Omit<GroupCsvRow, "rowNumber">> = {
  "group name": "name",
  name: "name",
  "facebook group url": "url",
  "facebook link": "url",
  url: "url",
  link: "url",
  city: "city",
  town: "city",
  county: "county",
  region: "region",
  "zip code(s) served": "zips",
  "zip codes": "zips",
  zips: "zips",
  zip: "zips",
  "member count": "memberCount",
  members: "memberCount",
  "business category": "category",
  category: "category",
  "community / audience type": "audience",
  "community/audience type": "audience",
  audience: "audience",
  "promotion allowed?": "promotion",
  "promotion allowed": "promotion",
  promotion: "promotion",
  "allowed posting days": "postingDays",
  "posting days": "postingDays",
  "posting frequency": "postingFrequency",
  "approval required?": "approvalRequired",
  "approval required": "approvalRequired",
  "rules summary": "rules",
  rules: "rules",
  "group privacy": "privacy",
  privacy: "privacy",
  "research source / notes": "notes",
  notes: "notes",
};

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      row.push(cell.trim());
      cell = "";
      continue;
    }
    if (char === "\n") {
      row.push(cell.trim());
      if (row.some((value) => value)) rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    if (char !== "\r") cell += char;
  }
  row.push(cell.trim());
  if (row.some((value) => value)) rows.push(row);
  return rows;
}

function promotionValue(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (normalized === "yes" || normalized === "y") return "yes";
  if (normalized === "conditional" || normalized === "restricted") return "conditional";
  if (normalized === "no" || normalized === "n") return "no";
  return "";
}

function approvalValue(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (normalized === "yes" || normalized === "y" || normalized === "required") return "yes";
  if (normalized === "no" || normalized === "n") return "no";
  return "";
}

function privacyValue(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (normalized === "public" || normalized === "private") return normalized;
  return "";
}

function memberCountValue(value: string): string {
  return value.replace(/,/g, "").trim();
}

export function sampleGroupCsv(): string {
  return [
    GROUP_CSV_HEADERS.join(","),
    [
      "Magnolia Makers",
      "https://www.facebook.com/groups/magnolia-makers",
      "Magnolia",
      "Montgomery",
      "North Houston",
      "77354, 77355",
      "1200",
      "Handmade goods",
      "Local makers",
      "Conditional",
      "Monday, Wednesday",
      "Two posts a week",
      "Yes",
      "Share one business post on allowed days.",
      "Private",
      "Ask an admin before the first post.",
    ].map((value) => (value.includes(",") ? `"${value}"` : value)).join(","),
  ].join("\n");
}

export function parseGroupCsv(text: string) {
  if (!text.trim()) throw new ApiError(422, "invalid_csv", "Choose a CSV file with group rows.");
  if (text.length > MAX_CSV_BYTES) throw new ApiError(422, "csv_too_large", "Upload a CSV no larger than 1 MB.");
  const table = parseCsv(text);
  if (table.length < 2) throw new ApiError(422, "missing_rows", "Include a header row and at least one group.");
  if (table.length - 1 > MAX_CSV_ROWS) throw new ApiError(422, "csv_too_large", "Import at most 500 groups at a time.");

  const headers = table[0].map((header) => ALIASES[header.trim().toLowerCase()] ?? null);
  if (!headers.includes("name") || !headers.includes("url")) {
    throw new ApiError(422, "missing_columns", "Include Group Name and Facebook Group URL columns.");
  }

  const rows: GroupCsvRow[] = [];
  const issues: GroupCsvIssue[] = [];
  const seen = new Set<string>();

  for (let index = 1; index < table.length; index += 1) {
    const values = table[index];
    const record: GroupCsvRow = {
      rowNumber: index + 1,
      name: "",
      url: "",
      city: "",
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
      rules: "",
      privacy: "",
      notes: "",
    };
    headers.forEach((key, column) => {
      if (!key) return;
      record[key] = values[column] ?? "";
    });
    record.memberCount = memberCountValue(record.memberCount);
    record.promotion = promotionValue(record.promotion);
    record.approvalRequired = approvalValue(record.approvalRequired);
    record.privacy = privacyValue(record.privacy);
    const city = record.city.trim() || record.county.trim() || record.region.trim();
    record.city = city;
    const url = facebookGroupUrl(record.url);
    if (!record.name.trim() && !record.url.trim()) continue;
    if (record.name.trim().length < 2) issues.push({ row: record.rowNumber, message: "Enter the group name." });
    if (!url) issues.push({ row: record.rowNumber, message: "Paste a facebook.com/groups link." });
    if (city.length < 2) issues.push({ row: record.rowNumber, message: "Enter the town, county, or region." });
    if (record.memberCount && (!/^\d+$/.test(record.memberCount) || !Number.isSafeInteger(Number(record.memberCount)))) {
      issues.push({ row: record.rowNumber, message: "Member count must be a whole number." });
    }
    const zips = record.zips.split(/[,;\s]+/).map((item) => item.trim()).filter(Boolean);
    if (zips.some((zip) => !/^\d{5}$/.test(zip))) issues.push({ row: record.rowNumber, message: "Each ZIP code must contain five digits." });
    if (url) {
      const key = url.toLowerCase();
      if (seen.has(key)) issues.push({ row: record.rowNumber, message: "This group appears more than once in the CSV." });
      seen.add(key);
      record.url = url;
    }
    rows.push(record);
  }

  const blocked = new Set(issues.map((issue) => issue.row));
  const accepted = rows.filter((row) => !blocked.has(row.rowNumber));
  return {
    rows,
    accepted,
    preview: {
      total: rows.length,
      accepted: accepted.length,
      issues,
    },
  };
}
