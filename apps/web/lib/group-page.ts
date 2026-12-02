import { ApiError } from "./errors";
import { safeImageUrl } from "./covers";
import { PREVIEW_VERSION } from "./preview-version";

export type GroupPagePreview = {
  url: string;
  name: string | null;
  city: string | null;
  about: string | null;
  image: string | null;
  version: string;
  reach: "group" | "login" | "unreachable" | "missing" | "rejected";
  debug: string;
};

const PAGE_AGENT = "PostLocal/1.0";
const CRAWLER = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";

const STATES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DC", "DE", "FL", "GA", "HI", "IA", "ID", "IL", "IN", "KS", "KY", "LA", "MA", "MD", "ME", "MI", "MN", "MO", "MS", "MT", "NC", "ND", "NE", "NH", "NJ", "NM", "NV", "NY", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VA", "VT", "WA", "WI", "WV", "WY",
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming",
];

const SKIP_CITY = new Set(["facebook", "group", "groups", "public", "private", "welcome", "please", "read", "rules", "post", "posts", "about", "join", "see", "all"]);
const NOT_A_PLACE = new Set(["makers", "buy", "sell", "trade", "community", "group", "groups", "neighbors", "neighbourhood", "neighborhood", "moms", "dads", "parents", "market", "deals", "classifieds", "swap", "yard", "sale", "business", "network", "board", "chat", "friends", "residents", "homeowners", "hoa", "club", "local", "area", "county", "page"]);

export function facebookGroupUrl(raw: string): string | null {
  const trimmed = raw.trim();
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^(www|m|mbasic)\./, "").toLowerCase();
  if (host !== "facebook.com" && host !== "fb.com") return null;
  const parts = parsed.pathname.split("/").filter(Boolean);
  if (parts[0]?.toLowerCase() !== "groups" || !parts[1]) return null;
  const slug = decodeURIComponent(parts[1]).replace(/\/+$/, "");
  if (!slug || slug === "feed") return null;
  return `https://www.facebook.com/groups/${slug}`;
}

export function parseGroupPage(html: string): Pick<GroupPagePreview, "name" | "city" | "about" | "image"> {
  const name = cleanName(metaContent(html, "og:title") ?? titleText(html));
  const about = cleanAbout(metaContent(html, "og:description") ?? metaContent(html, "description"));
  const city = cityFrom(name ?? "") ?? cityFrom(about ?? "");
  const image = coverImage(html);
  return { name, city, about, image };
}

const pageCache = new Map<string, { at: number; page: GroupPagePreview }>();

export async function readGroupPage(rawUrl: string): Promise<GroupPagePreview> {
  const url = facebookGroupUrl(rawUrl);
  if (!url) throw new ApiError(422, "invalid_input", "Paste a facebook.com/groups link.");
  const cached = pageCache.get(url);
  if (cached?.page.name && Date.now() - cached.at < 30 * 60 * 1000) return cached.page;
  let sawPage = false;
  let sawLogin = false;
  const notes: string[] = [];
  const agents = [PAGE_AGENT, CRAWLER];
  for (const agent of agents) {
    const loaded = await fetchHtml(url, agent, process.env.VERCEL ? 3500 : 4500);
    notes.push(loaded.note);
    if (!loaded.html) continue;
    sawPage = true;
    const parsed = parseGroupPage(loaded.html);
    if (!parsed.name) {
      if (isLoginWall(loaded.html)) sawLogin = true;
      continue;
    }
    const page = { url, ...parsed, version: PREVIEW_VERSION, reach: "group" as const, debug: notes.join(" | ") };
    pageCache.set(url, { at: Date.now(), page });
    return page;
  }
  const graph = await readGraph(url);
  notes.push(graph.note);
  if (graph.page?.name) {
    const page = { url, ...graph.page, version: PREVIEW_VERSION, reach: "group" as const, debug: notes.join(" | ") };
    pageCache.set(url, { at: Date.now(), page });
    return page;
  }
  const fallback = await readMicrolink(url);
  notes.push(fallback.note);
  if (fallback.page?.name) {
    const page = { url, ...fallback.page, version: PREVIEW_VERSION, reach: "group" as const, debug: notes.join(" | ") };
    pageCache.set(url, { at: Date.now(), page });
    return page;
  }
  const reach = graph.error === "missing" || graph.error === "rejected"
    ? graph.error
    : sawPage && sawLogin
      ? "login"
      : "unreachable";
  return {
    url,
    name: null,
    city: null,
    about: null,
    image: null,
    version: PREVIEW_VERSION,
    reach,
    debug: notes.join(" | "),
  };
}

