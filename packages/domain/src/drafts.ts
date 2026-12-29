export type DraftInput = {
  businessName: string;
  ownerName?: string;
  category: string;
  city: string;
  zip: string;
  about?: string;
  services?: string;
  offerings: string;
  audience?: string;
  serviceArea?: string;
  hours?: string;
  website?: string;
  phone?: string;
  email?: string;
  contact?: string;
  boundaries?: string;
  tone: string;
  themeName: string;
  themePrompt: string;
  talkingPoints: string;
  groupName?: string | null;
  conditions?: string | null;
};

export type DraftOutput = {
  title: string;
  body: string;
  reminders: string[];
};

export function composeDraft(input: DraftInput): DraftOutput {
  const reminders = [
    "Posternia does not post to Facebook. Copy the draft, open the group, and post it yourself.",
    "Only facts you entered are included. No offer, testimonial or result was added.",
  ];
  if (input.conditions) reminders.unshift(input.conditions);
  if (input.themeName === "Thankful Thursday" && !input.talkingPoints.trim()) {
    reminders.push("No testimonial was provided, so none was written.");
  }
  if (input.themeName === "Feature Friday" && !input.talkingPoints.trim()) {
    reminders.push("No consented customer or specific offer was provided, so the draft stays general.");
  }
  if (input.boundaries?.trim()) reminders.push(`Leave out: ${input.boundaries.trim()}`);

  const points = input.talkingPoints
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const ownWords = input.talkingPoints.trim();
  if (ownWords) {
    return {
      title: `${input.themeName} · ${input.businessName}`,
      body: points.join("\n"),
      reminders,
    };
  }

  const lines = [
    `${input.themeName} for ${input.businessName}.`,
    "",
    `${input.businessName} is a ${input.category.toLowerCase()} business based in ${input.city} (${input.zip}).`,
    ...[
      input.about?.trim() || "",
      input.services?.trim() ? `Services: ${input.services.trim().replace(/\n+/g, ", ")}` : "",
      input.offerings.trim() ? `What we actually offer: ${input.offerings.trim()}` : "Offerings were not provided, so none are described here.",
      input.audience?.trim() ? `Who it is for: ${input.audience.trim()}` : "",
      input.serviceArea?.trim() ? `Also works in: ${input.serviceArea.trim()}` : "",
      input.hours?.trim() ? `Hours: ${input.hours.trim()}` : "",
      input.website?.trim() ? `Website: ${input.website.trim()}` : "",
      input.phone?.trim() ? `Phone: ${input.phone.trim()}` : "",
      input.email?.trim() ? `Email: ${input.email.trim()}` : "",
      input.contact?.trim() ? `How to reach them: ${input.contact.trim()}` : "",
    ].filter(Boolean),
    "",
    input.themePrompt,
  ];

  return {
    title: `${input.themeName} · ${input.businessName}`,
    body: lines.join("\n").trim(),
    reminders,
  };
}

export function cleanPostBody(body: string | null | undefined) {
  const kept = (typeof body === "string" ? body : "").replace(/\r\n/g, "\n").split("\n").filter((line) => {
    const text = line.trim();
    if (!text) return true;
    if (/^notes from you:\s*$/i.test(text)) return false;
    if (/^written for .+\.\s*$/i.test(text)) return false;
    if (/^no group was selected\.\s*$/i.test(text)) return false;
    if (/^group conditions:\s*/i.test(text)) return false;
    if (/^confirm the group rules before posting\.\s*$/i.test(text)) return false;
    return true;
  });
  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

const POST_URL = /((?:https?:\/\/|www\.)[^\s]+)/gi;

export type PostTextPart = { kind: "text"; value: string } | { kind: "link"; value: string; href: string };

export function postLinkHref(raw: string) {
  const value = raw.replace(/[),.;!?]+$/g, "");
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

export function splitPostLinks(text: string): PostTextPart[] {
  const source = typeof text === "string" ? text : "";
  const parts: PostTextPart[] = [];
  let last = 0;
  for (const match of source.matchAll(POST_URL)) {
    const raw = match[0];
    const start = match.index ?? 0;
    const value = raw.replace(/[),.;!?]+$/g, "");
    if (!value) continue;
    if (start > last) parts.push({ kind: "text", value: source.slice(last, start) });
    parts.push({ kind: "link", value, href: postLinkHref(value) });
    const trailing = raw.slice(value.length);
    if (trailing) parts.push({ kind: "text", value: trailing });
    last = start + raw.length;
  }
  if (last < source.length) parts.push({ kind: "text", value: source.slice(last) });
  return parts.length ? parts : [{ kind: "text", value: source }];
}

export function postLinks(text: string) {
  return [...new Set(splitPostLinks(text).filter((part): part is Extract<PostTextPart, { kind: "link" }> => part.kind === "link").map((part) => part.href))];
}

export function escapePostHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function postHtml(text: string) {
  return splitPostLinks(text).map((part) => (
    part.kind === "link"
      ? `<a href="${escapePostHtml(part.href)}" target="_blank" rel="noreferrer">${escapePostHtml(part.value)}</a>`
      : escapePostHtml(part.value).replace(/\n/g, "<br>")
  )).join("");
}

export type RuleCheckInput = {
  promotionStatus: string;
  ruleSummary: string;
  conditions?: string | null;
};

export type RuleCheck = {
  allowed: boolean;
  summary: string;
  issues: string[];
};

export function checkPostAgainstRules(body: string, rules: RuleCheckInput): RuleCheck {
  const text = body.toLowerCase();
  const recorded = `${rules.ruleSummary} ${rules.conditions ?? ""}`.toLowerCase();
  const issues: string[] = [];
  if (rules.promotionStatus === "not_allowed" || /personal items only|business promotion is not allowed|promotions? (?:are|is) not allowed/.test(recorded)) {
    issues.push("This group does not allow business promotion.");
  }
  if (/(?:no|not|forbid|without|removed).{0,48}(?:link|url)|booking links?|direct booking/.test(recorded) && /https?:\/\/|www\./.test(text)) {
    issues.push("This group does not allow links in the post.");
  }
  if (/price lists?|no prices|prices are removed|do not (?:post|include) prices/.test(recorded) && /\$\s*\d|\bprice list\b|\bprices?\b/.test(text)) {
    issues.push("This group does not allow prices in the post.");
  }
  if (/value-first/.test(recorded) && /(?:book now|call now|limited time|%\s*off|discount)/.test(text)) {
    issues.push("This group asks for value-first posts, and this draft reads like a direct sales pitch.");
  }
  return {
    allowed: issues.length === 0,
    summary: issues.length ? "This post does not follow the recorded group rules." : "This post matches the recorded group rules.",
    issues,
  };
}

const CLAIM = /(?:\b\d+\s*%|\$\s*\d+|\b(?:percent off|testimonial|discount code|coupon|guaranteed)\b)/gi;

export function unsupportedClaims(body: string, allowed: string): string[] {
  const source = allowed.toLowerCase();
  const found = new Set<string>();
  for (const match of body.matchAll(CLAIM)) {
    const token = match[0].toLowerCase();
    if (!source.includes(token)) found.add(token);
  }
  return [...found];
}
