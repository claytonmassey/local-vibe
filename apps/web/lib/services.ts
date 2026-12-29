import { createHash, randomUUID } from "node:crypto";
import {
  addDays,
  addPlanItem,
  assessEligibility,
  assessDirectoryQualification,
  verifiedWindows,
  civilToday,
  civilWeekday,
  cleanPostBody,
  composeDraft,
  daysInMonth,
  formatCivilDate,
  formatClock,
  greetingFor,
  normalizePostingSchedule,
  postingDates,
  postingDaysLabel,
  weekdaysFromPostingDays,
  postingWeekdaysForGroup,
  isEverydayPosting,
  groupCities,
  groupDistanceMiles,
  groupWithinRadius,
  locationLabel,
  nearbyTownLabels,
  normalizeCities,
  parseRadiusMiles,
  sameTown,
  townPoint,
  DEFAULT_RADIUS_MILES,
  type TownPoint,
  monthKey,
  opportunitiesForDate,
  startOfWeekMonday,
  themeForDate,
  weekDates,
  weekdayShort,
  dayNumber,
  joinCategories,
  joinServiceTypes,
  parseCategories,
  parseServiceTypes,
  type GroupListing,
  type PlanDraft,
} from "@marketmap/domain";
import type {
  AssetDto,
  BusinessDirectoryDto,
  BusinessDirectoryResult,
  FollowedGroupDto,
  GroupAdminDto,
  GroupCardDto,
  GroupDetailDto,
  GroupMemberDto,
  HomeDto,
  RecommendedGroupDto,
  MeDto,
  OpportunityDto,
  OrderDto,
  PlanItemDto,
  PostingScheduleDto,
  SessionDto,
  WindowDto,
} from "@marketmap/contracts";
import { ApiError } from "./errors";
import type { Favorite, PostingSchedule } from "./model";
import { removeGroupCover, saveGroupCover } from "./covers";
import { draftImageFromDataUrl, MAX_DRAFT_IMAGE_BYTES, removeDraftImageFile, saveDraftImageFile } from "./draft-images";
import { businessLogoFromDataUrl, MAX_BUSINESS_LOGO_BYTES, removeBusinessLogoFile, saveBusinessLogoFile } from "./business-logos";
import { facebookGroupUrl, readGroupPage } from "./group-page";
import { PREVIEW_VERSION } from "./preview-version";
import { assistPost, isAgentAuthError, moderatePost, writePost } from "./writer";
import { distanceLabel, groupStatusLabel, money, statusLabel, timeLabel } from "./labels";
import { lookupTownPoint } from "./towns";
import { hashPassword, verifyPassword } from "./password";
import {
  deleteSession,
  findAccount,
  findUserByEmail,
  findUserById,
  hasDatabase,
  insertSession,
  insertUser,
  listAllUsers,
  listBusinessRecords,
  listUsersWithRoles,
  saveBusinessRecord,
  updateUserName,
  updateUserRole,
  userHasBusiness,
} from "./accounts";
import { withNotificationSettings, type Business, type Draft, type PlanItem, type Role, type Store, type User } from "./model";
import { readStore, resetStore, updateStore } from "./store";
import { parseGroupWorkbook } from "./workbook-import";
import { parseGroupCsv } from "./csv-import";
import type { GroupVerificationInput } from "./verification";

export type Actor = {
  user: User;
  business: Business | null;
  entitled: boolean;
};

const ZONE = "America/Chicago";

function syncFileUser(user: User) {
  const store = readStore();
  const existing = store.users.find((item) => item.id === user.id);
  if (existing?.role === user.role) return;
  updateStore((next) => {
    const row = next.users.find((item) => item.id === user.id);
    if (!row) next.users.push({ id: user.id, name: user.name, email: user.email, role: user.role, passwordHash: null });
    else row.role = user.role;
  });
}

function rememberFileSession(user: User, token: string) {
  updateStore((store) => {
    if (!store.users.some((item) => item.id === user.id)) {
      store.users.push({ id: user.id, name: user.name, email: user.email, role: user.role, passwordHash: null });
    }
    if (!store.sessions.some((item) => item.token === token)) {
      store.sessions.push({ token, userId: user.id, createdAt: new Date().toISOString() });
    }
  });
}

function withNotificationSettingsOrNull(business: Business | null): Business | null {
  return business ? withNotificationSettings(business) : null;
}

export async function actorFromToken(token: string | null): Promise<Actor | null> {
  if (!token) return null;
  if (hasDatabase()) {
    try {
      const account = await findAccount(token);
      if (account) {
        const store = readStore();
        const entitled = store.entitlements.some((item) => item.userId === account.user.id && item.status === "active");
        const business = withNotificationSettingsOrNull(account.business ?? store.businesses.find((item) => item.ownerId === account.user.id) ?? null);
        if (business && !store.businesses.some((item) => item.id === business.id)) {
          updateStore((next) => {
            if (!next.businesses.some((item) => item.id === business.id)) next.businesses.push(business);
          });
        }
        if (!store.sessions.some((item) => item.token === token)) rememberFileSession(account.user, token);
        syncFileUser(account.user);
        return { user: account.user, business, entitled };
      }
    } catch {
      // A database blip should not look like a logout when the session is already saved locally.
    }
  }
  const store = readStore();
  const session = store.sessions.find((item) => item.token === token);
  if (!session) return null;
  const user = store.users.find((item) => item.id === session.userId);
  if (!user) return null;
  const business = withNotificationSettingsOrNull(store.businesses.find((item) => item.ownerId === user.id) ?? null);
  const entitled = store.entitlements.some((item) => item.userId === user.id && item.status === "active");
  return { user, business, entitled };
}

function requireActor(actor: Actor | null): Actor {
  if (!actor) throw new ApiError(401, "unauthenticated", "Sign in to continue.");
  return actor;
}

function requireBusiness(actor: Actor): Business {
  if (!actor.business) throw new ApiError(422, "needs_onboarding", "Add your business before planning.");
  return actor.business;
}

function ownedBusinessIds(store: ReturnType<typeof readStore>, actor: Actor) {
  const ids = new Set<string>();
  if (actor.business) ids.add(actor.business.id);
  for (const business of store.businesses) {
    if (business.ownerId === actor.user.id) ids.add(business.id);
  }
  return ids;
}

function ownsDraft(store: ReturnType<typeof readStore>, actor: Actor, draft: { businessId: string }) {
  return ownedBusinessIds(store, actor).has(draft.businessId);
}

export function actorOwnsDraft(actor: Actor, draft: { businessId: string }) {
  return ownsDraft(readStore(), actor, draft);
}

function joinForGroup(store: ReturnType<typeof readStore>, actor: Actor, groupId: string) {
  const ids = ownedBusinessIds(store, actor);
  return store.favorites.find((item) => ids.has(item.businessId) && item.groupId === groupId) ?? null;
}

function groupWindows(group: GroupListing) {
  return Array.isArray(group.windows) ? group.windows : [];
}

function requireEntitled(actor: Actor) {
  if (!actor.entitled) throw new ApiError(403, "not_entitled", "The full directory is part of the founding edition.");
}

function isStaff(role: Role) {
  return role === "publisher" || role === "admin" || role === "super_admin";
}

function isAdmin(role: Role) {
  return role === "admin" || role === "super_admin";
}

function memberWaiting(store: Store) {
  return store.groups.filter((group) => group.submittedBy && group.listingStatus === "review" && !group.fixture);
}

function waitingCard(group: GroupListing) {
  return { id: group.id, name: group.name, city: locationLabel(group), url: group.url, note: group.ruleSummary };
}

export function approvalCount() {
  return memberWaiting(readStore()).length;
}

function requirePublisher(actor: Actor) {
  if (!isStaff(actor.user.role)) {
    throw new ApiError(403, "forbidden", "Publisher access is required.");
  }
}

function requireAdmin(actor: Actor) {
  if (!isAdmin(actor.user.role)) throw new ApiError(403, "forbidden", "An admin has to approve groups.");
}

function requireSuperAdmin(actor: Actor) {
  if (actor.user.role !== "super_admin") throw new ApiError(403, "forbidden", "Only a super admin can add or remove admins.");
}

function openSession(store: Store, user: User): SessionDto {
  const token = randomUUID();
  store.sessions.push({ token, userId: user.id, createdAt: new Date().toISOString() });
  const business = store.businesses.find((item) => item.ownerId === user.id) ?? null;
  const entitled = store.entitlements.some((item) => item.userId === user.id && item.status === "active");
  return {
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    needsOnboarding: user.role === "buyer" && !business,
    entitled,
  };
}

export async function signUp(input: { name: string; email: string; password: string }): Promise<SessionDto> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (hasDatabase()) {
    const existing = await findUserByEmail(email);
    if (existing) throw new ApiError(409, "account_exists", "An account with that email already exists. Sign in instead.");
    const user: User = { id: randomUUID(), name, email, role: "buyer", passwordHash: hashPassword(input.password) };
    try {
      await insertUser(user);
    } catch (error) {
      if (typeof error === "object" && error && "code" in error && error.code === "23505") {
        throw new ApiError(409, "account_exists", "An account with that email already exists. Sign in instead.");
      }
      throw error;
    }
    const token = randomUUID();
    await insertSession(token, user.id);
    updateStore((store) => {
      store.users.push({ ...user, passwordHash: null });
      store.sessions.push({ token, userId: user.id, createdAt: new Date().toISOString() });
    });
    return { token, user: { id: user.id, name, email, role: user.role }, needsOnboarding: true, entitled: false };
  }
  return updateStore((store) => {
    if (store.users.some((item) => item.email === email)) {
      throw new ApiError(409, "account_exists", "An account with that email already exists. Sign in instead.");
    }
    const user: User = { id: randomUUID(), name, email, role: "buyer", passwordHash: hashPassword(input.password) };
    store.users.push(user);
    return openSession(store, user);
  });
}

export async function signIn(input: { email: string; password: string }): Promise<SessionDto> {
  const email = input.email.trim().toLowerCase();
  if (hasDatabase()) {
    const user = await findUserByEmail(email);
    if (!user || !verifyPassword(input.password, user.passwordHash)) {
      throw new ApiError(401, "invalid_credentials", "That email and password do not match.");
    }
    const token = randomUUID();
    await insertSession(token, user.id);
    rememberFileSession(user, token);
    const needsOnboarding = user.role === "buyer" && !(await userHasBusiness(user.id));
    const store = readStore();
    const entitled = store.entitlements.some((item) => item.userId === user.id && item.status === "active");
    return {
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      needsOnboarding,
      entitled,
    };
  }
  return updateStore((store) => {
    const user = store.users.find((item) => item.email === email);
    if (!user || !verifyPassword(input.password, user.passwordHash)) {
      throw new ApiError(401, "invalid_credentials", "That email and password do not match.");
    }
    return openSession(store, user);
  });
}

export async function signOut(token: string | null) {
  if (!token) return;
  if (hasDatabase()) await deleteSession(token);
  updateStore((store) => {
    store.sessions = store.sessions.filter((item) => item.token !== token);
  });
}

function optionalText(value: string | undefined, fallback: string): string {
  return value == null ? fallback : value.trim();
}

function normalizeWebsite(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("bad protocol");
    return url.toString().replace(/\/$/, "");
  } catch {
    throw new ApiError(422, "invalid_website", "Enter a website like clayshut.com.");
  }
}

function normalizeEmail(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    throw new ApiError(422, "invalid_email", "Enter a public email people can use.");
  }
  return trimmed;
}

export async function saveBusiness(actor: Actor | null, input: {
  ownerName?: string;
  businessName: string;
  category: string;
  town: string;
  cities?: string[];
  zip: string;
  timeZone: string;
  about?: string;
  services?: string;
  offerings: string;
  audience: string;
  serviceArea: string;
  hours: string;
  website?: string;
  phone?: string;
  email?: string;
  contact: string;
  boundaries: string;
  tone: string;
  remindersOptIn?: boolean;
}): Promise<MeDto> {
  const current = requireActor(actor);
  const categories = parseCategories(input.category);
  if (!categories.length) throw new ApiError(422, "invalid_category", "Add at least one category.");
  const website = input.website == null ? undefined : normalizeWebsite(input.website);
  const email = input.email == null ? undefined : normalizeEmail(input.email);
  const cities = normalizeCities(input.town, input.cities);
  const town = cities[0] ?? input.town.trim();
  const serviceArea = input.serviceArea.trim() || cities.slice(1).join(", ");
  const saved = updateStore((store) => {
    const user = store.users.find((item) => item.id === current.user.id) ?? current.user;
    const ownerName = optionalText(input.ownerName, user.name);
    if (ownerName) user.name = ownerName;
    let business = store.businesses.find((item) => item.ownerId === user.id);
    if (!business) {
      business = withNotificationSettings({
        id: randomUUID(),
        ownerId: user.id,
        ownerName,
        name: input.businessName.trim(),
        category: joinCategories(categories),
        categories,
        town,
        cities,
        zip: input.zip,
        timeZone: input.timeZone,
        about: optionalText(input.about, ""),
        services: joinServiceTypes(input.services ?? ""),
        serviceTypes: parseServiceTypes(input.services ?? ""),
        offerings: input.offerings.trim(),
        audience: input.audience.trim(),
        serviceArea,
        hours: input.hours.trim(),
        website: website ?? "",
        phone: optionalText(input.phone, ""),
        email: email ?? "",
        logoFile: null,
        contact: input.contact.trim(),
        boundaries: input.boundaries.trim(),
        tone: input.tone,
        remindersOptIn: Boolean(input.remindersOptIn),
        notificationTime: "08:00",
        notifyWindows: true,
        notifyPersonal: true,
      });
      store.businesses.push(business);
    } else {
      const settings = withNotificationSettings(business);
      business.notificationTime = settings.notificationTime;
      business.notifyWindows = settings.notifyWindows;
      business.notifyPersonal = settings.notifyPersonal;
      business.ownerName = ownerName || settings.ownerName;
      business.name = input.businessName.trim();
      business.categories = categories;
      business.category = joinCategories(categories);
      business.town = town;
      business.cities = cities;
      business.zip = input.zip;
      business.timeZone = input.timeZone;
      business.about = optionalText(input.about, settings.about);
      business.serviceTypes = input.services == null ? settings.serviceTypes ?? parseServiceTypes(settings.services) : parseServiceTypes(input.services);
      business.services = joinServiceTypes(business.serviceTypes);
      business.offerings = input.offerings.trim();
      business.audience = input.audience.trim();
      business.serviceArea = serviceArea;
      business.hours = input.hours.trim();
      business.website = website ?? settings.website;
      business.phone = optionalText(input.phone, settings.phone);
      business.email = email ?? settings.email;
      business.logoFile = settings.logoFile || current.business?.logoFile || null;
      business.contact = input.contact.trim();
      business.boundaries = input.boundaries.trim();
      business.tone = input.tone;
      if (input.remindersOptIn != null) business.remindersOptIn = input.remindersOptIn;
    }
    const entitled = store.entitlements.some((item) => item.userId === user.id && item.status === "active");
    return { profile: meFrom(store, user, business, entitled), business, ownerName: user.name };
  });
  if (hasDatabase()) {
    await saveBusinessRecord(saved.business);
    if (saved.ownerName) await updateUserName(current.user.id, saved.ownerName);
  }
  return saved.profile;
}