function isLoginWall(html: string): boolean {
  return /<title[^>]*>\s*facebook\s*</i.test(html) || /log into facebook/i.test(html);
}

function titleText(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? decodeEntities(match[1]) : null;
}

function coverImage(html: string): string | null {
  const tagged = safeImageUrl(metaContent(html, "og:image") ?? metaContent(html, "og:image:secure_url"));
  if (tagged) return tagged;
  const found = html.match(/https?:\\?\/\\?\/(?:[\w.-]+\.)?(?:scontent[\w.-]*\.fbcdn\.net|lookaside\.fbsbx\.com)\/[^"'\\\s<>]+/i);
  if (!found) return null;
  return safeImageUrl(decodeEntities(found[0].replace(/\\\//g, "/")));
}

function metaContent(html: string, key: string): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  const wanted = key.toLowerCase();
  for (const tag of tags) {
    const attrs = new Map<string, string>();
    for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attrs.set(match[1].toLowerCase(), decodeEntities(match[2] ?? match[3] ?? ""));
    }
    const prop = (attrs.get("property") || attrs.get("name") || "").toLowerCase();
    const content = attrs.get("content")?.trim();
    if (prop === wanted && content) return content;
  }
  return null;
}

function cleanName(raw: string | null): string | null {
  if (!raw) return null;
  const name = raw.replace(/\s+/g, " ").replace(/\s*[|–—-]\s*Facebook\s*$/i, "").trim();
  if (name.length < 2 || /^(facebook|error|log in|login)$/i.test(name)) return null;
  return name.slice(0, 120);
}

function cleanAbout(raw: string | null): string | null {
  if (!raw) return null;
  let text = raw.replace(/\s+/g, " ").replace(/See posts, photos and more on Facebook\.?/gi, "").trim();
  if (text.length < 12 || /log in to facebook|scan the qr code|create new account/i.test(text)) return null;
  if (text.length > 500) text = `${text.slice(0, 497).trimEnd()}…`;
  return text;
}

function cityFrom(text: string): string | null {
  if (!text) return null;
  const states = STATES.map((state) => state.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const match = text.match(new RegExp(`\\b([A-Z][A-Za-z.'’]+(?:[ -][A-Z][A-Za-z.'’]+){0,3}),?\\s+(?:${states})\\b`));
  if (!match) return null;
  const words = match[1].split(/[ -]/).filter((word) => word && !NOT_A_PLACE.has(word.toLowerCase().replace(/\.$/, "")));
  const city = words.join(" ").trim();
  if (SKIP_CITY.has(city.toLowerCase()) || city.length < 2) return null;
  return city.slice(0, 80);
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, digits: string) => String.fromCodePoint(Number(digits)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

async function fetchHtml(url: string, userAgent: string, timeoutMs = 4500): Promise<{ html: string; note: string }> {
  const label = userAgent.startsWith("facebookexternalhit") ? "crawler" : "postlocal";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      cache: "no-store",
      headers: {
        "user-agent": userAgent,
        accept: "text/html,application/xhtml+xml",
        "accept-language": "en-US,en;q=0.9",
      },
    });
    const html = response.ok ? (await response.text()).slice(0, 500_000) : "";
    const rawTitle = html ? titleText(html) : null;
    const named = cleanName(rawTitle);
    const wall = html && !named && isLoginWall(html) ? " login" : "";
    const title = named ?? (rawTitle ? scrub(rawTitle) : "");
    return { html, note: `${label} ${response.status}${wall}${title ? ` "${title}"` : ""}` };
  } catch {
    return { html: "", note: `${label} timeout` };
  } finally {
    clearTimeout(timer);
  }
}

type GraphPage = Pick<GroupPagePreview, "name" | "city" | "about" | "image">;

type GraphBody = {
  title?: string | null;
  description?: string | null;
  image?: unknown;
  success?: boolean;
  og_object?: { id?: string | null; title?: string | null; description?: string | null; image?: unknown } | null;
  error?: { code?: number; error_subcode?: number; type?: string; message?: string };
};

function credentialNote(): string {
  const id = process.env.FACEBOOK_APP_ID?.trim() ?? "";
  const secret = process.env.FACEBOOK_APP_SECRET?.trim() ?? "";
  if (!id && !secret) return "reader missing";
  if (!id || !secret) return `reader app ${id.length} secret ${secret.length}`;
  const hex = /^[0-9a-f]+$/i.test(secret);
  return `reader app ${id.length} secret ${secret.length} ${hex ? "hex" : "other"}`;
}

async function readGraph(url: string): Promise<{ page: GraphPage | null; error: "missing" | "rejected" | "empty" | null; note: string }> {
  const id = process.env.FACEBOOK_APP_ID?.trim();
  const secret = process.env.FACEBOOK_APP_SECRET?.trim();
  const shape = credentialNote();
  if (!id || !secret) return { page: null, error: "missing", note: shape };
  const token = `${id}|${secret}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  const steps: string[] = [shape];
  try {
    const posted = await graphCall("scrape", "https://graph.facebook.com/v21.0/", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ id: url, scrape: "true", access_token: token }),
    }, controller.signal);
    steps.push(posted.summary);
    if (posted.error === "rejected") return { page: null, error: "rejected", note: steps.join("; ") };
    const fromPost = pageFromGraph(posted.body);
    if (fromPost?.name) return { page: fromPost, error: null, note: steps.join("; ") };

    const lookup = new URL("https://graph.facebook.com/v21.0/");
    lookup.searchParams.set("id", url);
    lookup.searchParams.set("fields", "og_object{id,title,description}");
    lookup.searchParams.set("access_token", token);
    const read = await graphCall("lookup", lookup, { method: "GET" }, controller.signal);
    steps.push(read.summary);
    if (read.error === "rejected") return { page: null, error: "rejected", note: steps.join("; ") };
    let page = pageFromGraph(read.body);
    const objectId = read.body?.og_object?.id;
    if ((!page?.name || !page.image) && objectId && /^\d+$/.test(objectId)) {
      const photo = new URL(`https://graph.facebook.com/v21.0/${objectId}`);
      photo.searchParams.set("fields", "title,description,image");
      photo.searchParams.set("access_token", token);
      const extra = await graphCall("object", photo, { method: "GET" }, controller.signal);
      steps.push(extra.summary);
      if (extra.error !== "rejected") page = mergeGraphPage(page, pageFromGraph(extra.body));
    } else {
      steps.push("object skipped");
    }
    if (page?.name) return { page, error: null, note: steps.join("; ") };
    return { page: null, error: "empty", note: steps.join("; ") };
  } catch {
    steps.push("reader timeout");
    return { page: null, error: "empty", note: steps.join("; ") };
  } finally {
    clearTimeout(timer);
  }
}

