import type { Eligibility, GroupListing, RuleWindow } from "./types";
import { daysBetween, isIsoDate } from "./time";

export const MIN_MEMBER_COUNT = 1000;
export const EVIDENCE_FRESH_DAYS = 90;

export type DirectoryQualification = { ok: true } | Extract<Eligibility, { ok: false }>;

/** Checks the URL's shape, not whether a researcher has verified the group in Facebook. */
export function isFacebookGroupUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^(www|m|mbasic|web)\./, "");
    const groupPath = url.pathname.match(/^\/groups\/([A-Za-z0-9._-]+)(?:\/about)?\/?$/i);
    return url.protocol === "https:"
      && host === "facebook.com"
      && !url.username
      && !url.password
      && !url.port
      && groupPath !== null
      && !["feed", "discover", "create", "joins", "search"].includes(groupPath[1].toLowerCase());
  } catch {
    return false;
  }
}

/** Directory qualification is independent of permission to post a promotion. */
export function assessDirectoryQualification(group: GroupListing, asOf: string): DirectoryQualification {
  if (!isIsoDate(asOf)) {
    return { ok: false, code: "invalid_date", message: "A valid assessment date is required." };
  }
  if (group.listingStatus !== "published") {
    return { ok: false, code: "not_published", message: "This group is still in research and is not a buyer listing." };
  }
  if (!group.name?.trim()) {
    return { ok: false, code: "missing_name", message: "A current group name is required before it can qualify." };
  }
  if (!isFacebookGroupUrl(group.url)) {
    return { ok: false, code: "invalid_group_url", message: "A direct Facebook group link is required before it can qualify." };
  }
  if (group.memberCount == null || !group.countCheckedOn?.trim()) {
    return { ok: false, code: "undated_count", message: "A dated member count is required before a slot can be verified." };
  }
  if (!Number.isSafeInteger(group.memberCount) || group.memberCount < 0) {
    return { ok: false, code: "invalid_count", message: "The member count must be a finite, nonnegative whole number." };
  }
  if (group.memberCount < MIN_MEMBER_COUNT) {
    return { ok: false, code: "subthreshold", message: "The dated count is under 1,000, so the group stays in research." };
  }
  if (!isIsoDate(group.countCheckedOn)) {
    return { ok: false, code: "invalid_count_date", message: "The member count needs a valid calendar date." };
  }
  if (group.countCheckedOn > asOf) {
    return { ok: false, code: "future_count_date", message: "A member count cannot be verified using a future check date." };
  }
  if (group.countProvenance === "estimate") {
    return { ok: false, code: "estimate_unapproved", message: "Estimated counts stay in review until a publisher approves them." };
  }
  if (!["live", "screenshot", "historical"].includes(group.countProvenance ?? "")) {
    return { ok: false, code: "missing_count_provenance", message: "Record how the dated member count was checked before it can qualify." };
  }
  if ((group.locality !== "core" && group.locality !== "edge")
    || group.distanceMiles == null
    || !Number.isFinite(group.distanceMiles)
    || group.distanceMiles < 0
    || !group.distanceMethod?.trim()) {
    return { ok: false, code: "unverified_coverage", message: "Qualifying coverage and an assessed distance are required before this group can be suggested." };
  }
  return { ok: true };
}

/** Returns supported, complete rule windows. Call assessEligibility before treating them as opportunities. */
export function verifiedWindows(group: GroupListing): RuleWindow[] {
  if (group.ambiguousRecurrence || !Array.isArray(group.windows)) return [];
  return group.windows.filter((window) => {
    if (!window.id?.trim() || !Array.isArray(window.weekdays) || window.weekdays.length === 0) return false;
    if (window.weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) return false;
    if (!Number.isSafeInteger(window.maxPerWeek) || window.maxPerWeek < 1) return false;
    const validClock = (clock: string | null) => clock === null || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock);
    if (!validClock(window.startLocal) || !validClock(window.endLocal)) return false;
    if (window.endLocal !== null && (window.startLocal === null || window.endLocal <= window.startLocal)) return false;
    if (!window.timeZone?.trim()) return false;
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: window.timeZone });
      return true;
    } catch {
      return false;
    }
  });
}

export function assessEligibility(
  group: GroupListing,
  asOf: string,
  options: { acknowledgeConditions?: boolean } = {},
): Eligibility {
  const qualification = assessDirectoryQualification(group, asOf);
  if (!qualification.ok) return qualification;
  if (group.promotionStatus === "not_allowed") {
    return { ok: false, code: "not_allowed", message: "Promotion is not allowed in this group." };
  }
  if (group.promotionStatus !== "confirmed_allowed" && group.promotionStatus !== "restricted") {
    return { ok: false, code: "unknown_status", message: "Promotion status is unknown and needs verification." };
  }
  if (!group.evidenceDate?.trim() || !group.evidenceSummary?.trim()) {
    return { ok: false, code: "missing_evidence", message: "A dated evidence check and its source summary are required. A link alone is not permission." };
  }
  if (!isIsoDate(group.evidenceDate)) {
    return { ok: false, code: "invalid_evidence_date", message: "The rule evidence needs a valid calendar date." };
  }
  if (group.evidenceDate > asOf) {
    return { ok: false, code: "future_evidence_date", message: "A posting rule cannot be verified using a future evidence date." };
  }
  if (group.stale || daysBetween(group.evidenceDate, asOf) > EVIDENCE_FRESH_DAYS) {
    return { ok: false, code: "stale_evidence", message: "The rule is stale and needs re-verification before it can be suggested." };
  }
  const windows = verifiedWindows(group);
  if (windows.length === 0) {
    return {
      ok: false,
      code: "no_window",
      message: group.ambiguousRecurrence
        ? "The recurrence is ambiguous, so it is held for review instead of suggested."
        : "No complete, supported posting window is on file.",
    };
  }
  if (group.promotionStatus === "restricted" && windows.some((window) => !window.conditions?.trim())) {
    return { ok: false, code: "missing_conditions", message: "Record the conditions for every restricted posting window before it can be confirmed." };
  }
  if (group.promotionStatus === "restricted" && !options.acknowledgeConditions) {
    return {
      ok: false,
      code: "needs_confirmation",
      message: "This group is restricted. Confirm the conditions before adding a slot.",
    };
  }
  return {
    ok: true,
    kind: group.promotionStatus === "restricted" ? "restricted_confirmed" : "verified",
    notes: windows.map((window) => window.conditions).filter(Boolean),
  };
}
