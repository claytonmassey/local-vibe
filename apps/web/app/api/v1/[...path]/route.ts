import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import {
  addPlanBody,
  checkoutBody,
  correctionBody,
  favoriteBody,
  businessLogoBody,
  draftImageBody,
  draftImageChunkBody,
  draftImageUploadStartBody,
  generateDraftBody,
  assistDraftBody,
  grantAdminBody,
  addGroupAdminBody,
  isoDate,
  notificationSettingsBody,
  onboardingBody,
  patchDraftBody,
  patchPlanBody,
  postingScheduleBody,
  previewGroupBody,
  signInBody,
  signUpBody,
  submitGroupBody,
  captureGroupBody,
  importGroupCsvBody,
  updateGroupBody,
} from "@marketmap/contracts";
import { downloadAsset } from "@/lib/exports";
import { MAX_WORKBOOK_BYTES } from "@/lib/workbook-import";
import { groupVerificationBody, resolveCorrectionBody } from "@/lib/verification";
import { jsonError, ApiError } from "@/lib/errors";
import { searchTowns } from "@/lib/towns";
import { withSharedStore } from "@/lib/store";
import {
  actorFromToken,
  adminQueue,
  approveGroup,
  declineGroup,
  removeGroup,
  addGroupAdmin,
  removeGroupAdmin,
  grantAdmin,
  listStaff,
  revokeAdmin,
  commitImport,
  createCheckout,
  createPlanItem,
  devReset,
  catalog,
  generateDraft,
  assistDraft,
  getCalendar,
  getBusiness,
  getGroup,
  getPublisherGroup,
  savePublisherGroup,
  resolveCorrection,
  getHome,
  getMe,
  getOpportunities,
  getPlan,
  postingReminders,
  listBusinesses,
  listGroupsForActor,
  recommendedGroups,
  listOrders,
  latestDraft,
  listAllDrafts,
  listDraftsForDate,
  listDraftGroups,
  moderateDraft,
  saveDraftImage,
  startOwnedDraftImageUpload,
  saveOwnedDraftImageChunk,
  finishOwnedDraftImageUpload,
  clearDraftImage,
  deleteDraft,
  matchQuery,
  patchDraft,
  patchPlanItem,
  previewGroup,
  publishEdition,
  reconcileOrder,
  refundOrder,
  submitGroup,
  captureGroup,
  importGroupCsv,
  updateGroupDetails,
  saveBusiness,
  saveBusinessLogo,
  clearBusinessLogo,
  saveNotificationSettings,
  savePostingSchedule,
  setFavorite,
  signIn,
  signOut,
  signUp,
  submitCorrection,
} from "@/lib/services";
import { ZodError } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(req: Request, context: Ctx): Promise<Response> {
  const requestId = randomUUID();
  if (req.method === "OPTIONS") return withMeta(new Response(null, { status: 204 }), requestId);
  try {
    const { path } = await context.params;
    const response = await withSharedStore(() => dispatch(req, path));
    return withMeta(response, requestId);
  } catch (error) {
    if (error instanceof ZodError) {
      const issue = error.issues[0];
      const field = issue?.path?.filter((part) => part !== "").join(".");
      const detail = issue?.message ?? "Check the form and try again.";
      const message = field ? `${field}: ${detail}` : detail;
      return withMeta(jsonError(new ApiError(422, "invalid_input", message), requestId), requestId);
    }
    return withMeta(jsonError(error, requestId), requestId);
  }
}

