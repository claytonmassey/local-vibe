import { joinCategories, joinServiceTypes, parseCategories, parseServiceTypes, type GroupListing } from "@marketmap/domain";

export type Role = "buyer" | "researcher" | "publisher" | "admin" | "super_admin";

export type User = { id: string; name: string; email: string; role: Role; passwordHash: string | null };

export type Business = {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  category: string;
  categories?: string[];
  town: string;
  cities?: string[];
  zip: string;
  timeZone: string;
  about: string;
  services: string;
  serviceTypes?: string[];
  offerings: string;
  audience: string;
  serviceArea: string;
  hours: string;
  website: string;
  phone: string;
  email: string;
  logoFile?: string | null;
  contact: string;
  boundaries: string;
  tone: string;
  remindersOptIn: boolean;
  notificationTime: string;
  notifyWindows: boolean;
  notifyPersonal: boolean;
};

const reminderClock = /^([01]\d|2[0-3]):[0-5]\d$/;

export function withNotificationSettings(business: Business): Business {
  const time = reminderClock.test(business.notificationTime) ? business.notificationTime : "08:00";
  return {
    ...business,
    town: text(business.town),
    cities: Array.isArray(business.cities) ? business.cities.map((city) => text(city)).filter(Boolean) : undefined,
    ownerName: text(business.ownerName),
    about: text(business.about),
    categories: parseCategories(business.categories?.length ? business.categories : business.category),
    category: joinCategories(business.categories?.length ? business.categories : business.category),
    serviceTypes: parseServiceTypes(business.serviceTypes ?? business.services),
    services: joinServiceTypes(business.serviceTypes ?? business.services),
    offerings: text(business.offerings),
    audience: text(business.audience),
    serviceArea: text(business.serviceArea),
    hours: text(business.hours),
    website: text(business.website),
    phone: text(business.phone),
    email: text(business.email),
    logoFile: business.logoFile || null,
    contact: text(business.contact),
    boundaries: text(business.boundaries),
    remindersOptIn: Boolean(business.remindersOptIn),
    notificationTime: time,
    notifyWindows: business.notifyWindows !== false,
    notifyPersonal: business.notifyPersonal !== false,
  };
}

function text(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

export type Session = { token: string; userId: string; createdAt: string };

export type Order = {
  id: string;
  userId: string;
  offerId: string;
  status: "pending" | "paid" | "canceled" | "refunded";
  mode: "demo" | "stripe";
  amountCents: number;
  currency: string;
  createdAt: string;
  stripeSessionId: string | null;
};

export type Entitlement = {
  id: string;
  userId: string;
  editionId: string;
  orderId: string;
  status: "active" | "revoked";
};

export type PlanItem = {
  id: string;
  businessId: string;
  editionId: string;
  groupId: string;
  windowId: string | null;
  date: string;
  startLocal: string | null;
  endLocal: string | null;
  timeZone: string;
  kind: "verified" | "personal_reminder";
  status: "planned" | "done";
  notes: string;
  revision: number;
};

export type Draft = {
  id: string;
  businessId: string;
  planItemId: string | null;
  groupId: string | null;
  date?: string | null;
  imageFile?: string | null;
  title: string;
  body: string;
  reminders: string[];
  revision: number;
  createdAt: string;
  updatedAt?: string;
  moderation?: {
    allowed: boolean;
    summary: string;
    issues: string[];
    source: "agent" | "rules";
  } | null;
};

export type PostingSchedule = {
  weekdays: number[];
  startLocal: string | null;
  endLocal: string | null;
  timeZone: string;
  notes: string;
};

export type Favorite = { businessId: string; groupId: string; schedule?: PostingSchedule | null };

export type Correction = {
  id: string;
  groupId: string;
  userId: string;
  message: string;
  createdAt: string;
  status: "open" | "reviewed";
};

export type HistoryEntry = { id: string; groupId: string | null; at: string; text: string };

export type AssetRecord = {
  id: "directory-pdf" | "directory-xlsx" | "calendar-pdf";
  label: string;
  kind: "pdf" | "xlsx";
  filename: string;
  checksum: string;
  bytesBase64: string;
};

export type Edition = {
  id: string;
  name: string;
  version: string;
  status: "draft" | "published";
  publishedOn: string;
  anchorZip: string;
  coverage: string[];
  edge: string[];
  summary: string;
  supportEmail: string;
  refundSummary: string;
  updateSummary: string;
  priceLabel: string;
  amountCents: number;
  currency: string;
  includes: string[];
  assets: AssetRecord[];
  /** Immutable records used by every downloadable asset for this edition version. */
  publishedGroups?: GroupListing[];
};

export type Offer = {
  id: string;
  editionId: string;
  name: string;
  amountCents: number;
  currency: string;
  active: boolean;
  recurring: boolean;
  hypothesis: boolean;
};

export type Store = {
  seedVersion: number;
  users: User[];
  businesses: Business[];
  sessions: Session[];
  groups: GroupListing[];
  edition: Edition;
  offer: Offer;
  orders: Order[];
  entitlements: Entitlement[];
  planItems: PlanItem[];
  drafts: Draft[];
  favorites: Favorite[];
  corrections: Correction[];
  history: HistoryEntry[];
  stripeEventIds: string[];
  verificationLog?: Array<{
    id: string;
    groupId: string;
    checkedAt: string;
    verifierId: string;
    sourceType: string;
    sourceUrl: string;
    before: GroupListing;
    after: GroupListing;
  }>;
  deletionRequests?: DeletionRequest[];
};

export type DeletionRequest = {
  code: string;
  facebookUserId: string;
  status: "removed" | "no_account";
  createdAt: string;
};

export const SEED_VERSION = 5;
