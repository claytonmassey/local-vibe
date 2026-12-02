import { z } from "zod";
import { isoDate } from "@marketmap/contracts";

const optionalDate = isoDate.nullable();
const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable();
const sourceType = z.enum(["", "group_rules", "pinned_post", "admin_announcement", "admin_reply", "official_info", "screenshot"]);

export const groupVerificationBody = z.object({
  fingerprint: z.string().min(1),
  sourceType,
  sourceUrl: z.string().trim().max(1000).refine((value) => {
    if (!value) return true;
    try { return ["http:", "https:"].includes(new URL(value).protocol); } catch { return false; }
  }, "Use a complete http or https source link."),
  group: z.object({
    name: z.string().trim().min(2).max(200),
    url: z.string().trim().min(1).max(500),
    city: z.string().trim().min(1).max(120),
    county: z.string().trim().max(120),
    categories: z.array(z.string().trim().min(1).max(120)).max(50),
    audience: z.string().trim().min(1).max(200),
    memberCount: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable(),
    countCheckedOn: optionalDate,
    countProvenance: z.enum(["live", "screenshot", "historical", "estimate"]).nullable(),
    privacy: z.enum(["public", "private", "unknown"]),
    joinAccess: z.enum(["open_request", "admin_approval", "invitation", "unknown"]),
    locality: z.enum(["core", "edge", "outside", "unknown"]),
    distanceMiles: z.number().finite().min(0).nullable(),
    distanceMethod: z.string().trim().max(300),
    promotionStatus: z.enum(["confirmed_allowed", "restricted", "not_allowed", "unknown"]),
    ruleSummary: z.string().trim().max(5000),
    evidenceDate: optionalDate,
    evidenceSummary: z.string().trim().max(5000),
    confidence: z.enum(["high", "medium", "low"]),
    listingStatus: z.enum(["published", "review", "research"]),
    windows: z.array(z.object({
      id: z.string().trim().min(1).max(100),
      weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
      startLocal: clock,
      endLocal: clock,
      timeZone: z.string().trim().min(1).max(100),
      maxPerWeek: z.number().int().min(1).max(1000),
      conditions: z.string().trim().max(2000),
    })).max(30),
  }),
});

export type GroupVerificationInput = z.infer<typeof groupVerificationBody>;
export const resolveCorrectionBody = z.object({ note: z.string().trim().min(8, "Add a short resolution note.").max(2000) });