export async function saveNotificationSettings(actor: Actor | null, input: {
  enabled: boolean;
  windows: boolean;
  personal: boolean;
  time: string;
}): Promise<MeDto> {
  const current = requireActor(actor);
  const existing = requireBusiness(current);
  const next = withNotificationSettings({
    ...existing,
    remindersOptIn: input.enabled,
    notifyWindows: input.windows,
    notifyPersonal: input.personal,
    notificationTime: input.time,
  });
  try {
    updateStore((store) => {
      const index = store.businesses.findIndex((item) => item.ownerId === current.user.id);
      if (index === -1) store.businesses.push(next);
      else store.businesses[index] = next;
    });
  } catch (error) {
    if (!hasDatabase()) throw error;
  }
  if (hasDatabase()) await saveBusinessRecord(next);
  return meFrom(readStore(), current.user, next, current.entitled);
}

export function getMe(actor: Actor | null): MeDto {
  const current = requireActor(actor);
  const store = readStore();
  return meFrom(store, current.user, current.business, current.entitled);
}

function meFrom(store: Store, user: User, business: Business | null, entitled: boolean): MeDto {
  const settings = business ? withNotificationSettings(business) : null;
  return {
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    business: settings
      ? {
          id: settings.id,
          ownerName: settings.ownerName || user.name,
          name: settings.name,
          category: settings.category,
          categories: settings.categories ?? parseCategories(settings.category),
          town: settings.town,
          cities: settings.cities?.length ? settings.cities : normalizeCities(settings.town, settings.serviceArea ? [settings.town, ...settings.serviceArea.split(/,| and /i)] : [settings.town]),
          zip: settings.zip,
          timeZone: settings.timeZone,
          about: settings.about,
          services: settings.services,
          serviceTypes: settings.serviceTypes ?? parseServiceTypes(settings.services),
          offerings: settings.offerings,
          audience: settings.audience,
          serviceArea: settings.serviceArea,
          hours: settings.hours,
          website: settings.website,
          phone: settings.phone,
          email: settings.email,
          logoUrl: businessLogoUrl(settings.id, settings.logoFile),
          contact: settings.contact,
          boundaries: settings.boundaries,
          tone: settings.tone,
          remindersOptIn: settings.remindersOptIn,
          notificationTime: settings.notificationTime,
          notifyWindows: settings.notifyWindows,
          notifyPersonal: settings.notifyPersonal,
        }
      : null,
    entitled,
    editionName: entitled ? store.edition.name : null,
  };
}

export function catalog() {
  const store = readStore();
  const sample = store.groups.filter((group) => group.id === "grp_magnolia" || group.id === "grp_woodlands").map((group) => toGroup(store, group, null, true));
  const { edition } = store;
  return {
    edition: {
      id: edition.id,
      name: edition.name,
      version: edition.version,
      publishedOn: edition.publishedOn,
      anchorZip: edition.anchorZip,
      coverage: edition.coverage,
      edge: edition.edge,
      summary: edition.summary,
      priceLabel: edition.priceLabel,
      includes: edition.includes,
      supportEmail: edition.supportEmail,
      refundSummary: edition.refundSummary,
      updateSummary: edition.updateSummary,
      status: edition.status,
    },
    sample,
    selling: sellingMode(),
  };
}

export function matchQuery(query: string) {
  const store = readStore();
  const q = query.trim().toLowerCase();
  if (!q) return { matched: false, reason: "Enter a ZIP code or a town in the founding area." };
  const zip = q.replace(/\D/g, "");
  if (zip === store.edition.anchorZip || store.groups.some((group) => group.zips.includes(zip) && group.locality === "core")) {
    return { matched: true, area: "core" as const, reason: `${query.toUpperCase()} sits in the Greater Magnolia founding edition.` };
  }
  const edge = store.edition.edge.find((town) => town.toLowerCase() === q) || store.groups.find((group) => group.locality === "edge" && (groupCities(group).some((town) => town.toLowerCase() === q) || group.zips.includes(zip)));
  if (edge) return { matched: true, area: "edge" as const, reason: `${query} is an edge market. It is labeled separately and only included where the research is current.` };
  const core = store.edition.coverage.find((town) => town.toLowerCase() === q);
  if (core) return { matched: true, area: "core" as const, reason: `${core} is one of the core towns in this edition.` };
  return { matched: false, area: "outside" as const, reason: `${query} is outside this edition. Geographic expansion is later work, not part of the founding release.` };
}

export function getHome(actor: Actor | null, date?: string): HomeDto {
  const current = requireActor(actor);
  const store = readStore();
  const zone = current.business?.timeZone || ZONE;
  const today = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : civilToday(zone);
  const theme = themeForDate(today);
  const mine = current.business ? store.planItems.filter((item) => item.businessId === current.business!.id) : [];
  const week = weekDates(today);
  const draftBusinessIds = current.business ? ownedBusinessIds(store, current) : new Set<string>();
  const drafts = store.drafts.filter((item) => draftBusinessIds.has(item.businessId));
  const todayItems = mine.filter((item) => item.date === today);
  const suggestions = current.entitled ? opportunitiesForDate(published(store), today, mine.map(toPlanDraft), civilToday(ZONE)).map(toOpportunity) : [];
  const notices = noticesFor(store, current);
  const followed = followedGroups(store, current);
  return {
    greeting: greetingFor(zone),
    displayName: current.user.name.split(" ")[0] || current.user.name,
    businessName: current.business?.name ?? null,
    businessCategory: current.business ? joinCategories(current.business.categories?.length ? current.business.categories : current.business.category) : null,
    businessTown: current.business?.town ?? null,
    timezone: zone,
    edition: current.entitled
      ? { id: store.edition.id, name: store.edition.name, version: store.edition.version, publishedOn: store.edition.publishedOn, anchorZip: store.edition.anchorZip }
      : null,
    entitled: current.entitled,
    today,
    theme,
    counts: {
      groups: followed.length,
      drafts: drafts.length,
      tasks: mine.filter((item) => item.status === "planned" && week.includes(item.date)).length,
    },
    week: week.map((iso) => ({
      date: iso,
      weekdayShort: weekdayShort(iso),
      dayNumber: dayNumber(iso),
      theme: themeForDate(iso).name,
      active: iso === today,
      hasPlan: mine.some((item) => item.date === iso),
      groupCount: published(store).filter((group) => groupPostsOnDay(group, civilWeekday(iso)) && !isEverydayPosting(groupPostingWeekdays(group))).length,
    })),
    plan: todayItems.map((item) => toPlanItem(store, item)),
    suggestions,
    notices,
    followed,
    recommended: current.business ? recommendedFor(store, current).slice(0, 4) : [],
  };
}

function groupPostingWeekdays(group: GroupListing): number[] {
  return postingWeekdaysForGroup({
    windows: groupWindows(group),
    postingDays: group.postingDays,
    ruleSummary: group.ruleSummary,
    postingFrequency: group.postingFrequency,
  });
}

function groupPostsOnDay(group: GroupListing, day: number): boolean {
  if (!Number.isInteger(day) || day < 0 || day > 6) return false;
  return groupPostingWeekdays(group).includes(day);
}

function postingLabel(group: GroupListing, schedule: PostingSchedule | null | undefined): string {
  if (schedule?.weekdays.length) return postingDaysLabel(schedule.weekdays);
  const windows = verifiedWindows(group);
  const windowDays = [...new Set(windows.flatMap((window) => window.weekdays))].sort((left, right) => left - right);
  if (windowDays.length) return postingDaysLabel(windowDays);
  if (group.postingDays?.trim()) return group.postingDays.trim();
  return "Posting days not stated";
}

function followedGroups(store: Store, actor: Actor): FollowedGroupDto[] {
  if (!actor.business) return [];
  const items: FollowedGroupDto[] = [];
  for (const join of store.favorites.filter((item) => item.businessId === actor.business!.id)) {
    const group = store.groups.find((entry) => entry.id === join.groupId);
    if (!group) continue;
    items.push({
      id: group.id,
      name: group.name,
      city: locationLabel(group),
      postingLabel: postingLabel(group, join.schedule),
      fixture: Boolean(group.fixture),
      image: `/group-covers/${group.id}`,
    });
  }
  return items.sort((left, right) => left.name.localeCompare(right.name));
}

export function listFollowedGroups(actor: Actor | null): Array<{ id: string; name: string }> {
  const current = requireActor(actor);
  return followedGroups(readStore(), current).map((group) => ({ id: group.id, name: group.name }));
}

function draftGroupRules(store: Store, group: GroupListing, date: string, schedule?: PostingSchedule | null) {
  const day = civilWeekday(date);
  const window = groupWindows(group).find((item) => item.weekdays.includes(day));
  return {
    id: group.id,
    name: group.name,
    ruleSummary: group.ruleSummary,
    statusLabel: groupStatusLabel(group.promotionStatus),
    promotionStatus: group.promotionStatus,
    postingLabel: postingLabel(group, schedule),
    postingFrequency: group.postingFrequency?.trim() || "Not stated",
    conditions: window?.conditions?.trim() || group.ruleSummary,
    approvalRequired: group.approvalRequired ?? null,
  };
}

function hasKnownPostingDays(group: GroupListing) {
  return [0, 1, 2, 3, 4, 5, 6].some((day) => groupPostsOnDay(group, day));
}

function groupAvailableOnDate(group: GroupListing, date: string, schedule?: PostingSchedule | null) {
  if (group.promotionStatus === "not_allowed") return false;
  const day = civilWeekday(date);
  if (schedule?.weekdays?.length) return schedule.weekdays.includes(day);
  if (groupPostsOnDay(group, day)) return true;
  return !hasKnownPostingDays(group);
}

export function listDraftGroups(actor: Actor | null, date: string) {
  const current = requireActor(actor);
  requireBusiness(current);
  const store = readStore();
  const businessIds = ownedBusinessIds(store, current);
  const items = store.favorites
    .filter((item) => businessIds.has(item.businessId))
    .flatMap((join) => {
      const group = store.groups.find((entry) => entry.id === join.groupId);
      if (!group || !groupAvailableOnDate(group, date, join.schedule)) return [];
      return [draftGroupRules(store, group, date, join.schedule)];
    })
    .sort((left, right) => left.name.localeCompare(right.name));
  return { items };
}

function categoryFits(group: GroupListing, category: string): boolean {
  const needle = category.trim().toLowerCase();
  if (!needle) return group.categories.some((item) => item.toLowerCase() === "all businesses");
  return group.categories.some((item) => {
    const value = item.toLowerCase();
    return value === "all businesses" || value === needle || value.includes(needle) || needle.includes(value);
  });
}

function recommendedFor(store: Store, actor: Actor): RecommendedGroupDto[] {
  const business = actor.business;
  if (!business) return [];
  const joined = new Set(store.favorites.filter((item) => item.businessId === business.id).map((item) => item.groupId));
  const town = business.town.trim().toLowerCase();
  const zip = business.zip.trim();
  const scored = published(store)
    .filter((group) => !joined.has(group.id))
    .map((group) => {
      let score = 0;
      const reasons: string[] = [];
      if (town && groupCities(group).some((item) => item.toLowerCase() === town)) {
        score += 4;
        reasons.push(`Near ${business.town.trim()}`);
      }
      if (zip && group.zips.includes(zip)) {
        score += 4;
        reasons.push(`Serves ${zip}`);
      }
      const businessCategories = parseCategories(business.categories?.length ? business.categories : business.category);
      const matchedCategory = businessCategories.find((item) => categoryFits(group, item));
      if (matchedCategory || (!businessCategories.length && categoryFits(group, ""))) {
        score += 3;
        reasons.push(group.categories.some((item) => item.toLowerCase() === "all businesses") ? "Open to local businesses" : `Fits ${matchedCategory || business.category}`);
      }
      if (group.locality === "core") score += 1;
      return { group, score, reason: reasons.join(" · ") || `${locationLabel(group)} listing` };
    })
    .filter((item) => item.score >= 3)
    .sort((left, right) => right.score - left.score || (left.group.distanceMiles ?? 999) - (right.group.distanceMiles ?? 999));
  const picked = scored.length > 0 ? scored : published(store)
    .filter((group) => !joined.has(group.id))
    .sort((left, right) => (left.distanceMiles ?? 999) - (right.distanceMiles ?? 999))
    .slice(0, 8)
    .map((group) => ({ group, score: 0, reason: `${locationLabel(group)} listing` }));
  return picked.slice(0, 8).map(({ group, reason }) => ({
    id: group.id,
    name: group.name,
    city: locationLabel(group),
    categories: group.categories,
    reason,
    favorite: false,
    fixture: Boolean(group.fixture),
    image: `/group-covers/${group.id}`,
  }));
}

