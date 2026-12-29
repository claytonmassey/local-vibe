export type PromotionStatus = "confirmed_allowed" | "restricted" | "not_allowed" | "unknown";
export type Privacy = "public" | "private" | "unknown";
export type JoinAccess = "open_request" | "admin_approval" | "invitation" | "unknown";
export type CountProvenance = "live" | "screenshot" | "historical" | "estimate";
export type Locality = "core" | "edge" | "outside" | "unknown";
export type Confidence = "high" | "medium" | "low";
export type ListingStatus = "published" | "review" | "research";

export type RuleWindow = {
  id: string;
  /** 0 = Sunday … 6 = Saturday, evaluated in the window timezone. */
  weekdays: number[];
  startLocal: string | null;
  endLocal: string | null;
  timeZone: string;
  maxPerWeek: number;
  conditions: string;
};

export type GroupListing = {
  id: string;
  name: string;
  url: string;
  city: string;
  /** Every town this group serves. The first town is also stored in `city`. */
  cities?: string[];
  county: string;
  zips: string[];
  locality: Locality;
  distanceMiles: number | null;
  distanceMethod: string;
  memberCount: number | null;
  countCheckedOn: string | null;
  countProvenance: CountProvenance | null;
  privacy: Privacy;
  joinAccess: JoinAccess;
  promotionStatus: PromotionStatus;
  ruleSummary: string;
  categories: string[];
  /** Community / audience taxonomy is independent from the business categories. */
  audience: string;
  evidenceDate: string | null;
  confidence: Confidence;
  windows: RuleWindow[];
  listingStatus: ListingStatus;
  stale: boolean;
  correction: string | null;
  evidenceSummary: string;
  internalNotes: string;
  ambiguousRecurrence: string | null;
  fixture: boolean;
  /** Set when a member added the group. It stays unverified until a publisher checks it. */
  submittedBy?: string | null;
  /** Extra people who can edit this listing, manage its admins, and remove it. */
  adminIds?: string[];
  /** Saved cover file extension, when a public page photo was stored. */
  coverFile?: string | null;
  /** Original workbook values retained for publisher review and round-trip exports. */
  sourceFields?: Record<string, string>;
  region?: string;
  postingDays?: string;
  postingFrequency?: string;
  approvalRequired?: boolean | null;
  nextReviewDate?: string | null;
  verificationStatus?: string;
};

export type Eligibility =
  | { ok: true; kind: "verified" | "restricted_confirmed"; notes: string[] }
  | { ok: false; code: string; message: string };

export type PlanDraft = {
  groupId: string;
  windowId: string | null;
  date: string;
  status: "planned" | "done";
  kind: "verified" | "personal_reminder";
};

export type Theme = {
  weekday: number;
  name: string;
  prompt: string;
  studioType: string;
};
