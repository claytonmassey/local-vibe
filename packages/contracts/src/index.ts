import { z } from "zod";

export const isoDate = z.string().date("Enter a valid calendar date (YYYY-MM-DD).");

export const signUpBody = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80),
  email: z.string().trim().email("Enter a valid email."),
  password: z.string().min(8, "Use at least 8 characters.").max(200),
});

export const grantAdminBody = z.object({
  userIds: z.array(z.string().trim().min(1)).min(1, "Select at least one account.").max(30),
});

export const addGroupAdminBody = z.object({
  email: z.string().trim().email("Enter a valid email."),
});

export const signInBody = z.object({
  email: z.string().trim().email("Enter a valid email."),
  password: z.string().min(1, "Enter your password.").max(200),
});

export const onboardingBody = z.object({
  ownerName: z.string().trim().max(80).optional(),
  businessName: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(1700),
  town: z.string().trim().min(2, "Enter the town.").max(80),
  cities: z.array(z.string().trim().min(2).max(80)).max(12).optional(),
  zip: z.string().regex(/^\d{5}$/),
  timeZone: z.string().min(1),
  about: z.string().trim().max(400).optional(),
  services: z.string().trim().max(800).optional(),
  offerings: z.string().trim().max(800).default(""),
  audience: z.string().trim().max(240).default(""),
  serviceArea: z.string().trim().max(240).default(""),
  hours: z.string().trim().max(240).default(""),
  website: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().max(120).optional(),
  contact: z.string().trim().max(240).default(""),
  boundaries: z.string().trim().max(400).default(""),
  tone: z.string().trim().min(1).max(40),
  remindersOptIn: z.boolean().optional(),
});