export function recommendedGroups(actor: Actor | null): { items: RecommendedGroupDto[] } {
  const current = requireActor(actor);
  requireBusiness(current);
  return { items: recommendedFor(readStore(), current) };
}

type DirectorySource = {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  category: string;
  categories: string[];
  town: string;
  cities?: string[];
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
  logoFile: string | null;
};

function directoryText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function directoryEntry(input: DirectorySource, actor: Actor): BusinessDirectoryDto | null {
  const name = input.name.trim();
  if (!name) return null;
  return {
    id: input.id,
    name,
    ownerName: input.ownerName.trim(),
    category: joinCategories(input.categories.length ? input.categories : input.category),
    categories: parseCategories(input.categories.length ? input.categories : input.category),
    town: input.town.trim(),
    cities: input.cities?.length ? normalizeCities(input.town, input.cities) : normalizeCities(input.town, input.serviceArea ? [input.town, ...input.serviceArea.split(/,| and /i)] : [input.town]),
    zip: input.zip.trim(),
    about: input.about.trim(),
    services: joinServiceTypes(input.serviceTypes.length ? input.serviceTypes : input.services),
    serviceTypes: parseServiceTypes(input.serviceTypes.length ? input.serviceTypes : input.services),
    offerings: input.offerings.trim(),
    audience: input.audience.trim(),
    serviceArea: input.serviceArea.trim(),
    hours: input.hours.trim(),
    website: input.website.trim(),
    phone: input.phone.trim(),
    email: input.email.trim(),
    logoUrl: businessLogoUrl(input.id, input.logoFile),
    you: input.ownerId === actor.user.id,
    fixture: input.id.startsWith("biz_") || input.ownerId.startsWith("user_"),
  };
}

function businessSearchText(item: BusinessDirectoryDto): string {
  return [item.name, item.ownerName, item.category, ...(item.categories ?? []), item.town, ...(item.cities ?? []), item.zip, item.about, item.services, item.offerings, item.audience, item.serviceArea, item.hours, item.website, item.phone]
    .join(" ")
    .toLowerCase();
}

function directoryChoices(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))].sort((left, right) => left.localeCompare(right));
}

async function directoryItems(actor: Actor): Promise<BusinessDirectoryDto[]> {
  const store = readStore();
  const byId = new Map<string, BusinessDirectoryDto>();
  if (hasDatabase()) {
    try {
      for (const record of await listBusinessRecords()) {
        const entry = directoryEntry(record, actor);
        if (entry) byId.set(entry.id, entry);
      }
    } catch {
      // The file store still has fixture businesses and any profile saved on this machine.
    }
  }
  for (const business of store.businesses) {
    const owner = store.users.find((item) => item.id === business.ownerId);
    const source: DirectorySource = {
      id: business.id,
      ownerId: business.ownerId,
      ownerName: directoryText(business.ownerName) || directoryText(owner?.name),
      name: directoryText(business.name),
      category: directoryText(business.category),
      categories: parseCategories(business.categories?.length ? business.categories : business.category),
      town: directoryText(business.town),
      cities: business.cities,
      zip: directoryText(business.zip),
      about: directoryText(business.about),
      services: directoryText(business.services),
      serviceTypes: parseServiceTypes(business.serviceTypes ?? business.services),
      offerings: directoryText(business.offerings),
      audience: directoryText(business.audience),
      serviceArea: directoryText(business.serviceArea),
      hours: directoryText(business.hours),
      website: directoryText(business.website),
      phone: directoryText(business.phone),
      email: directoryText(business.email),
      logoFile: business.logoFile || null,
    };
    const existing = byId.get(business.id);
    if (existing) {
      byId.set(business.id, {
        ...existing,
        ownerName: existing.ownerName || source.ownerName,
        town: existing.town || source.town,
        cities: existing.cities?.length ? existing.cities : (source.cities ?? existing.cities),
        zip: existing.zip || source.zip,
        about: existing.about || source.about,
        category: existing.category || source.category,
        categories: existing.categories.length ? existing.categories : source.categories,
        services: existing.services || source.services,
        serviceTypes: existing.serviceTypes.length ? existing.serviceTypes : source.serviceTypes,
        offerings: existing.offerings || source.offerings,
        audience: existing.audience || source.audience,
        serviceArea: existing.serviceArea || source.serviceArea,
        hours: existing.hours || source.hours,
        website: existing.website || source.website,
        phone: existing.phone || source.phone,
        email: existing.email || source.email,
        logoUrl: existing.logoUrl || businessLogoUrl(source.id, source.logoFile),
      });
      continue;
    }
    const entry = directoryEntry(source, actor);
    if (entry) byId.set(entry.id, entry);
  }
  return [...byId.values()].sort((left, right) => Number(right.you) - Number(left.you) || left.name.localeCompare(right.name));
}

export async function listBusinesses(actor: Actor | null, query: { q?: string; town?: string; category?: string } = {}): Promise<BusinessDirectoryResult> {
  const current = requireActor(actor);
  const all = await directoryItems(current);
  const needle = query.q?.trim().toLowerCase() ?? "";
  const town = query.town?.trim().toLowerCase() ?? "";
  const category = query.category?.trim().toLowerCase() ?? "";
  const items = all.filter((item) => {
    if (needle && !businessSearchText(item).includes(needle)) return false;
    if (town && item.town.toLowerCase() !== town && !(item.cities ?? []).some((city) => city.toLowerCase() === town) && !item.serviceArea.toLowerCase().includes(town)) return false;
    if (category && !listingTypes(item).some((itemType) => itemType.toLowerCase() === category)) return false;
    return true;
  });
  return {
    items,
    total: items.length,
    filterOptions: {
      towns: directoryChoices(all.flatMap((item) => [...(item.cities ?? [item.town]), ...item.serviceArea.split(/,| and /i)])),
      categories: directoryChoices(all.flatMap((item) => listingTypes(item))),
    },
  };
}

function listingTypes(item: BusinessDirectoryDto): string[] {
  const categories = item.categories?.length ? item.categories : parseCategories(item.category);
  return [...categories, ...item.serviceTypes].map((value) => value.trim()).filter(Boolean);
}

function businessLogoUrl(id: string, logoFile?: string | null): string | null {
  return logoFile ? `/business-logos/${id}` : null;
}

export async function saveBusinessLogo(actor: Actor | null, input: { bytes?: Buffer; image?: string }): Promise<MeDto> {
  const current = requireActor(actor);
  const existing = requireBusiness(current);
  const bytes = input.bytes ?? (input.image ? businessLogoFromDataUrl(input.image) : null);
  if (!bytes || bytes.length > MAX_BUSINESS_LOGO_BYTES) throw new ApiError(422, "invalid_image", "Choose a JPG, PNG, WEBP, GIF, or AVIF logo under 2 MB.");
  const ext = await saveBusinessLogoFile(existing.id, bytes);
  if (!ext) throw new ApiError(422, "invalid_image", "Choose a JPG, PNG, WEBP, GIF, or AVIF logo under 2 MB.");
  if (existing.logoFile && existing.logoFile !== ext) await removeBusinessLogoFile(existing.id, existing.logoFile);
  const next = withNotificationSettings({ ...existing, logoFile: ext });
  updateStore((store) => {
    const index = store.businesses.findIndex((item) => item.ownerId === current.user.id);
    if (index === -1) store.businesses.push(next);
    else store.businesses[index] = next;
  });
  if (hasDatabase()) await saveBusinessRecord(next);
  return meFrom(readStore(), current.user, next, current.entitled);
}

export async function clearBusinessLogo(actor: Actor | null): Promise<MeDto> {
  const current = requireActor(actor);
  const existing = requireBusiness(current);
  await removeBusinessLogoFile(existing.id, existing.logoFile);
  const next = withNotificationSettings({ ...existing, logoFile: null });
  updateStore((store) => {
    const index = store.businesses.findIndex((item) => item.ownerId === current.user.id);
    if (index === -1) store.businesses.push(next);
    else store.businesses[index] = next;
  });
  if (hasDatabase()) await saveBusinessRecord(next);
  return meFrom(readStore(), current.user, next, current.entitled);
}

export async function getBusiness(actor: Actor | null, id: string): Promise<BusinessDirectoryDto> {
  const current = requireActor(actor);
  const item = (await directoryItems(current)).find((entry) => entry.id === id);
  if (!item) throw new ApiError(404, "not_found", "That business is not in the directory.");
  return item;
}

function noticesFor(store: Store, actor: Actor): HomeDto["notices"] {
  const notices: HomeDto["notices"] = [];
  if (!actor.business) {
    notices.push({ id: "onboarding", tone: "info", text: "Add your business so drafts use your real details.", href: "/onboarding" });
  }
  if (!actor.entitled) {
    notices.push({ id: "edition", tone: "info", text: "The downloadable files and verified planning slots come with the founding edition.", href: "/library" });
  }
  const waller = store.groups.find((group) => group.id === "grp_waller");
  if (actor.entitled && waller?.correction) {
    notices.push({ id: "waller", tone: "warning", text: `${waller.name}: ${waller.correction}`, href: `/groups/${waller.id}` });
  }
  return notices;
}

export async function listGroupsForActor(actor: Actor | null, query: Record<string, string | undefined>) {
  const current = requireActor(actor);
  const originTown = query.city?.trim() || current.business?.town?.trim() || "";
  const origin = originTown ? (townPoint(originTown) ?? await lookupTownPoint(originTown)) : null;
  return listGroups(actor, query, origin);
}

function radiusForQuery(query: Record<string, string | undefined>, originTown: string): number | null {
  if (!originTown || query.radius === "any") return null;
  const parsed = parseRadiusMiles(query.radius);
  if (parsed != null) return parsed;
  return query.city ? DEFAULT_RADIUS_MILES : null;
}

function groupMatchesLocation(
  group: GroupListing,
  city: string | undefined,
  origin: string | TownPoint,
  radius: number | null,
) {
  const town = city?.trim() || "";
  if (radius != null) return groupWithinRadius(origin, group, radius) || (town ? groupCities(group).some((item) => sameTown(item, town)) : false);
  if (!town) return true;
  return groupCities(group).some((item) => sameTown(item, town)) || groupDistanceMiles(origin, group) != null;
}

export function listGroups(actor: Actor | null, query: Record<string, string | undefined>, origin: TownPoint | null = null) {
  const current = requireActor(actor);
  const store = readStore();
  const publisher = isStaff(current.user.role);
  let items = store.groups.filter((group) => (publisher && query.scope === "all" ? true : group.listingStatus === "published"));
  const choices = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const originTown = query.city?.trim() || current.business?.town?.trim() || "";
  const originPoint = origin ?? (originTown ? townPoint(originTown) : null);
  const radius = radiusForQuery(query, originTown);
  const distanceOf = (group: GroupListing) => groupDistanceMiles(originPoint ?? originTown, group) ?? group.distanceMiles;
  const filterOptions = {
    cities: choices(items.flatMap((group) => groupCities(group))),
    categories: choices(items.flatMap((group) => group.categories)),
    audiences: choices(items.map((group) => group.audience)),
  };
  const nearby = nearbyTownLabels(originPoint ?? originTown, filterOptions.cities, 8, radius).map((item) => ({
    ...item,
    count: items.filter((group) => groupCities(group).some((town) => sameTown(town, item.town))).length,
  }));
  const q = query.q?.trim().toLowerCase();
  if (q) items = items.filter((group) => groupSearchText(group).includes(q));
  if (query.chip === "business_ads") items = items.filter((group) => group.audience === "business_ads");
  if (query.chip === "local") items = items.filter((group) => group.locality === "core");
  if (query.chip === "favorites") {
    const favs = new Set(store.favorites.filter((item) => item.businessId === current.business?.id).map((item) => item.groupId));
    items = items.filter((group) => favs.has(group.id));
  }
  if (query.privacy) items = items.filter((group) => group.privacy === query.privacy);
  if (query.status) items = items.filter((group) => group.promotionStatus === query.status);
  if (query.locality) items = items.filter((group) => group.locality === query.locality);
  if (query.category) items = items.filter((group) => group.categories.includes(query.category!) || group.categories.includes("All businesses"));
  if (query.city || radius != null) {
    items = items.filter((group) => groupMatchesLocation(group, query.city, originPoint ?? originTown, radius));
  }
  if (query.audience) items = items.filter((group) => group.audience === query.audience);
  if (query.day) items = items.filter((group) => groupPostsOnDay(group, Number(query.day)));
  if (query.membership === "under-5000") items = items.filter((group) => group.memberCount != null && group.memberCount < 5000);
  if (query.membership === "5000-15000") items = items.filter((group) => (group.memberCount ?? 0) >= 5000 && (group.memberCount ?? 0) < 15000);
  if (query.membership === "15000-plus") items = items.filter((group) => (group.memberCount ?? 0) >= 15000);
  items = [...items].sort((a, b) => (distanceOf(a) ?? 999) - (distanceOf(b) ?? 999));
  let added = store.groups.filter((group) => (group.submittedBy === current.user.id || groupAdminIds(group).includes(current.user.id)) && group.listingStatus !== "published");
  if (q) added = added.filter((group) => groupSearchText(group).includes(q));
  if (query.city || radius != null) {
    added = added.filter((group) => groupMatchesLocation(group, query.city, originPoint ?? originTown, radius));
  }
  if (query.category) added = added.filter((group) => group.categories.includes(query.category!) || group.categories.includes("All businesses"));
  if (query.audience) added = added.filter((group) => group.audience === query.audience);
  return {
    items: items.map((group) => toGroup(store, group, current.business?.id ?? null, false, current, distanceOf(group))),
    added: added.map((group) => toGroup(store, group, current.business?.id ?? null, false, current, distanceOf(group))),
    total: items.length,
    filterOptions,
    nearby,
    originTown,
    radiusMiles: radius,
    entitled: current.entitled || publisher,
  };
}

