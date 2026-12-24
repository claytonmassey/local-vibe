export type DraftInput = {
  businessName: string;
  category: string;
  city: string;
  zip: string;
  offerings: string;
  audience?: string;
  serviceArea?: string;
  hours?: string;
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
  const lines = [
    `${input.themeName} for ${input.businessName}.`,
    "",
    `${input.businessName} is a ${input.category.toLowerCase()} business based in ${input.city} (${input.zip}).`,
    input.offerings.trim() ? `What we actually offer: ${input.offerings.trim()}` : "Offerings were not provided, so none are described here.",
    ...[
      input.audience?.trim() ? `Who it is for: ${input.audience.trim()}` : "",
      input.serviceArea?.trim() ? `Also works in: ${input.serviceArea.trim()}` : "",
      input.hours?.trim() ? `Hours: ${input.hours.trim()}` : "",
      input.contact?.trim() ? `How to reach them: ${input.contact.trim()}` : "",
    ].filter(Boolean),
    "",
    ownWords ? points.join("\n") : input.themePrompt,
  ];

  return {
    title: `${input.themeName} · ${input.businessName}`,
    body: lines.join("\n").trim(),
    reminders,
  };
}

export function cleanPostBody(body: string) {
  const kept = body.replace(/\r\n/g, "\n").split("\n").filter((line) => {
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
