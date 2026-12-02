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
  reach: "group" | "login" | "unreachable" | "missing" | "rejected" | "blocked";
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
  const skipDirect = Boolean(process.env.VERCEL && relayConfigured());
  const agents = skipDirect ? [] : [PAGE_AGENT, CRAWLER];
  if (skipDirect) {
    notes.push("direct skipped");
    sawPage = true;
    sawLogin = true;
  }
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
  const relay = await fetchRelay(url);
  notes.push(relay.note);
  if (relay.html) {
    sawPage = true;
    const parsed = parseGroupPage(relay.html);
    if (parsed.name) {
      const page = { url, ...parsed, version: PREVIEW_VERSION, reach: "group" as const, debug: notes.join(" | ") };
      pageCache.set(url, { at: Date.now(), page });
      return page;
    }
    if (isLoginWall(relay.html)) sawLogin = true;
  }
  if (sawPage && sawLogin) {
    return {
      url,
      name: null,
      city: null,
      about: null,
      image: null,
      version: PREVIEW_VERSION,
      reach: "blocked",
      debug: notes.join(" | "),
    };
  }
  const fallback = await readMicrolink(url);
  notes.push(fallback.note);
  if (fallback.page?.name) {
    const page = { url, ...fallback.page, version: PREVIEW_VERSION, reach: "group" as const, debug: notes.join(" | ") };
    pageCache.set(url, { at: Date.now(), page });
    return page;
  }
  const reach = "unreachable" as const;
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
  return /<title[^>]*>\s*facebook\s*</i.test(html) || /log into facebook|log in to facebook/i.test(html);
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
  if (name.length < 2 || /^(facebook|error|log in|login|log in to facebook|log into facebook)$/i.test(name)) return null;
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

function scraperKey(): { key: string } | { note: string } {
  let raw = process.env.FACEBOOK_FETCH_URL?.trim() ?? "";
  raw = raw.replace(/^\uFEFF/, "").replace(/^curl\s+/i, "").trim();
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'")) || (raw.startsWith("`") && raw.endsWith("`"))) raw = raw.slice(1, -1).trim();
  if (!raw) raw = process.env.SCRAPERAPI_API_KEY?.trim() || process.env.SCRAPERAPI_KEY?.trim() || "";
  if (!raw) return { note: "relay missing" };
  const named = raw.match(/(?:^|[?&\s])api[_-]?key=([^&#\s"'<>]+)/i);
  if (named?.[1]) return { key: decodeKey(named[1]) };
  const proxy = raw.match(/scraperapi:([^@\s]+)@/i);
  if (proxy?.[1]) return { key: decodeKey(proxy[1]) };
  if (!raw.includes("://")) return { key: raw };
  try {
    const endpoint = new URL(raw.replaceAll("{url}", "https://example.com"));
    if (endpoint.password) return { key: decodeKey(endpoint.password) };
    const names = [...endpoint.searchParams.keys()].slice(0, 6).join(",") || "none";
    return { note: `relay unrecognized host ${endpoint.hostname} params ${names}` };
  } catch {
    return { note: `relay unrecognized len ${raw.length}` };
  }
}

function decodeKey(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function relayConfigured(): boolean {
  const found = scraperKey();
  return "key" in found;
}

function scraperRequest(key: string, pageUrl: string, render: boolean): string {
  const endpoint = new URL("https://api.scraperapi.com/");
  endpoint.searchParams.set("api_key", key);
  endpoint.searchParams.set("premium", "true");
  endpoint.searchParams.set("country_code", "us");
  if (render) endpoint.searchParams.set("render", "true");
  endpoint.searchParams.set("url", pageUrl);
  return endpoint.toString();
}

function groupTargets(canonical: string): { label: string; url: string; render: boolean; timeout: number }[] {
  const slug = new URL(canonical).pathname.split("/").filter(Boolean)[1] ?? "";
  return [
    { label: `mbasic /groups/${slug}`, url: `https://mbasic.facebook.com/groups/${slug}`, render: false, timeout: 12000 },
    { label: `about /groups/${slug}/about`, url: `https://www.facebook.com/groups/${slug}/about`, render: false, timeout: 12000 },
    { label: `render /groups/${slug}`, url: canonical, render: true, timeout: 28000 },
  ];
}

async function fetchRelay(url: string): Promise<{ html: string; note: string }> {
  const key = scraperKey();
  if ("note" in key) return { html: "", note: key.note };
  if (/facebook\.com$/i.test(new URL(url).hostname)) return { html: "", note: "relay skipped: ScraperAPI does not allow Facebook links" };
  const notes: string[] = [];
  let html = "";
  for (const attempt of groupTargets(url)) {
    const once = await fetchRelayOnce(scraperRequest(key.key, attempt.url, attempt.render), attempt.label, attempt.timeout);
    notes.push(once.note);
    if (once.html && parseGroupPage(once.html).name) return { html: once.html, note: notes.join("; ") };
    html = once.html;
    if (/ 401| 403/.test(once.note)) break;
  }
  return { html, note: notes.join("; ") };
}

async function fetchRelayOnce(target: string, mode: string, timeoutMs: number): Promise<{ html: string; note: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(target, {
      signal: controller.signal,
      redirect: "follow",
      cache: "no-store",
    });
    const html = (await response.text()).slice(0, 500_000);
    const rawTitle = html ? titleText(html) : null;
    const named = cleanName(rawTitle);
    const wall = html && !named && isLoginWall(html) ? " login" : "";
    const detail = named ?? (rawTitle ? scrub(rawTitle) : scrub(html.replace(/<[^>]+>/g, " ")));
    return { html, note: `relay ${mode} ${response.status} ${html.length}b${wall}${detail ? ` "${detail}"` : ""}` };
  } catch {
    return { html: "", note: `relay ${mode} timeout` };
  } finally {
    clearTimeout(timer);
  }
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

function scrub(value: string): string {
  return value
    .replace(/api_key=[^&\s]+/gi, "api_key=redacted")
    .replace(/access_token=[^&\s]+/gi, "access_token=redacted")
    .replace(/\b\d{6,}\|[A-Za-z0-9_\-|]+/g, "token")
    .replace(/[A-Fa-f0-9]{24,}/g, "hex")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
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