export function getGroup(actor: Actor | null, id: string): GroupDetailDto {
  const current = requireActor(actor);
  const store = readStore();
  const group = store.groups.find((item) => item.id === id);
  if (!group) throw new ApiError(404, "not_found", "That group is not in this edition.");
  const publisher = isStaff(current.user.role);
  const owner = group.submittedBy === current.user.id;
  const groupAdmin = groupAdminIds(group).includes(current.user.id);
  if (group.listingStatus !== "published" && !publisher && !owner && !groupAdmin) throw new ApiError(404, "not_found", "That group is not in this edition.");
  const originTown = current.business?.town?.trim() || "";
  const miles = groupDistanceMiles(originTown, group) ?? group.distanceMiles;
  const canManageAdmins = canManageGroupAdmins(current, group);
  return {
    ...toGroup(store, group, current.business?.id ?? null, false, current, miles),
    history: store.history.filter((item) => item.groupId === group.id).map((item) => ({ id: item.id, at: item.at, text: item.text })),
    members: groupMembers(store, group.id, current.business?.id ?? null),
    canManageAdmins,
    admins: canManageAdmins ? groupAdmins(store, group) : [],
  };
}

function groupMembers(store: Store, groupId: string, businessId: string | null): GroupMemberDto[] {
  const seen = new Set<string>();
  const members: GroupMemberDto[] = [];
  for (const join of store.favorites) {
    if (join.groupId !== groupId || seen.has(join.businessId)) continue;
    const business = store.businesses.find((item) => item.id === join.businessId);
    const name = typeof business?.name === "string" ? business.name.trim() : "";
    if (!business || !name) continue;
    seen.add(business.id);
    const owner = store.users.find((item) => item.id === business.ownerId);
    members.push({
      id: business.id,
      name,
      town: typeof business.town === "string" ? business.town.trim() : "",
      category: joinCategories(business.categories?.length ? business.categories : business.category),
      you: businessId === business.id,
      fixture: business.id.startsWith("biz_") || Boolean(owner?.id.startsWith("user_")),
    });
  }
  return members.sort((left, right) => Number(right.you) - Number(left.you) || left.name.localeCompare(right.name));
}

export function getPlan(actor: Actor | null, from: string, to: string) {
  const current = requireActor(actor);
  const business = requireBusiness(current);
  const store = readStore();
  const items = store.planItems
    .filter((item) => item.businessId === business.id && item.date >= from && item.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.startLocal ?? "").localeCompare(b.startLocal ?? ""));
  return { items: items.map((item) => toPlanItem(store, item)) };
}

export function getOpportunities(actor: Actor | null, date: string) {
  const current = requireActor(actor);
  requireEntitled(current);
  const business = requireBusiness(current);
  const store = readStore();
  const existing = store.planItems.filter((item) => item.businessId === business.id);
  return { items: opportunitiesForDate(published(store), date, existing.map(toPlanDraft), civilToday(ZONE)).map(toOpportunity), theme: themeForDate(date) };
}

export function getCalendar(actor: Actor | null, from: string, to: string) {
  const current = requireActor(actor);
  const business = current.business;
  const store = readStore();
  const items = business ? store.planItems.filter((item) => item.businessId === business.id) : [];
  const days: Array<{ date: string; posts: number; holiday: string | null; campaign: string | null; theme: string }> = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const markers = markersFor(date);
    days.push({ date, posts: items.filter((item) => item.date === date).length, holiday: markers.holiday, campaign: markers.campaign, theme: themeForDate(date).name });
    if (days.length > 400) break;
  }
  return { days };
}

export function createPlanItem(actor: Actor | null, input: {
  groupId: string;
  windowId?: string;
  date: string;
  kind: "verified" | "personal_reminder";
  acknowledgeConditions?: boolean;
  notes?: string;
}): PlanItemDto {
  const current = requireActor(actor);
  const business = requireBusiness(current);
  if (input.kind === "verified") requireEntitled(current);
  return updateStore((store) => {
    const group = store.groups.find((item) => item.id === input.groupId);
    if (!group) throw new ApiError(404, "not_found", "That group is not in this edition.");
    const existing = store.planItems.filter((item) => item.businessId === business.id);
    const result = addPlanItem({
      group,
      windowId: input.windowId,
      date: input.date,
      asOf: civilToday(ZONE),
      kind: input.kind,
      acknowledgeConditions: input.acknowledgeConditions,
      existing: existing.map(toPlanDraft),
    });
    if (!result.ok) throw new ApiError(422, result.code, result.message);
    const item: PlanItem = {
      id: randomUUID(),
      businessId: business.id,
      editionId: store.edition.id,
      groupId: group.id,
      windowId: result.window?.id ?? null,
      date: input.date,
      startLocal: result.window?.startLocal ?? null,
      endLocal: result.window?.endLocal ?? null,
      timeZone: result.window?.timeZone ?? business.timeZone,
      kind: result.kind,
      status: "planned",
      notes: input.notes?.trim() ?? "",
      revision: 1,
    };
    store.planItems.push(item);
    return toPlanItem(store, item);
  });
}

export function patchPlanItem(actor: Actor | null, id: string, input: { revision: number; status?: "planned" | "done"; notes?: string; date?: string; acknowledgeConditions?: boolean }): PlanItemDto & { warning: string | null } {
  const current = requireActor(actor);
  const business = requireBusiness(current);
  return updateStore((store) => {
    const item = store.planItems.find((entry) => entry.id === id && entry.businessId === business.id);
    if (!item) throw new ApiError(404, "not_found", "That plan item is no longer on your week.");
    if (item.revision !== input.revision) throw new ApiError(409, "stale_write", "This plan changed in another session. Reload it, then save again. Your other notes were kept.");
    const warning: string | null = null;
    if (input.date && input.date !== item.date) {
      const group = store.groups.find((entry) => entry.id === item.groupId);
      if (!group) throw new ApiError(404, "not_found", "That group is no longer available.");
      if (item.kind === "verified") requireEntitled(current);
      const result = addPlanItem({
        group,
        windowId: item.windowId,
        date: input.date,
        asOf: civilToday(ZONE),
        kind: item.kind,
        acknowledgeConditions: input.acknowledgeConditions,
        existing: store.planItems.filter((entry) => entry.businessId === business.id && entry.id !== item.id).map(toPlanDraft),
      });
      if (!result.ok) throw new ApiError(422, result.code, result.message);
      item.date = input.date;
      item.startLocal = result.window?.startLocal ?? null;
      item.endLocal = result.window?.endLocal ?? null;
      item.timeZone = result.window?.timeZone ?? business.timeZone;
    }
    if (input.status) item.status = input.status;
    if (input.notes != null) item.notes = input.notes;
    item.revision += 1;
    return { ...toPlanItem(store, item), warning };
  });
}

export async function assistDraft(actor: Actor | null, input: { prompt: string; date: string; tone: string; groupId?: string; currentBody?: string }) {
  const current = requireActor(actor);
  const business = requireBusiness(current);
  const preview = readStore();
  const group = input.groupId ? preview.groups.find((item) => item.id === input.groupId) : undefined;
  if (input.groupId && !group) throw new ApiError(404, "not_found", "That group is not in this edition.");
  const theme = themeForDate(input.date);
  const window = group ? groupWindows(group).find((item) => item.weekdays.includes(civilWeekday(input.date))) : undefined;
  const prompt = input.prompt.trim();
  const facts = {
    businessName: business.name,
    ownerName: business.ownerName || current.user.name,
    category: business.category,
    city: business.town.trim() || preview.edition.coverage[0] || "Magnolia",
    zip: business.zip,
    about: business.about,
    services: business.services,
    offerings: business.offerings,
    audience: business.audience,
    serviceArea: business.serviceArea,
    hours: business.hours,
    website: business.website,
    phone: business.phone,
    email: business.email,
    contact: business.contact,
    boundaries: business.boundaries,
    tone: input.tone || business.tone,
    themeName: theme.name,
    themePrompt: theme.prompt,
    talkingPoints: [prompt, input.currentBody?.trim() ? `Current post:\n${input.currentBody.trim()}` : ""].filter(Boolean).join("\n\n"),
    groupName: group?.name,
    conditions: window?.conditions ?? group?.ruleSummary,
  };
  if (!process.env.OPENAI_API_KEY?.trim()) {
    throw new ApiError(502, "agent_unavailable", "The post writer is not connected yet. Add an OpenAI key, then try again.");
  }
  try {
    const written = await assistPost(facts, prompt, input.currentBody);
    if (written.writer !== "agent") {
      throw new ApiError(502, "agent_unavailable", written.reminders.at(-1) || "The post writer could not build that post. Try again.");
    }
    return { title: written.title, body: written.body };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (isAgentAuthError(error)) throw new ApiError(502, "agent_unavailable", "The writing agent rejected the API key. Check OPENAI_API_KEY and try again.");
    throw error;
  }
}

export async function generateDraft(actor: Actor | null, input: { date: string; talkingPoints: string; tone: string; groupId?: string; planItemId?: string }) {
  const current = requireActor(actor);
  const business = requireBusiness(current);
  const preview = readStore();
  const group = input.groupId ? preview.groups.find((item) => item.id === input.groupId) : undefined;
  if (input.groupId && !group) throw new ApiError(404, "not_found", "That group is not in this edition.");
  const join = group ? joinForGroup(preview, current, group.id) : null;
  const following = Boolean(group && join);
  if (group && !following && !current.entitled && group.submittedBy !== current.user.id) requireEntitled(current);
  if (group && !groupAvailableOnDate(group, input.date, join?.schedule)) {
    throw new ApiError(422, "no_posting_day", "That group does not have posting available on this day.");
  }
  const theme = themeForDate(input.date);
  const window = group ? groupWindows(group).find((item) => item.weekdays.includes(civilWeekday(input.date))) : undefined;
  const facts = {
    businessName: business.name,
    ownerName: business.ownerName || current.user.name,
    category: business.category,
    city: business.town.trim() || preview.edition.coverage[0] || "Magnolia",
    zip: business.zip,
    about: business.about,
    services: business.services,
    offerings: business.offerings,
    audience: business.audience,
    serviceArea: business.serviceArea,
    hours: business.hours,
    website: business.website,
    phone: business.phone,
    email: business.email,
    contact: business.contact,
    boundaries: business.boundaries,
    tone: input.tone || business.tone,
    themeName: theme.name,
    themePrompt: theme.prompt,
    talkingPoints: input.talkingPoints,
    groupName: group?.name,
    conditions: window?.conditions ?? group?.ruleSummary,
  };
  const ownWords = cleanPostBody(input.talkingPoints);
  let written;
  if (ownWords) {
    written = {
      title: `${theme.name} · ${business.name}`,
      body: ownWords,
      reminders: composeDraft(facts).reminders,
      writer: "template" as const,
    };
  } else {
    try {
      written = await writePost(facts, composeDraft(facts));
    } catch (error) {
      if (isAgentAuthError(error)) throw new ApiError(502, "agent_unavailable", "The writing agent rejected the API key. Check OPENAI_API_KEY and try again.");
      throw error;
    }
  }
  let moderation = null;
  if (group) {
    try {
      moderation = await moderatePost({
        body: written.body,
        groupName: group.name,
        promotionStatus: group.promotionStatus,
        ruleSummary: group.ruleSummary,
        conditions: facts.conditions,
        postingLabel: postingLabel(group, join?.schedule),
        date: input.date,
      });
    } catch (error) {
      if (isAgentAuthError(error)) throw new ApiError(502, "agent_unavailable", "The writing agent rejected the API key. Check OPENAI_API_KEY and try again.");
      throw error;
    }
  }
  return updateStore((store) => {
    const createdAt = new Date().toISOString();
    const draft: Draft = {
      id: randomUUID(),
      businessId: business.id,
      planItemId: input.planItemId ?? null,
      groupId: group?.id ?? null,
      date: input.date,
      title: written.title,
      body: written.body,
      reminders: written.reminders,
      revision: 1,
      createdAt,
      updatedAt: createdAt,
      moderation,
    };
    store.drafts.push(draft);
    return { id: draft.id, title: draft.title, body: draft.body, reminders: draft.reminders, revision: draft.revision, groupUrl: group?.url ?? null, groupName: group?.name ?? null, date: draft.date, writer: written.writer, moderation };
  });
}

function draftDate(store: ReturnType<typeof readStore>, draft: Draft) {
  if (draft.date) return draft.date;
  const plan = draft.planItemId ? store.planItems.find((entry) => entry.id === draft.planItemId) : null;
  if (plan?.date) return plan.date;
  return typeof draft.createdAt === "string" ? draft.createdAt.slice(0, 10) : "";
}

function draftDto(store: ReturnType<typeof readStore>, draft: Draft, version: number) {
  const group = draft.groupId ? store.groups.find((item) => item.id === draft.groupId) : null;
  const createdAt = typeof draft.createdAt === "string" ? draft.createdAt : "";
  return {
    id: draft.id,
    title: draft.title,
    body: typeof draft.body === "string" ? draft.body : "",
    reminders: Array.isArray(draft.reminders) ? draft.reminders : [],
    revision: draft.revision,
    groupId: draft.groupId,
    groupUrl: group?.url ?? null,
    groupName: group?.name ?? null,
    date: draftDate(store, draft),
    version,
    imageUrl: draft.imageFile ? `/draft-images/${draft.id}` : null,
    createdAt,
    updatedAt: draft.updatedAt || createdAt,
    rules: group ? draftGroupRules(store, group, draftDate(store, draft)) : null,
    moderation: draft.moderation ?? null,
  };
}

export function latestDraft(actor: Actor | null, date?: string) {
  const current = requireActor(actor);
  requireBusiness(current);
  const store = readStore();
  const drafts = store.drafts.filter((item) => ownsDraft(store, current, item)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const draft = drafts.find((item) => !date || draftDate(store, item) === date);
  if (!draft) return null;
  return draftDto(store, draft, 1);
}

export function listDraftsForDate(actor: Actor | null, date: string) {
  const current = requireActor(actor);
  requireBusiness(current);
  const store = readStore();
  const drafts = store.drafts
    .filter((item) => ownsDraft(store, current, item) && draftDate(store, item) === date)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return { items: drafts.map((draft, index) => draftDto(store, draft, index + 1)) };
}

export function listAllDrafts(actor: Actor | null) {
  const current = requireActor(actor);
  requireBusiness(current);
  const store = readStore();
  const drafts = store.drafts
    .filter((item) => ownsDraft(store, current, item))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || draftDate(store, b).localeCompare(draftDate(store, a)));
  return { items: drafts.map((draft, index) => draftDto(store, draft, index + 1)) };
}

