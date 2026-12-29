import type {
  AssetDto,
  BusinessDirectoryDto,
  BusinessDirectoryResult,
  GroupCardDto,
  GroupDetailDto,
  HomeDto,
  MeDto,
  RecommendedGroupDto,
  OpportunityDto,
  OrderDto,
  PlanItemDto,
  SessionDto,
} from "@marketmap/contracts";

export type TokenSource = () => Promise<string | null> | string | null;

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
}

export function createClient(options: { baseUrl: string; getToken?: TokenSource }) {
  const base = options.baseUrl.replace(/\/$/, "");

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = options.getToken ? await options.getToken() : null;
    const headers = new Headers(init.headers);
    if (init.body && !headers.has("content-type") && !(typeof FormData !== "undefined" && init.body instanceof FormData)) {
      headers.set("content-type", "application/json");
    }
    if (token) headers.set("authorization", `Bearer ${token}`);
    const response = await fetch(`${base}${path}`, { ...init, headers });
    if (response.status === 204) return undefined as T;
    const raw = await response.text();
    let payload: { error?: { code?: string; message?: string } } | T | null = null;
    try {
      payload = raw ? JSON.parse(raw) as { error?: { code?: string; message?: string } } | T : null;
    } catch {
      payload = null;
    }
    if (!response.ok) {
      const errorPayload = payload as { error?: { code?: string; message?: string } } | null;
      throw new ApiClientError(errorPayload?.error?.message ?? requestFailedMessage(response.status), response.status, errorPayload?.error?.code ?? "request_failed");
    }
    return payload as T;
  }

  function requestFailedMessage(status: number) {
    if (status === 413) return "That photo is too large to upload. Try a smaller photo.";
    if (status === 502 || status === 504) return "The post took too long to create. Try again.";
    return "Request failed";
  }

  type DraftListItem = {
    id: string;
    title: string;
    body: string;
    reminders: string[];
    revision: number;
    groupId: string | null;
    groupUrl: string | null;
    groupName: string | null;
    date: string;
    version: number;
    imageUrl: string | null;
    createdAt: string;
    updatedAt: string;
    rules: { id: string; name: string; ruleSummary: string; statusLabel: string; promotionStatus: string; postingLabel: string; postingFrequency: string; conditions: string; approvalRequired: boolean | null } | null;
    moderation: { allowed: boolean; summary: string; issues: string[]; source: "agent" | "rules" } | null;
  };

  async function listDrafts(): Promise<{ items: DraftListItem[] }> {
    try {
      return await request<{ items: DraftListItem[] }>("/api/v1/drafts/all");
    } catch (error) {
      if (!(error instanceof ApiClientError) || error.status !== 404) throw error;
      const dates: string[] = [];
      const now = new Date();
      for (let offset = 0; offset < 28; offset += 1) {
        const day = new Date(now);
        day.setDate(now.getDate() - offset);
        dates.push(day.toISOString().slice(0, 10));
      }
      const pages = await Promise.all(dates.map((date) => request<{ items: DraftListItem[] }>(`/api/v1/drafts/day?date=${encodeURIComponent(date)}`)));
      const seen = new Set<string>();
      const items: DraftListItem[] = [];
      for (const page of pages) {
        for (const item of page.items ?? []) {
          if (seen.has(item.id)) continue;
          seen.add(item.id);
          items.push(item);
        }
      }
      items.sort((left, right) => (right.createdAt || "").localeCompare(left.createdAt || ""));
      return { items };
    }
  }

  return {
    signUp: (body: { name: string; email: string; password: string }) =>
      request<SessionDto>("/api/v1/account", { method: "POST", body: JSON.stringify(body) }),
    signIn: (body: { email: string; password: string }) =>
      request<SessionDto>("/api/v1/session", { method: "POST", body: JSON.stringify(body) }),
    signOut: () => request<void>("/api/v1/session", { method: "DELETE" }),
    me: () => request<MeDto>("/api/v1/me"),
    saveProfile: (body: {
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
    }) => request<MeDto>("/api/v1/onboarding", { method: "POST", body: JSON.stringify(body) }),
    saveNotifications: (body: { enabled: boolean; windows: boolean; personal: boolean; time: string }) =>
      request<MeDto>("/api/v1/notifications", { method: "PATCH", body: JSON.stringify(body) }),
    home: (date?: string) => request<HomeDto>(`/api/v1/home${date ? `?date=${date}` : ""}`),
    businesses: (query: Record<string, string | undefined> = {}) => {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
      const suffix = params.toString();
      return request<BusinessDirectoryResult>(`/api/v1/businesses${suffix ? `?${suffix}` : ""}`);
    },
    business: (id: string) => request<BusinessDirectoryDto>(`/api/v1/businesses/${id}`),
    saveBusinessLogo: (image: string) => request<MeDto>("/api/v1/business/logo", { method: "POST", body: JSON.stringify({ image }) }),
    clearBusinessLogo: () => request<MeDto>("/api/v1/business/logo", { method: "DELETE" }),
    towns: (q: string) => request<{ items: Array<{ name: string; state: string; label: string }> }>(`/api/v1/towns?q=${encodeURIComponent(q)}`),
    recommendations: () => request<{ items: RecommendedGroupDto[] }>("/api/v1/recommendations"),
    groups: (query: Record<string, string | undefined>) => {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
      const suffix = params.toString();
      return request<{ items: GroupCardDto[]; added: GroupCardDto[]; total: number; nearby?: Array<{ town: string; miles: number; count: number }>; originTown?: string; radiusMiles?: number | null; filterOptions: { cities: string[]; categories: string[]; audiences: string[] } }>(`/api/v1/editions/founding/groups${suffix ? `?${suffix}` : ""}`);
    },
    submitGroup: (body: {
      name: string;
      url: string;
      city: string;
      cities?: string[];
      note?: string;
      image?: string;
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
    }) => request<{ id: string; name: string }>("/api/v1/groups", { method: "POST", body: JSON.stringify(body) }),
    updateGroup: (id: string, body: Record<string, string | string[]>) =>
      request<GroupCardDto>(`/api/v1/groups/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    importGroupCsv: (body: { csv: string; commit?: boolean }) =>
      request<{
        preview: { total: number; accepted: number; issues: Array<{ row: number; message: string }> };
        committed: boolean;
        inserted?: number;
        existing?: number;
      }>("/api/v1/groups/csv", { method: "POST", body: JSON.stringify(body) }),
    previewGroup: (url: string) =>
      request<{
        url: string;
        name: string | null;
        city: string | null;
        about: string | null;
        image: string | null;
        version: string;
        reach: "group" | "login" | "unreachable" | "missing" | "rejected" | "blocked";
        existing: { id: string; name: string; listingStatus: string; message: string } | null;
      }>("/api/v1/groups/preview", { method: "POST", body: JSON.stringify({ url }) }),
    group: (id: string) => request<GroupDetailDto>(`/api/v1/groups/${id}`),
    addGroupAdmin: (id: string, email: string) =>
      request<{ admins: GroupDetailDto["admins"] }>(`/api/v1/groups/${id}/admins`, { method: "POST", body: JSON.stringify({ email }) }),
    removeGroupAdmin: (id: string, userId: string) =>
      request<{ admins: GroupDetailDto["admins"] }>(`/api/v1/groups/${id}/admins/${userId}`, { method: "DELETE" }),
    opportunities: (date: string) => request<{ items: OpportunityDto[] }>(`/api/v1/opportunities?date=${date}`),
    plan: (from: string, to: string) => request<{ items: PlanItemDto[] }>(`/api/v1/plans?from=${from}&to=${to}`),
    postingReminders: (from: string, to: string) =>
      request<{ items: Array<{ date: string; kind: "verified" | "personal_reminder"; status: "planned" | "done"; groupName: string; timeLabel: string; notes: string; notifyAt?: string | null }> }>(
        `/api/v1/posting-reminders?from=${from}&to=${to}`,
      ),
    saveSchedule: (groupId: string, body: { weekdays: number[]; startLocal?: string | null; endLocal?: string | null; notes?: string }) =>
      request<{ favorite: boolean; schedule: GroupCardDto["schedule"] }>(`/api/v1/groups/${groupId}/schedule`, { method: "POST", body: JSON.stringify(body) }),
    calendar: (from: string, to: string) =>
      request<{
        days: Array<{ date: string; posts: number; holiday: string | null; campaign: string | null }>;
      }>(`/api/v1/calendar?from=${from}&to=${to}`),
    addPlanItem: (body: {
      groupId: string;
      windowId?: string;
      date: string;
      kind?: "verified" | "personal_reminder";
      acknowledgeConditions?: boolean;
      notes?: string;
    }) => request<PlanItemDto>("/api/v1/plan-items", { method: "POST", body: JSON.stringify(body) }),
    patchPlanItem: (id: string, body: { revision: number; status?: "planned" | "done"; notes?: string; date?: string; acknowledgeConditions?: boolean }) =>
      request<PlanItemDto>(`/api/v1/plan-items/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    assistDraft: (body: { prompt: string; date: string; tone: string; groupId?: string; currentBody?: string }) =>
      request<{ title: string; body: string }>("/api/v1/drafts/assist", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    generateDraft: (body: { date: string; talkingPoints?: string; tone: string; groupId?: string; planItemId?: string }) =>
      request<{ id: string; title: string; body: string; reminders: string[]; revision: number; groupUrl: string | null; groupName?: string | null; date?: string | null; moderation?: { allowed: boolean; summary: string; issues: string[]; source: "agent" | "rules" } | null }>("/api/v1/drafts/generate", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    latestDraft: (date?: string) =>
      request<{ id: string; title: string; body: string; reminders: string[]; revision: number; groupUrl: string | null; groupName: string | null } | null>(
        `/api/v1/drafts${date ? `?date=${date}` : ""}`,
      ),
    draftsForDate: (date: string) =>
      request<{ items: DraftListItem[] }>(
        `/api/v1/drafts/day?date=${encodeURIComponent(date)}`,
      ),
    drafts: () => listDrafts(),
    draftGroups: (date: string) =>
      request<{ items: Array<{ id: string; name: string; ruleSummary: string; statusLabel: string; promotionStatus: string; postingLabel: string; postingFrequency: string; conditions: string; approvalRequired: boolean | null }> }>(
        `/api/v1/drafts/groups?date=${encodeURIComponent(date)}`,
      ),
    saveDraft: (id: string, body: { body: string; revision: number }) =>
      request<{ id: string; body: string; revision: number; updatedAt?: string; moderation: { allowed: boolean; summary: string; issues: string[]; source: "agent" | "rules" } | null }>(`/api/v1/drafts/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    moderateDraft: (id: string) =>
      request<{ id: string; moderation: { allowed: boolean; summary: string; issues: string[]; source: "agent" | "rules" } | null }>(`/api/v1/drafts/${id}/moderate`, { method: "POST" }),
    saveDraftImage: (id: string, image: string) =>
      request<{ id: string; imageUrl: string | null }>(`/api/v1/drafts/${id}/image`, { method: "POST", body: JSON.stringify({ image }) }),
    startDraftImageUpload: (id: string, bytes: number) =>
      request<{ uploadId: string; chunkSize: number; chunkCount: number }>(`/api/v1/drafts/${id}/image/uploads`, { method: "POST", body: JSON.stringify({ bytes }) }),
    saveDraftImageChunk: (id: string, uploadId: string, index: number, data: string) =>
      request<{ received: number; chunkCount: number }>(`/api/v1/drafts/${id}/image/uploads/${uploadId}/chunks`, { method: "POST", body: JSON.stringify({ index, data }) }),
    finishDraftImageUpload: (id: string, uploadId: string) =>
      request<{ id: string; imageUrl: string | null; updatedAt?: string }>(`/api/v1/drafts/${id}/image/uploads/${uploadId}/finish`, { method: "POST", body: JSON.stringify({}) }),
    saveDraftImageFile: (id: string, file: Blob, filename = "post.jpg") => {
      const body = new FormData();
      body.append("file", file, filename);
      return request<{ id: string; imageUrl: string | null }>(`/api/v1/drafts/${id}/image`, { method: "POST", body });
    },
    clearDraftImage: (id: string) =>
      request<{ id: string; imageUrl: string | null }>(`/api/v1/drafts/${id}/image`, { method: "DELETE" }),
    deleteDraft: (id: string) =>
      request<{ id: string; deleted: boolean }>(`/api/v1/drafts/${id}`, { method: "DELETE" }),
    favorite: (groupId: string) => request<{ favorite: boolean }>("/api/v1/favorites", { method: "POST", body: JSON.stringify({ groupId }) }),
    unfavorite: (groupId: string) => request<void>(`/api/v1/favorites/${groupId}`, { method: "DELETE" }),
    checkout: (offerId: string) => request<{ order: OrderDto; url: string }>("/api/v1/checkout", { method: "POST", body: JSON.stringify({ offerId }) }),
    orders: () => request<{ items: OrderDto[]; assets: AssetDto[]; entitled: boolean }>("/api/v1/orders"),
    reconcile: (orderId: string) => request<OrderDto>(`/api/v1/orders/${orderId}/reconcile`, { method: "POST" }),
    correct: (groupId: string, message: string) =>
      request<{ id: string }>("/api/v1/corrections", { method: "POST", body: JSON.stringify({ groupId, message }) }),
    refund: (orderId: string) => request<OrderDto>(`/api/v1/orders/${orderId}/refund`, { method: "POST" }),
    adminQueue: () =>
      request<{
        pending: Array<{ id: string; name: string; city: string; url: string; note: string }>;
        queue: Array<{ id: string; name: string; city: string; reason: string }>;
        corrections: Array<{ id: string; groupId: string; groupName: string; message: string }>;
      }>("/api/v1/admin/queue"),
    approveGroup: (id: string) => request<{ id: string; name: string }>(`/api/v1/admin/groups/${id}/approve`, { method: "POST" }),
    declineGroup: (id: string) => request<{ id: string; name: string }>(`/api/v1/admin/groups/${id}/decline`, { method: "POST" }),
    removeGroup: (id: string) => request<{ id: string; name: string }>(`/api/v1/admin/groups/${id}`, { method: "DELETE" }),
    resolveCorrection: (id: string, note: string) =>
      request<{ id: string }>(`/api/v1/admin/corrections/${id}/resolve`, { method: "POST", body: JSON.stringify({ note }) }),
    catalog: (q?: string) =>
      request<{
        edition: { id: string; name: string; version: string; publishedOn: string; anchorZip: string; coverage: string[]; edge: string[]; summary: string; priceLabel: string; includes: string[]; supportEmail: string; refundSummary: string; updateSummary: string; status: string };
        sample: GroupCardDto[];
        selling: "demo" | "locked";
        match: { matched: boolean; area?: "core" | "edge" | "outside"; reason: string } | null;
      }>(`/api/v1/editions${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  };
}

export type PosterniaClient = ReturnType<typeof createClient>;