async function dispatch(req: Request, path: string[]): Promise<Response> {
  const key = `${req.method} ${path.join("/")}`;
  const url = new URL(req.url);
  const actor = await actorFromToken(tokenFrom(req));
  const query = Object.fromEntries(url.searchParams.entries());

  if (key === "POST account") {
    const session = await signUp(signUpBody.parse(await req.json()));
    await remember(session.token);
    return withSession(Response.json(session, { status: 201 }), session.token);
  }
  if (key === "POST session") {
    const session = await signIn(signInBody.parse(await req.json()));
    await remember(session.token);
    return withSession(Response.json(session), session.token);
  }
  if (key === "DELETE session") {
    await signOut(tokenFrom(req));
    await remember(null);
    return withSession(new Response(null, { status: 204 }), null);
  }
  if (key === "GET me") return Response.json(getMe(actor));
  if (key === "POST onboarding") return Response.json(await saveBusiness(actor, onboardingBody.parse(await req.json())));
  if (path[0] === "business" && path[1] === "logo" && !path[2] && req.method === "POST") {
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File) || file.size < 32 || file.size > 2 * 1024 * 1024) {
        throw new ApiError(422, "invalid_image", "Choose a JPG, PNG, WEBP, GIF, or AVIF logo under 2 MB.");
      }
      return Response.json(await saveBusinessLogo(actor, { bytes: Buffer.from(await file.arrayBuffer()) }));
    }
    return Response.json(await saveBusinessLogo(actor, { image: businessLogoBody.parse(await req.json()).image }));
  }
  if (path[0] === "business" && path[1] === "logo" && !path[2] && req.method === "DELETE") {
    return Response.json(await clearBusinessLogo(actor));
  }
  if (key === "PATCH notifications") return Response.json(await saveNotificationSettings(actor, notificationSettingsBody.parse(await req.json())));
  if (key === "GET editions") return Response.json({ ...catalog(), match: query.q ? matchQuery(query.q) : null });
  if (key === "GET home") return Response.json(getHome(actor, query.date ? isoDate.parse(query.date) : undefined));
  if (key === "GET towns") {
    if (!actor) throw new ApiError(401, "unauthenticated", "Sign in to continue.");
    return Response.json({ items: await searchTowns(query.q ?? "") });
  }
  if (key === "GET businesses") return Response.json(await listBusinesses(actor, query));
  if (path[0] === "businesses" && path[1] && req.method === "GET") return Response.json(await getBusiness(actor, path[1]));
  if (key === "GET recommendations") return Response.json(recommendedGroups(actor));
  if (key === "GET editions/founding/groups" || (path[0] === "editions" && path[2] === "groups" && req.method === "GET")) {
    return Response.json(await listGroupsForActor(actor, query));
  }
  if (path[0] === "groups" && path[1] && req.method === "GET") return Response.json(getGroup(actor, path[1]));
  if (key === "GET calendar" || key === "GET plans" || key === "GET posting-reminders") {
    const from = isoDate.parse(query.from);
    const to = isoDate.parse(query.to);
    if (from > to) throw new ApiError(422, "invalid_range", "The end date must follow the start date.");
    if (key === "GET posting-reminders") return Response.json(postingReminders(actor, from, to));
    return Response.json(key === "GET calendar" ? getCalendar(actor, from, to) : getPlan(actor, from, to));
  }
  if (key === "GET opportunities") return Response.json(getOpportunities(actor, isoDate.parse(query.date)));
  if (key === "POST plan-items") return Response.json(createPlanItem(actor, addPlanBody.parse(await req.json())), { status: 201 });
  if (path[0] === "plan-items" && path[1] && req.method === "PATCH") {
    return Response.json(patchPlanItem(actor, path[1], patchPlanBody.parse(await req.json())));
  }
  if (key === "POST drafts/generate") return Response.json(await generateDraft(actor, generateDraftBody.parse(await req.json())), { status: 201 });
  if (key === "POST drafts/assist") return Response.json(await assistDraft(actor, assistDraftBody.parse(await req.json())));
  if (key === "GET drafts/day") return Response.json(listDraftsForDate(actor, isoDate.parse(query.date)));
  if (key === "GET drafts/all") return Response.json(listAllDrafts(actor));
  if (key === "GET drafts/groups") return Response.json(listDraftGroups(actor, isoDate.parse(query.date)));
  if (path[0] === "drafts" && path[1] && path[2] === "moderate" && req.method === "POST") {
    return Response.json(await moderateDraft(actor, path[1]));
  }
  if (key === "GET drafts") return Response.json(latestDraft(actor, query.date));
  if (path[0] === "drafts" && path[1] && path[2] === "image" && !path[3] && req.method === "POST") {
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File) || file.size < 32 || file.size > 24 * 1024 * 1024) {
        throw new ApiError(422, "invalid_image", "Choose a JPG, PNG, WEBP, GIF, or AVIF image under 24 MB.");
      }
      return Response.json(await saveDraftImage(actor, path[1], { bytes: Buffer.from(await file.arrayBuffer()) }));
    }
    return Response.json(await saveDraftImage(actor, path[1], { image: draftImageBody.parse(await req.json()).image }));
  }
  if (path[0] === "drafts" && path[1] && path[2] === "image" && path[3] === "uploads" && !path[4] && req.method === "POST") {
    return Response.json(await startOwnedDraftImageUpload(actor, path[1], draftImageUploadStartBody.parse(await req.json()).bytes), { status: 201 });
  }
  if (path[0] === "drafts" && path[1] && path[2] === "image" && path[3] === "uploads" && path[4] && path[5] === "chunks" && req.method === "POST") {
    const body = draftImageChunkBody.parse(await req.json());
    return Response.json(await saveOwnedDraftImageChunk(actor, path[1], path[4], body.index, body.data));
  }
  if (path[0] === "drafts" && path[1] && path[2] === "image" && path[3] === "uploads" && path[4] && path[5] === "finish" && req.method === "POST") {
    return Response.json(await finishOwnedDraftImageUpload(actor, path[1], path[4]));
  }
  if (path[0] === "drafts" && path[1] && path[2] === "image" && !path[3] && req.method === "DELETE") {
    return Response.json(await clearDraftImage(actor, path[1]));
  }
  if (path[0] === "drafts" && path[1] && req.method === "DELETE") {
    return Response.json(await deleteDraft(actor, path[1]));
  }
  if (path[0] === "drafts" && path[1] && req.method === "PATCH") {
    return Response.json(await patchDraft(actor, path[1], patchDraftBody.parse(await req.json())));
  }
  if (key === "POST favorites") {
    const body = favoriteBody.parse(await req.json());
    return Response.json(setFavorite(actor, body.groupId, true));
  }
  if (path[0] === "favorites" && path[1] && req.method === "DELETE") return Response.json(setFavorite(actor, path[1], false));
  if (path[0] === "groups" && path[1] && path[2] === "schedule" && (req.method === "POST" || req.method === "PUT")) {
    return Response.json(savePostingSchedule(actor, path[1], postingScheduleBody.parse(await req.json())));
  }
  if (path[0] === "groups" && path[1] && !path[2] && req.method === "PATCH") {
    return Response.json(updateGroupDetails(actor, path[1], updateGroupBody.parse(await req.json())));
  }
  if (path[0] === "groups" && path[1] && path[2] === "admins" && !path[3] && req.method === "POST") {
    return Response.json(await addGroupAdmin(actor, path[1], addGroupAdminBody.parse(await req.json()).email), { status: 201 });
  }
  if (path[0] === "groups" && path[1] && path[2] === "admins" && path[3] && req.method === "DELETE") {
    return Response.json(removeGroupAdmin(actor, path[1], decodeURIComponent(path[3])));
  }
  if (key === "POST checkout") {
    checkoutBody.parse(await req.json());
    return Response.json(createCheckout(actor), { status: 201 });
  }
  if (key === "GET orders") return Response.json(listOrders(actor));
  if (path[0] === "orders" && path[2] === "reconcile" && req.method === "POST") return Response.json(reconcileOrder(actor, path[1]));
  if (path[0] === "orders" && path[2] === "refund" && req.method === "POST") return Response.json(refundOrder(actor, path[1]));
  if (key === "POST groups/preview") return Response.json(await previewGroup(actor, previewGroupBody.parse(await req.json()).url));
  if (key === "POST groups") return Response.json(await submitGroup(actor, submitGroupBody.parse(await req.json())), { status: 201 });
  if (key === "POST groups/csv") {
    const body = importGroupCsvBody.parse(await req.json());
    return Response.json(importGroupCsv(actor, body), { status: body.commit ? 201 : 200 });
  }
  if (key === "POST corrections") {
    const body = correctionBody.parse(await req.json());
    return Response.json(submitCorrection(actor, body.groupId, body.message), { status: 201 });
  }
  if (key === "POST admin/groups/capture") return Response.json(await captureGroup(actor, captureGroupBody.parse(await req.json())), { status: 201 });
  if (key === "GET admin/queue") return Response.json(adminQueue(actor));
  if (path[0] === "admin" && path[1] === "groups" && path[2] && path[3] === "verification") {
    if (req.method === "GET") return Response.json(getPublisherGroup(actor, path[2]));
    if (req.method === "POST") return Response.json(savePublisherGroup(actor, path[2], groupVerificationBody.parse(await req.json())));
  }
  if (path[0] === "admin" && path[1] === "corrections" && path[2] && path[3] === "resolve" && req.method === "POST") {
    return Response.json(resolveCorrection(actor, path[2], resolveCorrectionBody.parse(await req.json()).note));
  }
  if (key === "GET admin/staff") return Response.json(await listStaff(actor));
  if (key === "POST admin/staff") return Response.json(await grantAdmin(actor, grantAdminBody.parse(await req.json()).userIds), { status: 201 });
  if (path[0] === "admin" && path[1] === "staff" && path[2] && req.method === "DELETE") {
    return Response.json(await revokeAdmin(actor, decodeURIComponent(path[2])));
  }
  if (path[0] === "admin" && path[1] === "groups" && path[2] && path[3] === "approve" && req.method === "POST") {
    return Response.json(approveGroup(actor, path[2]));
  }
  if (path[0] === "admin" && path[1] === "groups" && path[2] && path[3] === "decline" && req.method === "POST") {
    return Response.json(declineGroup(actor, path[2]));
  }
  if (path[0] === "admin" && path[1] === "groups" && path[2] && !path[3] && req.method === "DELETE") {
    return Response.json(await removeGroup(actor, path[2]));
  }
  if (key === "POST admin/imports") {
    if (!actor || !["publisher", "admin", "super_admin"].includes(actor.user.role)) {
      throw new ApiError(403, "forbidden", "Publisher access is required.");
    }
    if (!req.headers.get("content-type")?.includes("multipart/form-data")) {
      throw new ApiError(422, "workbook_required", "Choose an XLSX workbook to preview.");
    }
    const body = await req.formData();
    const file = body.get("file");
    if (!(file instanceof File) || file.size > MAX_WORKBOOK_BYTES || !file.name.toLowerCase().endsWith(".xlsx")) {
      throw new ApiError(422, "invalid_workbook", "Choose an XLSX workbook no larger than 5 MB.");
    }
    return Response.json(await commitImport(actor, { bytes: new Uint8Array(await file.arrayBuffer()), filename: file.name, commit: body.get("commit") === "true", previewHash: String(body.get("previewHash") ?? "") }));
  }
  if (path[0] === "admin" && path[1] === "editions" && path[3] === "publish" && req.method === "POST") {
    return Response.json(publishEdition(actor));
  }
  if (path[0] === "editions" && path[2] === "downloads" && path[3] && req.method === "GET") {
    const file = await downloadAsset(actor, path[3]);
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        "content-type": file.contentType,
        "content-disposition": `attachment; filename="${file.filename}"`,
        "cache-control": "private, no-store",
      },
    });
  }
  if (key === "POST dev/reset") return Response.json(devReset());
  throw new ApiError(404, "not_found", "That route is not part of the founding API.");
}