export async function patchDraft(actor: Actor | null, id: string, input: { body: string; revision: number }) {
  const current = requireActor(actor);
  requireBusiness(current);
  const preview = readStore();
  const existing = preview.drafts.find((item) => item.id === id && ownsDraft(preview, current, item));
  if (!existing) throw new ApiError(404, "not_found", "That draft is not on this account.");
  if (existing.revision !== input.revision) throw new ApiError(409, "stale_write", "This draft changed elsewhere. Reload before saving so you do not overwrite it.");
  const moderation = await moderateExistingDraft(preview, existing, input.body);
  return updateStore((store) => {
    const draft = store.drafts.find((item) => item.id === id && ownsDraft(store, current, item));
    if (!draft) throw new ApiError(404, "not_found", "That draft is not on this account.");
    if (draft.revision !== input.revision) throw new ApiError(409, "stale_write", "This draft changed elsewhere. Reload before saving so you do not overwrite it.");
    draft.body = input.body;
    draft.revision += 1;
    draft.updatedAt = new Date().toISOString();
    draft.moderation = moderation;
    return { id: draft.id, body: draft.body, revision: draft.revision, updatedAt: draft.updatedAt, moderation };
  });
}

export async function moderateDraft(actor: Actor | null, id: string) {
  const current = requireActor(actor);
  requireBusiness(current);
  const preview = readStore();
  const existing = preview.drafts.find((item) => item.id === id && ownsDraft(preview, current, item));
  if (!existing) throw new ApiError(404, "not_found", "That draft is not on this account.");
  const moderation = await moderateExistingDraft(preview, existing, existing.body);
  return updateStore((store) => {
    const draft = store.drafts.find((item) => item.id === id && ownsDraft(store, current, item));
    if (!draft) throw new ApiError(404, "not_found", "That draft is not on this account.");
    draft.moderation = moderation;
    return { id: draft.id, moderation };
  });
}

async function moderateExistingDraft(store: Store, draft: Draft, body: string) {
  const group = draft.groupId ? store.groups.find((item) => item.id === draft.groupId) : null;
  if (!group) return null;
  try {
    return await moderatePost({
      body,
      groupName: group.name,
      promotionStatus: group.promotionStatus,
      ruleSummary: group.ruleSummary,
      conditions: draftGroupRules(store, group, draftDate(store, draft)).conditions,
      postingLabel: postingLabel(group, store.favorites.find((item) => item.businessId === draft.businessId && item.groupId === group.id)?.schedule),
      date: draftDate(store, draft),
    });
  } catch (error) {
    if (isAgentAuthError(error)) throw new ApiError(502, "agent_unavailable", "The writing agent rejected the API key. Check OPENAI_API_KEY and try again.");
    throw error;
  }
}

function requireOwnedDraft(actor: Actor | null, id: string) {
  const current = requireActor(actor);
  requireBusiness(current);
  const store = readStore();
  const draft = store.drafts.find((item) => item.id === id && ownsDraft(store, current, item));
  if (!draft) throw new ApiError(404, "not_found", "That draft is not on this account.");
  return { actor: current, draft };
}

export async function startOwnedDraftImageUpload(actor: Actor | null, id: string, bytes: number) {
  requireOwnedDraft(actor, id);
  const { startDraftImageUpload } = await import("./draft-image-uploads");
  return startDraftImageUpload(id, bytes);
}

export async function saveOwnedDraftImageChunk(actor: Actor | null, id: string, uploadId: string, index: number, data: string) {
  requireOwnedDraft(actor, id);
  const { saveDraftImageChunk } = await import("./draft-image-uploads");
  return saveDraftImageChunk(id, uploadId, index, data);
}

export async function finishOwnedDraftImageUpload(actor: Actor | null, id: string, uploadId: string) {
  requireOwnedDraft(actor, id);
  const { finishDraftImageUpload } = await import("./draft-image-uploads");
  const bytes = await finishDraftImageUpload(id, uploadId);
  return saveDraftImage(actor, id, { bytes });
}

export async function saveDraftImage(actor: Actor | null, id: string, input: { bytes?: Buffer; image?: string }) {
  const current = requireActor(actor);
  requireBusiness(current);
  const store = readStore();
  const draft = store.drafts.find((item) => item.id === id && ownsDraft(store, current, item));
  if (!draft) throw new ApiError(404, "not_found", "That draft is not on this account.");
  const bytes = input.bytes ?? (input.image ? draftImageFromDataUrl(input.image) : null);
  if (!bytes || bytes.length > MAX_DRAFT_IMAGE_BYTES) throw new ApiError(422, "invalid_image", "Choose a JPG, PNG, WEBP, GIF, or AVIF image under 24 MB.");
  const ext = await saveDraftImageFile(id, bytes);
  if (!ext) throw new ApiError(422, "invalid_image", "Choose a JPG, PNG, WEBP, GIF, or AVIF image under 24 MB.");
  return updateStore((next) => {
    const saved = next.drafts.find((item) => item.id === id && ownsDraft(next, current, item));
    if (!saved) throw new ApiError(404, "not_found", "That draft is not on this account.");
    saved.imageFile = ext;
    saved.updatedAt = new Date().toISOString();
    const versions = next.drafts
      .filter((item) => ownsDraft(next, current, item) && draftDate(next, item) === draftDate(next, saved))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return draftDto(next, saved, versions.findIndex((item) => item.id === saved.id) + 1);
  });
}

export async function deleteDraft(actor: Actor | null, id: string) {
  const current = requireActor(actor);
  requireBusiness(current);
  const store = readStore();
  const draft = store.drafts.find((item) => item.id === id && ownsDraft(store, current, item));
  if (!draft) throw new ApiError(404, "not_found", "That draft is not on this account.");
  await removeDraftImageFile(id, draft.imageFile);
  return updateStore((next) => {
    const index = next.drafts.findIndex((item) => item.id === id && ownsDraft(next, current, item));
    if (index < 0) throw new ApiError(404, "not_found", "That draft is not on this account.");
    next.drafts.splice(index, 1);
    return { id, deleted: true };
  });
}

export async function clearDraftImage(actor: Actor | null, id: string) {
  const current = requireActor(actor);
  requireBusiness(current);
  const store = readStore();
  const draft = store.drafts.find((item) => item.id === id && ownsDraft(store, current, item));
  if (!draft) throw new ApiError(404, "not_found", "That draft is not on this account.");
  await removeDraftImageFile(id, draft.imageFile);
  return updateStore((next) => {
    const saved = next.drafts.find((item) => item.id === id && ownsDraft(next, current, item));
    if (!saved) throw new ApiError(404, "not_found", "That draft is not on this account.");
    saved.imageFile = null;
    saved.updatedAt = new Date().toISOString();
    const versions = next.drafts
      .filter((item) => ownsDraft(next, current, item) && draftDate(next, item) === draftDate(next, saved))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return draftDto(next, saved, versions.findIndex((item) => item.id === saved.id) + 1);
  });
}

function canJoinGroup(group: { listingStatus: string; submittedBy?: string | null; adminIds?: string[] }, userId: string, staff: boolean) {
  return group.listingStatus === "published" || staff || group.submittedBy === userId || (group.adminIds ?? []).includes(userId);
}

function findJoin(store: Store, businessId: string, groupId: string) {
  return store.favorites.find((item) => item.businessId === businessId && item.groupId === groupId) ?? null;
}

export function setFavorite(actor: Actor | null, groupId: string, favorite: boolean) {
  const current = requireActor(actor);
  const business = requireBusiness(current);
  return updateStore((store) => {
    const group = store.groups.find((item) => item.id === groupId);
    if (!group || !canJoinGroup(group, current.user.id, isStaff(current.user.role))) {
      throw new ApiError(404, "not_found", "That group is not in this edition.");
    }
    const existing = findJoin(store, business.id, groupId);
    store.favorites = store.favorites.filter((item) => !(item.businessId === business.id && item.groupId === groupId));
    if (favorite) store.favorites.push({ businessId: business.id, groupId, schedule: existing?.schedule ?? null });
    return { favorite };
  });
}

export function savePostingSchedule(actor: Actor | null, groupId: string, input: {
  weekdays: number[];
  startLocal?: string | null;
  endLocal?: string | null;
  notes?: string;
}) {
  const current = requireActor(actor);
  const business = requireBusiness(current);
  const schedule = normalizePostingSchedule({
    weekdays: input.weekdays,
    startLocal: input.startLocal ?? null,
    endLocal: input.endLocal ?? null,
    timeZone: business.timeZone,
    notes: input.notes ?? "",
  });
  if (schedule.weekdays.length === 0) throw new ApiError(422, "invalid_input", "Choose at least one day you can post.");
  return updateStore((store) => {
    const group = store.groups.find((item) => item.id === groupId);
    if (!group || !canJoinGroup(group, current.user.id, isStaff(current.user.role))) {
      throw new ApiError(404, "not_found", "That group is not in this edition.");
    }
    store.favorites = store.favorites.filter((item) => !(item.businessId === business.id && item.groupId === groupId));
    store.favorites.push({ businessId: business.id, groupId, schedule });
    return { favorite: true, schedule: toSchedule(schedule) };
  });
}

function followPostingSchedule(group: GroupListing, schedule: PostingSchedule | null | undefined, timeZone: string): PostingSchedule | null {
  if (schedule?.weekdays.length) return schedule;
  const windows = verifiedWindows(group);
  const windowDays = [...new Set(windows.flatMap((window) => window.weekdays))].sort((left, right) => left - right);
  if (windowDays.length) {
    return { weekdays: windowDays, startLocal: null, endLocal: null, timeZone, notes: "" };
  }
  const named = weekdaysFromPostingDays(group.postingDays);
  if (named.length) return { weekdays: named, startLocal: null, endLocal: null, timeZone, notes: "" };
  return null;
}

export function postingReminders(actor: Actor | null, from: string, to: string) {
  const current = requireActor(actor);
  const business = requireBusiness(current);
  const store = readStore();
  const planned = new Set(
    store.planItems
      .filter((item) => item.businessId === business.id && item.status === "planned")
      .map((item) => `${item.groupId}|${item.date}`),
  );
  const items = [];
  for (const join of store.favorites.filter((item) => item.businessId === business.id)) {
    const group = store.groups.find((entry) => entry.id === join.groupId);
    if (!group) continue;
    const schedule = followPostingSchedule(group, join.schedule, business.timeZone);
    if (!schedule) continue;
    const timeLabel = schedule.startLocal || schedule.endLocal ? formatClock(schedule.startLocal, schedule.endLocal) : "";
    for (const date of postingDates(schedule, from, to)) {
      if (planned.has(`${group.id}|${date}`)) continue;
      items.push({
        date,
        kind: "verified" as const,
        status: "planned" as const,
        groupName: group.name,
        timeLabel: timeLabel ? `can take a post, ${timeLabel}` : "can take a post",
        notes: schedule.notes,
        notifyAt: null,
        groupId: group.id,
      });
    }
  }
  items.sort((left, right) => left.date.localeCompare(right.date) || left.groupName.localeCompare(right.groupName));
  return { items };
}

export function createCheckout(actor: Actor | null) {
  const current = requireActor(actor);
  if (sellingMode() === "locked") throw new ApiError(422, "selling_locked", "Live selling is locked until release approvals.");
  return updateStore((store) => {
    const existing = store.entitlements.find((item) => item.userId === current.user.id && item.status === "active");
    if (existing) throw new ApiError(409, "already_owned", "This account already has the founding edition.");
    const order = {
      id: randomUUID(),
      userId: current.user.id,
      offerId: store.offer.id,
      status: "pending" as const,
      mode: "demo" as const,
      amountCents: store.offer.amountCents,
      currency: store.offer.currency,
      createdAt: new Date().toISOString(),
      stripeSessionId: null,
    };
    store.orders.push(order);
    return { order: toOrder(store, order), url: `/checkout/return?order=${order.id}` };
  });
}

export function reconcileOrder(actor: Actor | null, orderId: string): OrderDto {
  const current = requireActor(actor);
  return updateStore((store) => {
    const order = store.orders.find((item) => item.id === orderId && item.userId === current.user.id);
    if (!order) throw new ApiError(404, "not_found", "That order is not on this account.");
    if (order.mode !== "demo") throw new ApiError(422, "stripe_required", "This order has to be confirmed by Stripe, not by the return page.");
    if (order.status === "pending") {
      order.status = "paid";
      const already = store.entitlements.find((item) => item.orderId === order.id);
      if (!already) {
        store.entitlements.push({ id: randomUUID(), userId: current.user.id, editionId: store.edition.id, orderId: order.id, status: "active" });
      }
    }
    return toOrder(store, order);
  });
}

export function refundOrder(actor: Actor | null, orderId: string): OrderDto {
  const current = requireActor(actor);
  return updateStore((store) => {
    const order = store.orders.find((item) => item.id === orderId && item.userId === current.user.id);
    if (!order || order.status !== "paid" || order.mode !== "demo") throw new ApiError(422, "not_refundable", "Only a paid test order can be reset here.");
    order.status = "refunded";
    for (const entitlement of store.entitlements) {
      if (entitlement.orderId === order.id) entitlement.status = "revoked";
    }
    return toOrder(store, order);
  });
}

export function listOrders(actor: Actor | null) {
  const current = requireActor(actor);
  const store = readStore();
  return {
    items: store.orders.filter((item) => item.userId === current.user.id).map((order) => toOrder(store, order)),
    assets: current.entitled ? assetList() : [],
    entitled: current.entitled,
  };
}

function listedGroup(groups: GroupListing[], url: string) {
  const key = url.toLowerCase();
  return groups.find((group) => (facebookGroupUrl(group.url) ?? group.url).toLowerCase() === key) ?? null;
}