export const notificationSettingsBody = z.object({
  enabled: z.boolean(),
  windows: z.boolean(),
  personal: z.boolean(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time as HH:MM."),
});

export const addPlanBody = z.object({
  groupId: z.string().min(1),
  windowId: z.string().min(1).optional(),
  date: isoDate,
  kind: z.enum(["verified", "personal_reminder"]).default("verified"),
  acknowledgeConditions: z.boolean().optional(),
  notes: z.string().max(2000).optional(),
});

export const patchPlanBody = z.object({
  revision: z.number().int().nonnegative(),
  status: z.enum(["planned", "done"]).optional(),
  notes: z.string().max(2000).optional(),
  date: isoDate.optional(),
  acknowledgeConditions: z.boolean().optional(),
});

export const generateDraftBody = z.object({
  date: isoDate,
  talkingPoints: z.string().max(8000).default(""),
  tone: z.string().min(1).max(40),
  groupId: z.string().optional(),
  planItemId: z.string().optional(),
});

export const assistDraftBody = z.object({
  prompt: z.string().trim().min(1, "Add a prompt for the post.").max(4000),
  date: isoDate,
  tone: z.string().min(1).max(40),
  groupId: z.string().optional(),
  currentBody: z.string().max(8000).optional(),
});

export const patchDraftBody = z.object({
  body: z.string().min(1).max(8000),
  revision: z.number().int().nonnegative(),
});

export const MAX_DRAFT_IMAGE_BYTES = 24 * 1024 * 1024;
export const DRAFT_IMAGE_CHUNK_BYTES = 750_000;

export const draftImageBody = z.object({
  image: z.string().min(32).max(34_000_000),
});

export const MAX_BUSINESS_LOGO_BYTES = 2 * 1024 * 1024;

export const businessLogoBody = z.object({
  image: z.string().min(32).max(3_000_000),
});

export const draftImageUploadStartBody = z.object({
  bytes: z.number().int().min(32).max(MAX_DRAFT_IMAGE_BYTES),
});

export const draftImageChunkBody = z.object({
  index: z.number().int().nonnegative(),
  data: z.string().min(1).max(1_200_000),
});

export const favoriteBody = z.object({ groupId: z.string().min(1) });

export const postingScheduleBody = z.object({
  weekdays: z.array(z.number().int().min(0).max(6)).min(1, "Choose at least one day you can post."),
  startLocal: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a start time like 09:00.").nullable().optional(),
  endLocal: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use an end time like 11:00.").nullable().optional(),
  notes: z.string().trim().max(400).optional().default(""),
});

export const correctionBody = z.object({
  groupId: z.string().min(1),
  message: z.string().min(8).max(2000),
});

export const previewGroupBody = z.object({
  url: z.string().trim().min(12, "Paste the Facebook group link.").max(400),
});

export const importGroupCsvBody = z.object({
  csv: z.string().min(1, "Choose a CSV file with group rows.").max(1_000_000, "Upload a CSV no larger than 1 MB."),
  commit: z.boolean().optional().default(false),
});

const groupDetailsFields = {
  county: z.string().trim().max(80).optional().default(""),
  region: z.string().trim().max(80).optional().default(""),
  zips: z.string().trim().max(120).optional().default(""),
  memberCount: z.string().trim().max(12).optional().default(""),
  category: z.string().trim().max(400).optional().default(""),
  audience: z.string().trim().max(80).optional().default(""),
  promotion: z.enum(["", "yes", "conditional", "no", "unknown"]).optional().default(""),
  postingDays: z.string().trim().max(160).optional().default(""),
  postingFrequency: z.string().trim().max(160).optional().default(""),
  approvalRequired: z.enum(["", "yes", "no"]).optional().default(""),
  privacy: z.enum(["", "public", "private", "unknown"]).optional().default(""),
  rules: z.string().trim().max(2000).optional().default(""),
  notes: z.string().trim().max(1000).optional().default(""),
};

const townName = z.string().trim().min(2, "Enter the town.").max(80);
const townsField = z.array(townName).max(12, "Add at most 12 towns.").optional();

export const captureGroupBody = z.object({
  url: z.string().trim().min(12, "Open a Facebook group page.").max(400),
  name: z.string().trim().min(2, "Enter the group name.").max(120),
  city: z.string().trim().max(80).optional().default(""),
  cities: townsField,
  about: z.string().trim().max(500).optional().default(""),
  rules: z.string().trim().max(2000).optional().default(""),
  notes: z.string().trim().optional().default("").transform((value) => value.slice(0, 1000)),
  memberCount: z.string().trim().max(12).optional().default(""),
  privacy: z.enum(["", "public", "private", "unknown"]).optional().default(""),
  image: z.string().trim().max(1_800_000).optional().default(""),
});

export const submitGroupBody = z.object({
  name: z.string().trim().min(2, "Enter the group name.").max(120),
  url: z.string().trim().min(12, "Paste the Facebook group link.").max(400),
  city: z.string().trim().max(200).optional().default(""),
  cities: townsField,
  note: z.string().trim().max(500).optional().default(""),
  image: z.string().trim().max(1_800_000).optional().default(""),
  ...groupDetailsFields,
}).refine((value) => value.city.trim().length >= 2 || (value.cities?.length ?? 0) > 0, {
  message: "Enter at least one town.",
  path: ["city"],
});

export const updateGroupBody = z.object({
  name: z.string().trim().min(2, "Enter the group name.").max(120),
  city: z.string().trim().max(200).optional().default(""),
  cities: townsField,
  ...groupDetailsFields,
}).refine((value) => value.city.trim().length >= 2 || (value.cities?.length ?? 0) > 0, {
  message: "Enter at least one town.",
  path: ["city"],
});

export const checkoutBody = z.object({
  offerId: z.string().min(1),
});

export type ApiErrorBody = { error: { code: string; message: string; requestId: string } };

export type ThemeDto = { weekday: number; name: string; prompt: string; studioType: string };

export type WindowDto = {
  id: string;
  weekdays: number[];
  startLocal: string | null;
  endLocal: string | null;
  timeZone: string;
  timeLabel: string;
  conditions: string;
  maxPerWeek: number;
};

export type PostingScheduleDto = {
  weekdays: number[];
  startLocal: string | null;
  endLocal: string | null;
  timeZone: string;
  notes: string;
  daysLabel: string;
  timeLabel: string;
};

export type GroupCardDto = {
  id: string;
  name: string;
  city: string;
  cities: string[];
  locationLabel: string;
  county: string;
  region: string;
  zips: string[];
  postingDays: string;
  postingWeekdays: number[];
  everyday: boolean;
  postingFrequency: string;
  approvalRequired: boolean | null;
  nextReviewDate: string | null;
  verificationStatus: string;
  notes: string;
  canEdit: boolean;
  canRemove: boolean;
  url: string;
  locality: string;
  distanceLabel: string;
  memberCount: number | null;
  countCheckedOn: string | null;
  countProvenance: string | null;
  privacy: string;
  joinAccess: string;
  promotionStatus: string;
  statusLabel: string;
  ruleSummary: string;
  categories: string[];
  audience: string;
  evidenceDate: string | null;
  evidenceSummary: string;
  confidence: string;
  windows: WindowDto[];
  correction: string | null;
  favorite: boolean;
  schedule: PostingScheduleDto | null;
  sample: boolean;
  fixture: boolean;
  image: string;
};

export type GroupMemberDto = {
  id: string;
  name: string;
  town: string;
  category: string;
  you: boolean;
  fixture: boolean;
};

export type GroupAdminDto = {
  id: string;
  name: string;
  email: string;
  owner: boolean;
};

export type GroupDetailDto = GroupCardDto & {
  history: { id: string; at: string; text: string }[];
  members: GroupMemberDto[];
  canManageAdmins: boolean;
  admins: GroupAdminDto[];
};

export type PlanItemDto = {
  id: string;
  revision: number;
  date: string;
  timeLabel: string;
  timeZone: string;
  kind: "verified" | "personal_reminder";
  kindLabel: string;
  status: "planned" | "done";
  groupId: string;
  groupName: string;
  groupUrl: string;
  promotionStatus: string;
  statusLabel: string;
  conditions: string;
  notes: string;
  draftId: string | null;
  city: string;
  distanceLabel: string;
};

export type OpportunityDto = {
  groupId: string;
  groupName: string;
  windowId: string;
  date: string;
  timeLabel: string;
  promotionStatus: string;
  statusLabel: string;
  conditions: string;
  city: string;
  distanceLabel: string;
  needsConfirmation: boolean;
};

export type NoticeDto = { id: string; tone: "info" | "warning"; text: string; href: string };

export type FollowedGroupDto = {
  id: string;
  name: string;
  city: string;
  postingLabel: string;
  fixture: boolean;
  image: string;
};

export type RecommendedGroupDto = {
  id: string;
  name: string;
  city: string;
  categories: string[];
  reason: string;
  favorite: boolean;
  fixture: boolean;
  image: string;
};

export type BusinessDirectoryDto = {
  id: string;
  name: string;
  ownerName: string;
  category: string;
  categories: string[];
  town: string;
  cities: string[];
  zip: string;
  about: string;
  services: string;
  serviceTypes: string[];
  offerings: string;
  audience: string;
  serviceArea: string;
  hours: string;
  website: string;
  phone: string;
  email: string;
  logoUrl: string | null;
  you: boolean;
  fixture: boolean;
};

export type BusinessDirectoryResult = {
  items: BusinessDirectoryDto[];
  total: number;
  filterOptions: { towns: string[]; categories: string[] };
};

export type HomeDto = {
  greeting: string;
  displayName: string;
  businessName: string | null;
  businessCategory: string | null;
  businessTown: string | null;
  timezone: string;
  edition: { id: string; name: string; version: string; publishedOn: string; anchorZip: string } | null;
  entitled: boolean;
  today: string;
  theme: ThemeDto;
  counts: { groups: number; drafts: number; tasks: number };
  week: Array<{ date: string; weekdayShort: string; dayNumber: number; theme: string; active: boolean; hasPlan: boolean; groupCount: number }>;
  plan: PlanItemDto[];
  suggestions: OpportunityDto[];
  notices: NoticeDto[];
  followed: FollowedGroupDto[];
  recommended: RecommendedGroupDto[];
};

export type SessionDto = {
  token: string;
  user: { id: string; name: string; email: string; role: string };
  needsOnboarding: boolean;
  entitled: boolean;
};

export type OrderDto = {
  id: string;
  status: string;
  amountLabel: string;
  offerName: string;
  mode: "demo" | "stripe";
  createdAt: string;
};

export type AssetDto = { id: string; label: string; kind: "pdf" | "xlsx"; ready: boolean };

export type MeDto = {
  user: { id: string; name: string; email: string; role: string };
  business: {
    id: string;
    ownerName: string;
    name: string;
    category: string;
    categories: string[];
    town: string;
    cities: string[];
    zip: string;
    timeZone: string;
    about: string;
    services: string;
    serviceTypes: string[];
    offerings: string;
    audience: string;
    serviceArea: string;
    hours: string;
    website: string;
    phone: string;
    email: string;
    logoUrl: string | null;
    contact: string;
    boundaries: string;
    tone: string;
    remindersOptIn: boolean;
    notificationTime: string;
    notifyWindows: boolean;
    notifyPersonal: boolean;
  } | null;
  entitled: boolean;
  editionName: string | null;
};