async function graphCall(label: string, target: string | URL, init: RequestInit, signal: AbortSignal): Promise<{ body: GraphBody | null; error: "rejected" | "empty" | null; summary: string }> {
  const response = await fetch(target, { ...init, signal, cache: "no-store" });
  const body = await response.json().catch(() => null) as GraphBody | null;
  const error = body?.error?.code === 190 ? "rejected" : !response.ok || body?.error ? "empty" : null;
  return { body, error, summary: graphSummary(label, response.status, body) };
}

function graphSummary(label: string, status: number, body: GraphBody | null): string {
  if (!body) return `${label} ${status} not-json`;
  if (body.error) {
    const code = body.error.code ?? "?";
    const sub = body.error.error_subcode ? `/${body.error.error_subcode}` : "";
    const message = scrub(body.error.message ?? body.error.type ?? "");
    return `${label} ${status} code ${code}${sub}${message ? ` ${message}` : ""}`;
  }
  const title = scrub(body.title ?? body.og_object?.title ?? "");
  const keys = Object.keys(body).filter((key) => key !== "access_token").slice(0, 6).join(",");
  const image = firstImageUrl(body.image ?? body.og_object?.image) ? "image" : "no-image";
  return `${label} ${status}${body.success ? " success" : ""}${title ? ` title "${title}"` : " no-title"} ${image}${body.og_object?.id ? " og-id" : ""}${keys ? ` keys ${keys}` : ""}`;
}