function duplicateGroupMessage(group: GroupListing) {
  return group.listingStatus === "published" ? "That group is already in the directory." : "That group is already waiting for review.";
}

export async function previewGroup(actor: Actor | null, rawUrl: string) {
  requireActor(actor);
  const url = facebookGroupUrl(rawUrl);
  if (!url) throw new ApiError(422, "invalid_input", "Paste a facebook.com/groups link.");
  const existing = listedGroup(readStore().groups, url);
  if (existing) {
    return {
      url,
      name: existing.name,
      city: existing.city || null,
      about: null,
      image: null,
      version: PREVIEW_VERSION,
      reach: "group" as const,
      debug: "already listed",
      existing: { id: existing.id, name: existing.name, listingStatus: existing.listingStatus, message: duplicateGroupMessage(existing) },
    };
  }
  const page = await readGroupPage(rawUrl);
  return { ...page, existing: null };
}

type GroupDetailsInput = {
  name?: string;
  city?: string;
  cities?: string[];
  county?: string;
  region?: string;
  zips?: string;
  memberCount?: string;
  category?: string;
  audience?: string;
  promotion?: string;
  postingDays?: string;
  postingFrequency?: string;
  approvalRequired?: string;
  privacy?: string;
  rules?: string;
  notes?: string;
  note?: string;
};

function promotionFrom(value: string | undefined): GroupListing["promotionStatus"] {
  const normalized = (value ?? "").trim().toLowerCase();
  if (normalized === "yes") return "confirmed_allowed";
  if (normalized === "conditional") return "restricted";
  if (normalized === "no") return "not_allowed";
  return "unknown";
}

function applyGroupDetails(group: GroupListing, input: GroupDetailsInput) {
  if (input.name?.trim()) group.name = input.name.trim();
  const towns = normalizeCities(input.city, input.cities);
  if (towns.length) {
    group.cities = towns;
    group.city = towns[0];
  }
  if (input.county != null) group.county = input.county.trim();
  if (input.region != null) group.region = input.region.trim();
  if (input.zips != null) group.zips = input.zips.split(/[,;\s]+/).map((item) => item.trim()).filter((item) => /^\d{5}$/.test(item));
  if (input.memberCount != null && input.memberCount.trim()) {
    const count = Number(input.memberCount);
    if (!Number.isSafeInteger(count) || count < 0) throw new ApiError(422, "invalid_input", "Member count must be a whole number.");
    group.memberCount = count;
  }
  if (input.category != null) group.categories = parseCategories(input.category);
  if (input.audience?.trim()) group.audience = input.audience.trim();
  if (input.promotion) group.promotionStatus = promotionFrom(input.promotion);
  if (input.postingDays != null) group.postingDays = input.postingDays.trim();
  if (input.postingFrequency != null) group.postingFrequency = input.postingFrequency.trim();
  if (input.approvalRequired === "yes" || input.approvalRequired === "no") {
    group.approvalRequired = input.approvalRequired === "yes";
    group.joinAccess = input.approvalRequired === "yes" ? "admin_approval" : "open_request";
  }
  if (input.privacy === "public" || input.privacy === "private" || input.privacy === "unknown") group.privacy = input.privacy;
  const rules = input.rules?.trim() || input.note?.trim();
  if (rules) group.ruleSummary = rules;
  if (input.notes != null) group.internalNotes = input.notes.trim() || group.internalNotes;
}

function groupAdminIds(group: GroupListing) {
  return group.adminIds ?? [];
}

function isGroupAdmin(actor: Actor, group: GroupListing) {
  return group.submittedBy === actor.user.id || groupAdminIds(group).includes(actor.user.id);
}

function canEditGroup(actor: Actor, group: GroupListing) {
  return Boolean(actor.user.id) && (isStaff(actor.user.role) || isGroupAdmin(actor, group));
}

function canManageGroupAdmins(actor: Actor, group: GroupListing) {
  return canEditGroup(actor, group);
}

function canRemoveGroup(actor: Actor, group: GroupListing) {
  return isAdmin(actor.user.role) || isGroupAdmin(actor, group);
}

function groupAdmins(store: Store, group: GroupListing): GroupAdminDto[] {
  const people: GroupAdminDto[] = [];
  const seen = new Set<string>();
  const owner = group.submittedBy ? store.users.find((user) => user.id === group.submittedBy) : null;
  if (owner) {
    people.push({ id: owner.id, name: owner.name, email: owner.email, owner: true });
    seen.add(owner.id);
  }
  for (const id of groupAdminIds(group)) {
    if (seen.has(id)) continue;
    const user = store.users.find((item) => item.id === id);
    if (!user) continue;
    people.push({ id: user.id, name: user.name, email: user.email, owner: false });
    seen.add(id);
  }
  return people;
}

export async function submitGroup(actor: Actor | null, input: { name: string; url: string; city: string; cities?: string[]; note: string; image: string } & GroupDetailsInput) {
  const current = requireActor(actor);
  const url = facebookGroupUrl(input.url);
  if (!url) throw new ApiError(422, "invalid_input", "Paste a facebook.com/groups link.");
  const id = `grp_${randomUUID()}`;
  const coverFile = input.image ? await saveGroupCover(id, input.image) : null;
  try {
    return updateStore((store) => {
    const duplicate = listedGroup(store.groups, url);
    if (duplicate) throw new ApiError(409, "already_listed", duplicateGroupMessage(duplicate));
    const group: GroupListing = {
      id,
      name: input.name.trim(),
      url,
      city: normalizeCities(input.city, input.cities)[0] ?? input.city.trim(),
      cities: normalizeCities(input.city, input.cities),
      county: "",
      zips: [],
      locality: "unknown",
      distanceMiles: null,
      distanceMethod: "Not measured. Member submission.",
      memberCount: null,
      countCheckedOn: null,
      countProvenance: null,
      privacy: "unknown",
      joinAccess: "unknown",
      promotionStatus: "unknown",
      ruleSummary: input.rules?.trim() || input.note.trim() || "Submitted by a member. Promo rules have not been checked.",
      categories: [],
      audience: "local_community",
      region: "",
      postingDays: "",
      postingFrequency: "",
      approvalRequired: null,
      nextReviewDate: null,
      verificationStatus: "",
      evidenceDate: null,
      confidence: "low",
      windows: [],
      listingStatus: "review",
      stale: false,
      correction: null,
      evidenceSummary: "Member submission. Not researched, and not a verified posting slot.",
      internalNotes: `Submitted by ${current.user.email}.`,
      ambiguousRecurrence: null,
      fixture: false,
      submittedBy: current.user.id,
      coverFile,
    };
    applyGroupDetails(group, input);
    store.groups.push(group);
    store.history.push({ id: randomUUID(), groupId: group.id, at: civilToday(ZONE), text: "Submitted by a member. Not verified." });
    return { id: group.id, name: group.name };
    });
  } catch (error) {
    if (coverFile) await removeGroupCover(id, coverFile);
    throw error;
  }
}

export async function captureGroup(actor: Actor | null, input: {
  url: string;
  name: string;
  city?: string;
  cities?: string[];
  about?: string;
  rules?: string;
  notes?: string;
  memberCount?: string;
  privacy?: string;
  image?: string;
}) {
  const current = requireActor(actor);
  requirePublisher(current);
  const url = facebookGroupUrl(input.url);
  if (!url) throw new ApiError(422, "invalid_input", "Open a facebook.com/groups page.");
  const name = input.name.trim();
  if (name.length < 2) throw new ApiError(422, "invalid_input", "Enter the group name.");
  const towns = normalizeCities(input.city, input.cities);
  const existing = listedGroup(readStore().groups, url);
  const today = civilToday(ZONE);
  const rules = input.rules?.trim() || input.about?.trim() || "";
  const notes = [
    input.notes?.trim(),
    input.about?.trim() && input.about.trim() !== rules ? `About: ${input.about.trim()}` : "",
    `Captured from the Facebook group page by ${current.user.email}.`,
  ].filter(Boolean).join(" ");
  if (existing) {
    const coverFile = input.image && !existing.coverFile ? await saveGroupCover(existing.id, input.image) : existing.coverFile ?? null;
    return updateStore((store) => {
      const group = store.groups.find((item) => item.id === existing.id);
      if (!group) throw new ApiError(404, "not_found", "That group no longer exists.");
      group.name = name;
      if (towns.length) {
        group.cities = towns;
        group.city = towns[0] ?? group.city;
      }
      if (input.memberCount?.trim()) {
        const count = Number(input.memberCount);
        if (!Number.isSafeInteger(count) || count < 0) throw new ApiError(422, "invalid_input", "Member count must be a whole number.");
        group.memberCount = count;
        group.countCheckedOn = today;
        group.countProvenance = "live";
      }
      if (input.privacy === "public" || input.privacy === "private" || input.privacy === "unknown") group.privacy = input.privacy;
      if (rules) group.ruleSummary = rules;
      group.internalNotes = notes.slice(0, 1000);
      if (coverFile) group.coverFile = coverFile;
      store.history.push({ id: randomUUID(), groupId: group.id, at: today, text: "Captured from the Facebook group page by " + current.user.email + ". Not verified." });
      return { id: group.id, name: group.name, created: false, listingStatus: group.listingStatus };
    });
  }
  if (!towns.length) throw new ApiError(422, "invalid_input", "Enter at least one town.");
  const id = `grp_${randomUUID()}`;
  const coverFile = input.image ? await saveGroupCover(id, input.image) : null;
  try {
    return updateStore((store) => {
      const duplicate = listedGroup(store.groups, url);
      if (duplicate) throw new ApiError(409, "already_listed", duplicateGroupMessage(duplicate));
      const group: GroupListing = {
        id,
        name,
        url,
        city: towns[0] ?? "",
        cities: towns,
        county: "",
        zips: [],
        locality: "unknown",
        distanceMiles: null,
        distanceMethod: "Not measured. Admin capture.",
        memberCount: null,
        countCheckedOn: null,
        countProvenance: null,
        privacy: "unknown",
        joinAccess: "unknown",
        promotionStatus: "unknown",
        ruleSummary: rules || "Captured from the Facebook group page. Promo rules have not been checked.",
        categories: [],
        audience: "local_community",
        region: "",
        postingDays: "",
        postingFrequency: "",
        approvalRequired: null,
        nextReviewDate: null,
        verificationStatus: "",
        evidenceDate: null,
        confidence: "low",
        windows: [],
        listingStatus: "research",
        stale: false,
        correction: null,
        evidenceSummary: "Admin capture from the Facebook group page. Not researched, and not a verified posting slot.",
        internalNotes: notes.slice(0, 1000),
        ambiguousRecurrence: null,
        fixture: false,
        submittedBy: null,
        coverFile,
      };
      applyGroupDetails(group, {
        memberCount: input.memberCount,
        privacy: input.privacy,
        rules,
        notes: group.internalNotes,
      });
      if (group.memberCount != null) {
        group.countCheckedOn = today;
        group.countProvenance = "live";
      }
      store.groups.push(group);
      store.history.push({ id: randomUUID(), groupId: group.id, at: today, text: "Captured from the Facebook group page by " + current.user.email + ". Not verified." });
      return { id: group.id, name: group.name, created: true, listingStatus: group.listingStatus };
    });
  } catch (error) {
    if (coverFile) await removeGroupCover(id, coverFile);
    throw error;
  }
}

export function importGroupCsv(actor: Actor | null, input: { csv: string; commit: boolean }) {
  const current = requireActor(actor);
  const parsed = parseGroupCsv(input.csv);
  const preview = csvPreviewAgainstDirectory(parsed);
  if (!input.commit) return { preview, committed: false };
  const staff = isStaff(current.user.role);
  return updateStore((store) => {
    let inserted = 0;
    let existing = 0;
    for (const row of parsed.accepted) {
      const duplicate = listedGroup(store.groups, row.url);
      if (duplicate) {
        existing += 1;
        continue;
      }
      const group: GroupListing = {
        id: `grp_${randomUUID()}`,
        name: row.name.trim(),
        url: row.url,
        city: normalizeCities(row.city)[0] ?? row.city.trim(),
        cities: normalizeCities(row.city),
        county: "",
        zips: [],
        locality: "unknown",
        distanceMiles: null,
        distanceMethod: staff ? "Not measured. CSV import." : "Not measured. Member submission.",
        memberCount: null,
        countCheckedOn: null,
        countProvenance: null,
        privacy: "unknown",
        joinAccess: "unknown",
        promotionStatus: "unknown",
        ruleSummary: row.rules.trim() || "Imported from a CSV. Promo rules have not been checked.",
        categories: [],
        audience: "local_community",
        region: "",
        postingDays: "",
        postingFrequency: "",
        approvalRequired: null,
        nextReviewDate: null,
        verificationStatus: "",
        evidenceDate: null,
        confidence: "low",
        windows: [],
        listingStatus: staff ? "published" : "review",
        stale: false,
        correction: null,
        evidenceSummary: staff
          ? "CSV import. Listed for the directory, and not a verified posting slot."
          : "Member CSV submission. Not researched, and not a verified posting slot.",
        internalNotes: `Imported from a CSV by ${current.user.email}.`,
        ambiguousRecurrence: null,
        fixture: false,
        submittedBy: staff ? null : current.user.id,
        coverFile: null,
      };
      applyGroupDetails(group, row);
      store.groups.push(group);
      store.history.push({
        id: randomUUID(),
        groupId: group.id,
        at: civilToday(ZONE),
        text: staff ? "Imported from a CSV. Not verified." : "Submitted from a CSV. Not verified.",
      });
      inserted += 1;
    }
    return { preview, committed: true, inserted, existing };
  });
}

function csvPreviewAgainstDirectory(parsed: ReturnType<typeof parseGroupCsv>) {
  const groups = readStore().groups;
  const issues = [...parsed.preview.issues];
  let accepted = 0;
  for (const row of parsed.accepted) {
    const duplicate = listedGroup(groups, row.url);
    if (duplicate) {
      issues.push({ row: row.rowNumber, message: duplicateGroupMessage(duplicate) });
      continue;
    }
    accepted += 1;
  }
  return { total: parsed.preview.total, accepted, issues };
}

