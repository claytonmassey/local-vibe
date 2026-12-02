import {
  assessDirectoryQualification,
  assessEligibility,
  formatClock,
  verifiedWindows,
  WEEKDAY_NAMES,
  type GroupListing,
  type RuleWindow,
} from "@marketmap/domain";
import type { Edition } from "./model";

export const EXPORT_DAYS = [1, 2, 3, 4, 5, 6, 0] as const;

export type ExportWindow = {
  id: string;
  weekdays: number[];
  days: string;
  time: string;
  timeZone: string;
  maxPerWeek: number;
  conditions: string;
};

export type ExportGroup = {
  id: string;
  name: string;
  url: string;
  city: string;
  county: string;
  zips: string;
  locality: string;
  distance: string;
  distanceMethod: string;
  memberCount: number;
  countCheckedOn: string;
  countProvenance: string;
  privacy: string;
  joinAccess: string;
  promotionStatus: string;
  ruleSummary: string;
  categories: string;
  audience: string;
  evidenceDate: string;
  evidenceSummary: string;
  confidence: string;
  windows: ExportWindow[];
  windowStatus: string;
  correction: string | null;
  fixture: boolean;
};

export type ExportOpportunity = {
  weekday: number;
  day: string;
  group: ExportGroup;
  window: ExportWindow;
};

/** One data projection feeds every file in an edition's asset batch. */
export type EditionExportData = {
  edition: Pick<Edition, "name" | "version" | "publishedOn" | "anchorZip" | "coverage" | "summary" | "supportEmail" | "updateSummary" | "refundSummary">;
  groups: ExportGroup[];
  opportunities: ExportOpportunity[];
  hasFixtures: boolean;
};

export function exportLabel(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    confirmed_allowed: "Confirmed allowed",
    restricted: "Restricted",
    not_allowed: "Not allowed",
    unknown: "Unknown",
    open_request: "Open request",
    admin_approval: "Admin approval",
    business_ads: "Business promotion community",
    local_community: "Local community",
    buy_sell: "Buy/sell community",
    all: "All business categories",
  };
  if (!value?.trim()) return "Unknown";
  return labels[value] ?? value.replaceAll("_", " ").replace(/^\w/, (char) => char.toUpperCase());
}

function known(value: string | null | undefined): string {
  return value?.trim() || "Unknown";
}

function windowData(window: RuleWindow): ExportWindow {
  const weekdays = [...new Set(window.weekdays)].sort((a, b) => (a + 6) % 7 - (b + 6) % 7);
  return {
    id: window.id,
    weekdays,
    days: weekdays.map((day) => WEEKDAY_NAMES[day]).join(", "),
    time: window.startLocal ? formatClock(window.startLocal, window.endLocal) : "Time unknown / not specified",
    timeZone: known(window.timeZone),
    maxPerWeek: window.maxPerWeek,
    conditions: known(window.conditions),
  };
}

export function buildEditionExportData(edition: Edition, sourceGroups: GroupListing[]): EditionExportData {
  const groups = sourceGroups
    .filter((group) => assessDirectoryQualification(group, edition.publishedOn).ok)
    .map((group): ExportGroup => {
      // A conditional opportunity may be listed with its restrictions. This is
      // not an acknowledgement or a permission to post on behalf of the buyer.
      const eligibility = assessEligibility(group, edition.publishedOn, { acknowledgeConditions: true });
      const windows = eligibility.ok ? verifiedWindows(group).map(windowData) : [];
      return {
        id: group.id,
        name: group.name,
        url: group.url,
        city: known(group.city),
        county: known(group.county),
        zips: group.zips.length ? group.zips.join(", ") : "Unknown",
        locality: exportLabel(group.locality),
        distance: group.distanceMiles == null ? "Unknown" : `${group.distanceMiles.toFixed(1)} mi`,
        distanceMethod: known(group.distanceMethod),
        memberCount: group.memberCount!,
        countCheckedOn: group.countCheckedOn!,
        countProvenance: exportLabel(group.countProvenance),
        privacy: exportLabel(group.privacy),
        joinAccess: exportLabel(group.joinAccess),
        promotionStatus: exportLabel(group.promotionStatus),
        ruleSummary: known(group.ruleSummary),
        categories: group.categories.length ? group.categories.map(exportLabel).join("; ") : "Unknown",
        audience: exportLabel(group.audience),
        evidenceDate: known(group.evidenceDate),
        evidenceSummary: known(group.evidenceSummary),
        confidence: exportLabel(group.confidence),
        windows,
        windowStatus: eligibility.ok ? "Verified at publication; recheck current rules before posting." : eligibility.message,
        correction: group.correction?.trim() || null,
        fixture: group.fixture,
      };
    })
    .sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
  const opportunities: ExportOpportunity[] = [];
  for (const weekday of EXPORT_DAYS) {
    for (const group of groups) {
      for (const window of group.windows) {
        if (window.weekdays.includes(weekday)) opportunities.push({ weekday, day: WEEKDAY_NAMES[weekday], group, window });
      }
    }
  }
  return {
    edition: {
      name: edition.name,
      version: edition.version,
      publishedOn: edition.publishedOn,
      anchorZip: edition.anchorZip,
      coverage: [...edition.coverage],
      summary: edition.summary,
      supportEmail: edition.supportEmail,
      updateSummary: edition.updateSummary,
      refundSummary: edition.refundSummary,
    },
    groups,
    opportunities,
    hasFixtures: groups.some((group) => group.fixture),
  };
}
