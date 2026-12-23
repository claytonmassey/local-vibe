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

export const signInBody = z.object({
  email: z.string().trim().email("Enter a valid email."),
  password: z.string().min(1, "Enter your password.").max(200),
});

export const onboardingBody = z.object({
  businessName: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(80),
  town: z.string().trim().min(2, "Enter the town.").max(80),
  zip: z.string().regex(/^\d{5}$/),
  timeZone: z.string().min(1),
  offerings: z.string().trim().max(800).default(""),
  audience: z.string().trim().max(240).default(""),
  serviceArea: z.string().trim().max(240).default(""),
  hours: z.string().trim().max(240).default(""),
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
  talkingPoints: z.string().max(2000).default(""),
  tone: z.string().min(1).max(40),
  groupId: z.string().optional(),
  planItemId: z.string().optional(),
});

export const patchDraftBody = z.object({
  body: z.string().min(1).max(8000),
  revision: z.number().int().nonnegative(),
});

export const favoriteBody = z.object({ groupId: z.string().min(1) });

export const correctionBody = z.object({
  groupId: z.string().min(1),
  message: z.string().min(8).max(2000),
});

export const previewGroupBody = z.object({
  url: z.string().trim().min(12, "Paste the Facebook group link.").max(400),
});

export const submitGroupBody = z.object({
  name: z.string().trim().min(2, "Enter the group name.").max(120),
  url: z.string().trim().min(12, "Paste the Facebook group link.").max(400),
  city: z.string().trim().min(2, "Enter the town.").max(80),
  note: z.string().trim().max(500).optional().default(""),
  image: z.string().trim().max(1_800_000).optional().default(""),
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

export type GroupCardDto = {
  id: string;
  name: string;
  city: string;
  county: string;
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
  sample: boolean;
  fixture: boolean;
  image: string;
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

export type HomeDto = {
  greeting: string;
  displayName: string;
  businessName: string | null;
  timezone: string;
  edition: { id: string; name: string; version: string; publishedOn: string; anchorZip: string } | null;
  entitled: boolean;
  today: string;
  theme: ThemeDto;
  counts: { groups: number; drafts: number; tasks: number };
  week: Array<{ date: string; weekdayShort: string; dayNumber: number; theme: string; active: boolean; hasPlan: boolean }>;
  plan: PlanItemDto[];
  suggestions: OpportunityDto[];
  notices: NoticeDto[];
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
    name: string;
    category: string;
    town: string;
    zip: string;
    timeZone: string;
    offerings: string;
    audience: string;
    serviceArea: string;
    hours: string;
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