export function updateGroupDetails(actor: Actor | null, groupId: string, input: GroupDetailsInput & { name: string; city: string; cities?: string[] }) {
  const current = requireActor(actor);
  return updateStore((store) => {
    const group = store.groups.find((item) => item.id === groupId);
    if (!group) throw new ApiError(404, "not_found", "That group is not in this edition.");
    if (!canEditGroup(current, group)) throw new ApiError(403, "forbidden", "You can edit a group you added, or ask a publisher to update this listing.");
    applyGroupDetails(group, input);
    store.history.push({ id: randomUUID(), groupId: group.id, at: civilToday(ZONE), text: "Group details updated by " + current.user.email + "." });
    const canManageAdmins = canManageGroupAdmins(current, group);
    return {
      ...toGroup(store, group, current.business?.id ?? null, false, current),
      history: store.history.filter((item) => item.groupId === group.id).map((item) => ({ id: item.id, at: item.at, text: item.text })),
      members: groupMembers(store, group.id, current.business?.id ?? null),
      canManageAdmins,
      admins: canManageAdmins ? groupAdmins(store, group) : [],
    };
  });
}

export function submitCorrection(actor: Actor | null, groupId: string, message: string) {
  const current = requireActor(actor);
  return updateStore((store) => {
    if (!store.groups.some((group) => group.id === groupId)) throw new ApiError(404, "not_found", "That group is not in this edition.");
    const correction = { id: randomUUID(), groupId, userId: current.user.id, message: message.trim(), createdAt: new Date().toISOString(), status: "open" as const };
    store.corrections.push(correction);
    return { id: correction.id };
  });
}

export function adminQueue(actor: Actor | null) {
  const current = requireActor(actor);
  requirePublisher(current);
  const store = readStore();
  const queue = store.groups.filter((group) => {
    if (group.submittedBy && group.listingStatus === "review" && !group.fixture) return false;
    return group.listingStatus !== "published" || group.stale || group.promotionStatus === "unknown" || group.ambiguousRecurrence;
  });
  const pending = memberWaiting(store);
  return {
    edition: { name: store.edition.name, version: store.edition.version, status: store.edition.status },
    pending: pending.map(waitingCard),
    queue: queue.map((group) => ({
      id: group.id,
      name: group.name,
      city: locationLabel(group),
      reason: group.submittedBy
        ? "Member submission, not verified"
        : group.ambiguousRecurrence
          ? `Ambiguous recurrence: ${group.ambiguousRecurrence}`
          : group.stale
          ? "Stale rule"
          : group.memberCount != null && group.memberCount < 1000
            ? "Under 1,000 members"
            : group.countProvenance === "estimate"
              ? "Estimated count"
              : group.promotionStatus === "unknown"
                ? "Promotion status unknown"
                : group.listingStatus,
    })),
    records: store.groups.map((group) => ({ id: group.id, name: group.name, city: locationLabel(group) })),
    corrections: store.corrections.filter((item) => item.status === "open").map((item) => ({ ...item, groupName: store.groups.find((group) => group.id === item.groupId)?.name ?? "Saved group" })),
    history: store.history.filter((item) => item.groupId == null),
  };
}

export function getPublisherGroup(actor: Actor | null, id: string) {
  const current = requireActor(actor);
  requirePublisher(current);
  const group = readStore().groups.find((item) => item.id === id);
  if (!group) throw new ApiError(404, "not_found", "That group no longer exists.");
  return { group, fingerprint: sha256(Buffer.from(JSON.stringify(group))) };
}

export function savePublisherGroup(actor: Actor | null, id: string, input: GroupVerificationInput) {
  const current = requireActor(actor);
  requirePublisher(current);
  return updateStore((store) => {
    const index = store.groups.findIndex((item) => item.id === id);
    const previous = store.groups[index];
    if (!previous) throw new ApiError(404, "not_found", "That group no longer exists.");
    if (sha256(Buffer.from(JSON.stringify(previous))) !== input.fingerprint) {
      throw new ApiError(409, "stale_write", "Another publisher changed this group. Reload the current record before saving.");
    }
    const url = facebookGroupUrl(input.group.url);
    if (!url) throw new ApiError(422, "invalid_group_url", "Use the group's direct Facebook link.");
    if (store.groups.some((item) => item.id !== id && item.url.toLowerCase().replace(/\/$/, "") === url.toLowerCase().replace(/\/$/, ""))) {
      throw new ApiError(422, "duplicate_group", "That Facebook group already has a directory record.");
    }
    const today = civilToday(ZONE);
    if ((input.group.countCheckedOn && input.group.countCheckedOn > today) || (input.group.evidenceDate && input.group.evidenceDate > today)) {
      throw new ApiError(422, "future_evidence", "Verification dates cannot be in the future.");
    }
    const group: GroupListing = {
      ...previous,
      ...input.group,
      url,
      categories: [...new Set(input.group.categories)],
      windows: input.group.windows.map((window) => ({ ...window, weekdays: [...new Set(window.weekdays)] })),
      stale: false,
      ambiguousRecurrence: null,
      sourceFields: { ...previous.sourceFields, "evidence source type": input.sourceType, "evidence source url": input.sourceUrl },
    };
    const towns = normalizeCities(group.city, previous.cities?.length ? [group.city, ...previous.cities] : undefined);
    group.cities = towns;
    group.city = towns[0] ?? group.city;
    if (new Set(group.windows.map((window) => window.id)).size !== group.windows.length || verifiedWindows(group).length !== group.windows.length) {
      throw new ApiError(422, "invalid_windows", "Check each posting window's days, time range, timezone and frequency.");
    }
    if (group.listingStatus === "published") {
      const qualification = assessDirectoryQualification(group, today);
      if (!qualification.ok) throw new ApiError(422, qualification.code, qualification.message);
      if (group.promotionStatus !== "unknown") {
        if (!group.evidenceDate || !group.evidenceSummary.trim() || !input.sourceType || (!input.sourceUrl && input.sourceType !== "screenshot")) {
          throw new ApiError(422, "missing_evidence", "Record the rule evidence, date checked, and its source before publishing this promotion status.");
        }
      }
      if (group.promotionStatus === "confirmed_allowed" || group.promotionStatus === "restricted") {
        const eligibility = assessEligibility(group, today, { acknowledgeConditions: true });
        if (!eligibility.ok) throw new ApiError(422, eligibility.code, eligibility.message);
      }
    }
    const before = structuredClone(previous);
    store.groups[index] = group;
    store.verificationLog ??= [];
    store.verificationLog.push({ id: randomUUID(), groupId: id, checkedAt: new Date().toISOString(), verifierId: current.user.id, sourceType: input.sourceType, sourceUrl: input.sourceUrl, before, after: structuredClone(group) });
    store.history.push({ id: randomUUID(), groupId: id, at: today, text: "Reviewed by " + current.user.email + ": " + group.promotionStatus + "; " + group.listingStatus + ". " + group.evidenceSummary });
    return { group, fingerprint: sha256(Buffer.from(JSON.stringify(group))) };
  });
}

export function resolveCorrection(actor: Actor | null, id: string, note: string) {
  const current = requireActor(actor);
  requirePublisher(current);
  return updateStore((store) => {
    const correction = store.corrections.find((item) => item.id === id);
    if (!correction) throw new ApiError(404, "not_found", "That correction no longer exists.");
    if (correction.status === "reviewed") return { id, status: correction.status };
    correction.status = "reviewed";
    store.history.push({ id: randomUUID(), groupId: correction.groupId, at: civilToday(ZONE), text: "Correction reviewed by " + current.user.email + ": " + note.trim() });
    return { id, status: correction.status };
  });
}

function memberSubmission(store: Store, groupId: string) {
  const group = store.groups.find((item) => item.id === groupId);
  if (!group || !group.submittedBy || group.fixture || group.listingStatus !== "review") {
    throw new ApiError(404, "not_found", "That group is not waiting for approval.");
  }
  return group;
}

export function approveGroup(actor: Actor | null, groupId: string) {
  const current = requireActor(actor);
  requireAdmin(current);
  return updateStore((store) => {
    const group = memberSubmission(store, groupId);
    group.listingStatus = "published";
    group.evidenceSummary = "Approved by an admin. Rules have not been verified, so this is not a verified posting slot.";
    store.history.push({
      id: randomUUID(),
      groupId: group.id,
      at: civilToday(ZONE),
      text: `Approved by ${current.user.email}. Listed in the directory. Not a verified posting slot.`,
    });
    return { id: group.id, name: group.name, listingStatus: group.listingStatus };
  });
}

function dropGroupRecords(store: Store, groupId: string) {
  const planIds = new Set(store.planItems.filter((item) => item.groupId === groupId).map((item) => item.id));
  store.groups = store.groups.filter((item) => item.id !== groupId);
  store.favorites = store.favorites.filter((item) => item.groupId !== groupId);
  store.planItems = store.planItems.filter((item) => item.groupId !== groupId);
  store.corrections = store.corrections.filter((item) => item.groupId !== groupId);
  store.history = store.history.filter((item) => item.groupId !== groupId);
  if (store.verificationLog) store.verificationLog = store.verificationLog.filter((item) => item.groupId !== groupId);
  for (const draft of store.drafts) {
    if (draft.groupId === groupId) draft.groupId = null;
    if (draft.planItemId && planIds.has(draft.planItemId)) draft.planItemId = null;
  }
}

export function declineGroup(actor: Actor | null, groupId: string) {
  const current = requireActor(actor);
  requireAdmin(current);
  return updateStore((store) => {
    const group = memberSubmission(store, groupId);
    if (group.coverFile) void removeGroupCover(group.id, group.coverFile);
    dropGroupRecords(store, group.id);
    store.history.push({
      id: randomUUID(),
      groupId: null,
      at: civilToday(ZONE),
      text: `${group.name} was declined by ${current.user.email}.`,
    });
    return { id: group.id, name: group.name };
  });
}

export async function addGroupAdmin(actor: Actor | null, groupId: string, email: string) {
  const current = requireActor(actor);
  const needle = email.trim().toLowerCase();
  const record = hasDatabase()
    ? await findUserByEmail(needle)
    : readStore().users.find((user) => user.email.toLowerCase() === needle) ?? null;
  if (!record) throw new ApiError(404, "not_found", "No Posternia account uses that email.");
  return updateStore((store) => {
    const group = store.groups.find((item) => item.id === groupId);
    if (!group) throw new ApiError(404, "not_found", "That group is not in this edition.");
    if (!canManageGroupAdmins(current, group)) throw new ApiError(403, "forbidden", "Only a group admin can add another admin.");
    if (group.submittedBy === record.id || groupAdminIds(group).includes(record.id)) {
      throw new ApiError(409, "already_admin", `${record.name} is already an admin of this group.`);
    }
    if (!store.users.some((user) => user.id === record.id)) {
      store.users.push({ id: record.id, name: record.name, email: record.email, role: record.role, passwordHash: null });
    }
    group.adminIds = [...groupAdminIds(group), record.id];
    store.history.push({
      id: randomUUID(),
      groupId: group.id,
      at: civilToday(ZONE),
      text: `${record.name} was added as a group admin by ${current.user.email}.`,
    });
    return { admins: groupAdmins(store, group) };
  });
}

export function removeGroupAdmin(actor: Actor | null, groupId: string, userId: string) {
  const current = requireActor(actor);
  return updateStore((store) => {
    const group = store.groups.find((item) => item.id === groupId);
    if (!group) throw new ApiError(404, "not_found", "That group is not in this edition.");
    if (!canManageGroupAdmins(current, group)) throw new ApiError(403, "forbidden", "Only a group admin can remove another admin.");
    if (group.submittedBy === userId) throw new ApiError(422, "invalid_input", "The person who added this group stays an admin.");
    if (!groupAdminIds(group).includes(userId)) throw new ApiError(404, "not_found", "That person is not an admin of this group.");
    const removed = store.users.find((user) => user.id === userId);
    group.adminIds = groupAdminIds(group).filter((id) => id !== userId);
    store.history.push({
      id: randomUUID(),
      groupId: group.id,
      at: civilToday(ZONE),
      text: `${removed?.name ?? "A group admin"} was removed as a group admin by ${current.user.email}.`,
    });
    return { admins: groupAdmins(store, group) };
  });
}

export async function removeGroup(actor: Actor | null, groupId: string) {
  const current = requireActor(actor);
  const removed = updateStore((store) => {
    const group = store.groups.find((item) => item.id === groupId);
    if (!group) throw new ApiError(404, "not_found", "That group is not in this edition.");
    if (!canRemoveGroup(current, group)) throw new ApiError(403, "forbidden", "An admin of this group has to remove it.");
    dropGroupRecords(store, group.id);
    store.history.push({
      id: randomUUID(),
      groupId: null,
      at: civilToday(ZONE),
      text: `${group.name} was removed by ${current.user.email}.`,
    });
    return { id: group.id, name: group.name, coverFile: group.coverFile ?? null };
  });
  await removeGroupCover(removed.id, removed.coverFile);
  return { id: removed.id, name: removed.name };
}

export async function listStaff(actor: Actor | null) {
  const current = requireActor(actor);
  requireSuperAdmin(current);
  if (hasDatabase()) return { people: await listAllUsers() };
  const people = readStore().users
    .map((user) => ({ id: user.id, email: user.email, name: user.name, role: user.role }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email));
  return { people };
}