function scrub(value: string): string {
  return value
    .replace(/access_token=[^&\s]+/gi, "access_token=redacted")
    .replace(/\b\d{6,}\|[A-Za-z0-9_\-|]+/g, "token")
    .replace(/[A-Fa-f0-9]{24,}/g, "hex")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function pageFromGraph(body: GraphBody | null): GraphPage | null {
  if (!body) return null;
  const og = body.og_object;
  const name = cleanName(body.title ?? og?.title ?? null);
  if (!name) return null;
  const about = cleanAbout(body.description ?? og?.description ?? null);
  return {
    name,
    about,
    city: cityFrom(name) ?? cityFrom(about ?? ""),
    image: safeImageUrl(firstImageUrl(body.image ?? og?.image)),
  };
}

function mergeGraphPage(current: GraphPage | null, extra: GraphPage | null): GraphPage | null {
  if (!current) return extra;
  if (!extra) return current;
  return {
    name: current.name ?? extra.name,
    about: current.about ?? extra.about,
    city: current.city ?? extra.city,
    image: current.image ?? extra.image,
  };
}

function firstImageUrl(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = firstImageUrl(item);
      if (found) return found;
    }
    return null;
  }
  if (value && typeof value === "object" && "url" in value && typeof value.url === "string") return value.url;
  return null;
}

async function readMicrolink(url: string): Promise<{ page: Pick<GroupPagePreview, "name" | "city" | "about" | "image"> | null; note: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const endpoint = new URL("https://api.microlink.io/");
    endpoint.searchParams.set("url", url);
    endpoint.searchParams.set("filter", "title,description,image");
    const response = await fetch(endpoint, {
      signal: controller.signal,
      cache: "no-store",
      headers: { accept: "application/json", "user-agent": PAGE_AGENT },
    });
    const body = await response.json().catch(() => null) as { status?: string; data?: { title?: string | null; description?: string | null; image?: string | { url?: string | null } | null } } | null;
    if (!response.ok || !body?.data) return { page: null, note: `microlink ${response.status} ${scrub(body?.status ?? "")}`.trim() };
    const data = body.data;
    const name = cleanName(data.title ?? null);
    if (!name) return { page: null, note: `microlink ${response.status} title "${scrub(data.title ?? "")}"` };
    const about = cleanAbout(data.description ?? null);
    const rawImage = typeof data.image === "string" ? data.image : data.image?.url;
    return { page: { name, about, city: cityFrom(name) ?? cityFrom(about ?? ""), image: safeImageUrl(rawImage ?? null) }, note: `microlink ${response.status}` };
  } catch {
    return { page: null, note: "microlink timeout" };
  } finally {
    clearTimeout(timer);
  }
}