function tokenFrom(req: Request): string | null {
  const header = req.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|; )mm_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function sessionCookie(token: string | null): string {
  const maxAge = token ? 60 * 60 * 24 * 30 : 0;
  const expires = new Date(Date.now() + maxAge * 1000).toUTCString();
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `mm_session=${encodeURIComponent(token ?? "")}; Path=/; Expires=${expires}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
}

async function remember(token: string | null) {
  const jar = await cookies();
  jar.set("mm_session", token ?? "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: token ? 60 * 60 * 24 * 30 : 0,
    secure: process.env.NODE_ENV === "production",
  });
}

function withSession(response: Response, token: string | null): Response {
  const headers = new Headers(response.headers);
  headers.append("set-cookie", sessionCookie(token));
  return new Response(response.body, { status: response.status, headers });
}

function withMeta(response: Response, requestId: string): Response {
  const headers = new Headers(response.headers);
  for (const cookie of response.headers.getSetCookie()) headers.append("set-cookie", cookie);
  headers.set("x-request-id", requestId);
  headers.set("access-control-allow-origin", process.env.CORS_ORIGIN ?? "*");
  headers.set("access-control-allow-headers", "authorization, content-type");
  headers.set("access-control-allow-methods", "GET,POST,PATCH,PUT,DELETE,OPTIONS");
  headers.set("cache-control", headers.get("cache-control") ?? "private, no-store");
  return new Response(response.body, { status: response.status, headers });
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
export const OPTIONS = handle;