export async function grantAdmin(actor: Actor | null, userIds: string[]) {
  const current = requireActor(actor);
  requireSuperAdmin(current);
  const ids = [...new Set(userIds.map((id) => id.trim()).filter(Boolean))];
  if (!ids.length) throw new ApiError(422, "invalid_input", "Select at least one account.");
  const records: User[] = [];
  for (const id of ids) {
    if (id === current.user.id) throw new ApiError(422, "invalid_input", "Your super admin role stays on this account.");
    const record = hasDatabase() ? await findUserById(id) : readStore().users.find((user) => user.id === id) ?? null;
    if (!record) throw new ApiError(404, "not_found", "One of those accounts is no longer here. Refresh and try again.");
    if (record.role === "admin" || record.role === "super_admin") throw new ApiError(409, "already_admin", `${record.name} is already an admin.`);
    records.push(record);
  }
  if (hasDatabase()) {
    for (const record of records) await updateUserRole(record.id, "admin");
  }
  updateStore((store) => {
    for (const record of records) {
      const row = store.users.find((user) => user.id === record.id) ?? store.users.find((user) => user.email === record.email);
      if (row) row.role = "admin";
      else store.users.push({ id: record.id, name: record.name, email: record.email, role: "admin", passwordHash: null });
    }
  });
  return { added: records.map((record) => ({ id: record.id, name: record.name, email: record.email, role: "admin" as const })) };
}

export async function revokeAdmin(actor: Actor | null, userId: string) {
  const current = requireActor(actor);
  requireSuperAdmin(current);
  if (userId === current.user.id) throw new ApiError(422, "invalid_input", "Your super admin role stays on this account.");
  const record = hasDatabase()
    ? (await listUsersWithRoles(["admin", "super_admin"])).find((user) => user.id === userId) ?? null
    : readStore().users.find((user) => user.id === userId) ?? null;
  if (!record || record.role !== "admin") throw new ApiError(404, "not_found", "That person is not an admin.");
  if (hasDatabase()) await updateUserRole(record.id, "buyer");
  updateStore((store) => {
    const row = store.users.find((user) => user.id === record.id);
    if (row) row.role = "buyer";
  });
  return { id: record.id, email: record.email, role: "buyer" as const };
}

export async function commitImport(actor: Actor | null, input: { bytes: Uint8Array; filename: string; commit: boolean; previewHash?: string }) {
  const current = requireActor(actor);
  requirePublisher(current);
  const { groups, preview } = await parseGroupWorkbook(input.bytes);
  const previewHash = sha256(input.bytes);
  if (!input.commit) return { preview, previewHash, committed: false };
  if (input.previewHash !== previewHash) {
    throw new ApiError(409, "preview_required", "Preview this exact workbook before importing it.");
  }
  if (preview.blockingIssues) return { preview, previewHash, committed: false };
  return updateStore((store) => {
    let inserted = 0;
    let existing = 0;
    for (const group of groups) {
      if (store.groups.some((item) => item.url.toLowerCase().replace(/\/$/, "") === group.url.toLowerCase().replace(/\/$/, ""))) {
        existing += 1;
        continue;
      }
      if (store.groups.some((item) => item.id === group.id)) group.id = "import_" + randomUUID();
      store.groups.push(group);
      store.history.push({ id: randomUUID(), groupId: group.id, at: civilToday(ZONE), text: "Imported from " + input.filename + " by " + current.user.email + " for verification. No posting permission has been certified." });
      inserted += 1;
    }
    store.history.push({ id: randomUUID(), groupId: null, at: civilToday(ZONE), text: "Imported " + inserted + " research records from " + input.filename + "; " + existing + " existing groups retained." });
    return { preview, previewHash, committed: true, inserted, existing };
  });
}

export function publishEdition(actor: Actor | null) {
  const current = requireActor(actor);
  requirePublisher(current);
  return updateStore((store) => {
    store.edition.assets = [];
    store.edition.publishedGroups = structuredClone(published(store));
    store.edition.status = "published";
    store.edition.publishedOn = civilToday(ZONE);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    store.edition.version = `${stamp}-${randomUUID().slice(0, 8)}`;
    store.history.push({ id: randomUUID(), groupId: null, at: civilToday(ZONE), text: `Edition ${store.edition.version} marked ready. Files regenerate together on download.` });
    return { version: store.edition.version, status: store.edition.status };
  });
}

export function devReset() {
  if (process.env.NODE_ENV === "production") throw new ApiError(404, "not_found", "Not available.");
  resetStore();
  return { ok: true };
}

export function buyerGroups(store = readStore()): GroupListing[] {
  return published(store);
}

function published(store: Store): GroupListing[] {
  return store.groups.filter((group) => group.listingStatus === "published");
}

function toPlanDraft(item: PlanItem): PlanDraft {
  return { groupId: item.groupId, windowId: item.windowId, date: item.date, status: item.status, kind: item.kind };
}

function toWindow(window: GroupListing["windows"][number]): WindowDto {
  return {
    id: window.id,
    weekdays: window.weekdays,
    startLocal: window.startLocal,
    endLocal: window.endLocal,
    timeZone: window.timeZone,
    timeLabel: timeLabel(window.startLocal, window.endLocal),
    conditions: window.conditions,
    maxPerWeek: window.maxPerWeek,
  };
}

function toSchedule(schedule: PostingSchedule): PostingScheduleDto {
  return {
    weekdays: schedule.weekdays,
    startLocal: schedule.startLocal,
    endLocal: schedule.endLocal,
    timeZone: schedule.timeZone,
    notes: schedule.notes,
    daysLabel: postingDaysLabel(schedule.weekdays),
    timeLabel: schedule.startLocal || schedule.endLocal ? formatClock(schedule.startLocal, schedule.endLocal) : "Time not specified",
  };
}

function toGroup(store: Store, group: GroupListing, businessId: string | null, sample: boolean, actor: Actor | null = null, miles: number | null = group.distanceMiles): GroupCardDto {
  const join = businessId ? findJoin(store, businessId, group.id) : null;
  const favorite = Boolean(join);
  return {
    id: group.id,
    name: group.name,
    city: group.city,
    cities: groupCities(group),
    locationLabel: locationLabel(group),
    county: group.county,
    region: group.region ?? "",
    zips: group.zips ?? [],
    postingDays: group.postingDays ?? "",
    postingWeekdays: groupPostingWeekdays(group),
    everyday: isEverydayPosting(groupPostingWeekdays(group)),
    postingFrequency: group.postingFrequency ?? "",
    approvalRequired: group.approvalRequired ?? null,
    nextReviewDate: group.nextReviewDate ?? null,
    verificationStatus: group.verificationStatus ?? "",
    notes: group.internalNotes ?? "",
    canEdit: actor ? canEditGroup(actor, group) : false,
    canRemove: actor ? canRemoveGroup(actor, group) : false,
    url: sample ? "" : group.url,
    locality: group.locality,
    distanceLabel: distanceLabel(miles),
    memberCount: group.memberCount,
    countCheckedOn: group.countCheckedOn,
    countProvenance: group.countProvenance,
    privacy: group.privacy,
    joinAccess: group.joinAccess,
    promotionStatus: group.promotionStatus,
    statusLabel: groupStatusLabel(group.promotionStatus),
    ruleSummary: group.ruleSummary,
    categories: group.categories,
    audience: group.audience,
    evidenceDate: group.evidenceDate,
    evidenceSummary: group.evidenceSummary,
    confidence: group.confidence,
    windows: verifiedWindows(group).map(toWindow),
    correction: group.correction,
    favorite,
    schedule: join?.schedule ? toSchedule(join.schedule) : null,
    sample,
    fixture: group.fixture,
    image: `/group-covers/${group.id}`,
  };
}

function toPlanItem(store: Store, item: PlanItem): PlanItemDto {
  const group = store.groups.find((entry) => entry.id === item.groupId);
  const draft = store.drafts.filter((entry) => entry.planItemId === item.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const eligibility = group ? assessEligibility(group, civilToday(ZONE)) : null;
  const window = group?.windows.find((entry) => entry.id === item.windowId);
  const currentWindow = group ? verifiedWindows(group).find((entry) => entry.id === item.windowId) : undefined;
  let conditions = window?.conditions || "";
  let reviewReason: string | null = null;
  if (item.kind === "verified") {
    if (!group) reviewReason = "This group is no longer in the directory. Check its current rules before posting.";
    else if (eligibility && !eligibility.ok && eligibility.code !== "needs_confirmation") reviewReason = eligibility.message;
    else if (!currentWindow || !currentWindow.weekdays.includes(civilWeekday(item.date))
      || currentWindow.startLocal !== item.startLocal || currentWindow.endLocal !== item.endLocal || currentWindow.timeZone !== item.timeZone) {
      reviewReason = "This posting window has changed. Review the group and reschedule before posting.";
    }
    if (reviewReason) conditions = [reviewReason, conditions].filter(Boolean).join(" ");
  }
  return {
    id: item.id,
    revision: item.revision,
    date: item.date,
    timeZone: item.timeZone,
    timeLabel: timeLabel(item.startLocal, item.endLocal),
    kind: item.kind,
    kindLabel: item.kind === "verified" ? reviewReason ? "Needs rule review" : "Verified slot" : "Personal reminder",
    status: item.status,
    groupId: item.groupId,
    groupName: group?.name ?? "Saved group",
    groupUrl: group?.url ?? "",
    promotionStatus: group?.promotionStatus ?? "unknown",
    statusLabel: item.kind === "personal_reminder" ? "Personal reminder" : reviewReason ? "Review required" : statusLabel(group?.promotionStatus ?? "unknown"),
    conditions,
    notes: item.notes,
    draftId: draft?.id ?? null,
    city: group ? locationLabel(group) : "",
    distanceLabel: distanceLabel(group?.distanceMiles ?? null),
  };
}

function toOpportunity(opportunity: ReturnType<typeof opportunitiesForDate>[number]): OpportunityDto {
  return {
    groupId: opportunity.group.id,
    groupName: opportunity.group.name,
    windowId: opportunity.window.id,
    date: opportunity.date,
    timeLabel: opportunity.timeLabel,
    promotionStatus: opportunity.group.promotionStatus,
    statusLabel: statusLabel(opportunity.group.promotionStatus),
    conditions: opportunity.window.conditions,
    city: locationLabel(opportunity.group),
    distanceLabel: distanceLabel(opportunity.group.distanceMiles),
    needsConfirmation: opportunity.group.promotionStatus === "restricted",
  };
}

function toOrder(store: Store, order: Store["orders"][number]): OrderDto {
  return {
    id: order.id,
    status: order.status,
    amountLabel: money(order.amountCents, order.currency),
    offerName: store.offer.name,
    mode: order.mode,
    createdAt: order.createdAt,
  };
}

function assetList(): AssetDto[] {
  return [
    { id: "directory-pdf", label: "Directory PDF", kind: "pdf", ready: true },
    { id: "directory-xlsx", label: "Directory spreadsheet", kind: "xlsx", ready: true },
    { id: "calendar-pdf", label: "Weekly calendar", kind: "pdf", ready: true },
  ];
}

export function markersFor(date: string): { holiday: string | null; campaign: string | null } {
  const year = Number(date.slice(0, 4));
  const thanksgiving = nthWeekday(year, 11, 4, 4);
  if (date === thanksgiving) return { holiday: "Thanksgiving", campaign: null };
  if (date === addDays(thanksgiving, 2)) return { holiday: null, campaign: "Small Business Saturday" };
  if (date.endsWith("-12-25")) return { holiday: "Christmas", campaign: null };
  if (date.endsWith("-01-01")) return { holiday: "New Year's Day", campaign: null };
  if (date.endsWith("-07-04")) return { holiday: "Independence Day", campaign: null };
  return { holiday: null, campaign: null };
}

function nthWeekday(year: number, month: number, weekday: number, nth: number): string {
  let cursor = `${year}-${String(month).padStart(2, "0")}-01`;
  let seen = 0;
  for (let guard = 0; guard < 40; guard += 1) {
    if (civilWeekday(cursor) === weekday) {
      seen += 1;
      if (seen === nth) return cursor;
    }
    cursor = addDays(cursor, 1);
  }
  return cursor;
}

export function monthGrid(month: string) {
  const days = daysInMonth(month);
  const lead = civilWeekday(days[0]);
  const offset = lead === 0 ? 6 : lead - 1;
  return { days, offset, label: formatCivilDate(days[0], false).replace(/ \d+,/, "") };
}

export function calendarRange(view: string, anchor: string) {
  if (view === "week") {
    const start = startOfWeekMonday(anchor);
    return { from: start, to: addDays(start, 6) };
  }
  if (view === "year") {
    const year = anchor.slice(0, 4);
    return { from: `${year}-01-01`, to: `${year}-12-31` };
  }
  const month = monthKey(anchor);
  const days = daysInMonth(month);
  return { from: days[0], to: days[days.length - 1] };
}

export function fulfillStripeSession(input: {
  eventId: string;
  orderId: string | null;
  amountTotal: number | null;
  currency: string | null;
  paymentStatus: string;
}) {
  if (!input.orderId) throw new ApiError(422, "invalid_input", "The Stripe session has no order reference.");
  return updateStore((store) => {
    if (store.stripeEventIds.includes(input.eventId)) return { duplicate: true, granted: false };
    store.stripeEventIds.push(input.eventId);
    const order = store.orders.find((item) => item.id === input.orderId);
    if (!order || order.mode !== "stripe") return { duplicate: false, granted: false };
    const amountMatches = input.amountTotal === order.amountCents && input.currency?.toLowerCase() === order.currency;
    if (input.paymentStatus !== "paid" || !amountMatches) return { duplicate: false, granted: false };
    if (order.status !== "paid") order.status = "paid";
    const existing = store.entitlements.find((item) => item.orderId === order.id);
    if (!existing) {
      store.entitlements.push({ id: randomUUID(), userId: order.userId, editionId: store.edition.id, orderId: order.id, status: "active" });
    }
    return { duplicate: false, granted: true };
  });
}

function groupSearchText(group: GroupListing): string {
  return [
    group.name,
    locationLabel(group),
    group.city,
    ...(group.cities ?? []),
    group.county,
    group.region,
    ...(group.zips ?? []),
    ...(group.categories ?? []),
    group.audience,
    group.ruleSummary,
    group.postingDays,
    group.postingFrequency,
    group.internalNotes,
  ].filter(Boolean).join(" ").toLowerCase();
}

export function sellingMode(): "demo" | "locked" {
  if (process.env.SELLING_ENABLED === "true") return "locked";
  return "demo";
}

export function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export { formatCivilDate, themeForDate, civilToday, weekDates, weekdayShort };
