import { checkPostAgainstRules, unsupportedClaims, type DraftInput, type DraftOutput, type RuleCheck } from "@marketmap/domain";

export type WrittenDraft = DraftOutput & { writer: "agent" | "template" };

const SYSTEM = [
  "You write Facebook group posts for one local business.",
  "Use only the facts in the user message. Do not add prices, discounts, testimonials, results, awards, years in business, or customer names.",
  "If a fact is missing, leave it out.",
  "Write in the requested tone, as a post the owner can paste into the group.",
  "Keep it between 70 and 150 words, in short paragraphs.",
  "No hashtags, markdown, or emoji unless the owner wrote them.",
  "Do not mention Posternia or that you are an AI.",
  "Follow the group conditions. If they forbid links, do not include a link.",
  'Reply with JSON only: {"title":"short label","body":"the post"}',
].join(" ");

const ASSIST_SYSTEM = [
  "You write Facebook group posts for one local business.",
  "Follow the owner's prompt and write the post they asked for.",
  "Use the business facts in the user message. If a current post is included, revise it to match the prompt.",
  "Do not add prices, discounts, testimonials, results, awards, years in business, or customer names unless the owner wrote them in the prompt or current post.",
  "If a fact is missing, leave it out.",
  "Write in the requested tone, as a post the owner can paste into the group.",
  "Keep it between 70 and 150 words, in short paragraphs.",
  "No hashtags, markdown, or emoji unless the owner wrote them.",
  "Do not mention Posternia or that you are an AI.",
  "Follow the group conditions. If they forbid links, do not include a link.",
  'Reply with JSON only: {"title":"short label","body":"the post"}',
].join(" ");

export async function writePost(input: DraftInput, fallback: DraftOutput): Promise<WrittenDraft> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) {
    return {
      ...fallback,
      writer: "template",
      reminders: [...fallback.reminders, "The writing agent is not connected yet. Add an OpenAI key, then generate again."],
    };
  }

  try {
    const text = await askAgent(key, input);
    const parsed = parsePost(text);
    const claims = unsupportedClaims(parsed.body, allowedFacts(input));
    if (!parsed.body.trim() || claims.length > 0) {
      return {
        ...fallback,
        writer: "template",
        reminders: [...fallback.reminders, "The agent added a claim that was not in your notes, so that draft was discarded."],
      };
    }
    return {
      title: parsed.title || fallback.title,
      body: parsed.body.trim(),
      reminders: [...fallback.reminders, "The agent wrote this from your saved facts. Read it before you post."],
      writer: "agent",
    };
  } catch (error) {
    if (error instanceof AgentAuthError) throw error;
    return {
      ...fallback,
      writer: "template",
      reminders: [...fallback.reminders, "The agent could not be reached, so this draft was assembled from your facts."],
    };
  }
}

export async function assistPost(input: DraftInput, prompt: string, currentBody?: string): Promise<WrittenDraft> {
  const fallback: DraftOutput = {
    title: `${input.themeName} · ${input.businessName}`,
    body: "",
    reminders: [],
  };
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) {
    return {
      ...fallback,
      writer: "template",
      reminders: ["The post writer is not connected yet. Add an OpenAI key, then try again."],
    };
  }
  try {
    const text = await askModel(key, ASSIST_SYSTEM, [
      factSheet({ ...input, talkingPoints: prompt }),
      `Owner prompt: ${prompt.trim()}`,
      currentBody?.trim() ? `Current post:\n${currentBody.trim()}` : "",
    ].filter(Boolean).join("\n"));
    const parsed = parsePost(text);
    const claims = unsupportedClaims(parsed.body, `${allowedFacts(input)}\n${prompt}\n${currentBody ?? ""}`);
    if (!parsed.body.trim() || claims.length > 0) {
      return {
        ...fallback,
        writer: "template",
        reminders: ["The post writer added a claim that was not in your prompt or business facts, so that post was discarded. Try a more specific prompt."],
      };
    }
    return {
      title: parsed.title || fallback.title,
      body: parsed.body.trim(),
      reminders: ["The post writer wrote this from your prompt. Read it before you post."],
      writer: "agent",
    };
  } catch (error) {
    if (error instanceof AgentAuthError) throw error;
    return {
      ...fallback,
      writer: "template",
      reminders: ["The post writer could not be reached. Try again."],
    };
  }
}

export type ModerationResult = RuleCheck & { source: "agent" | "rules" };

const MODERATE_SYSTEM = [
  "You moderate one Facebook group post against that group's recorded rules.",
  "Use only the rules and the post text in the user message. Do not invent rules.",
  "If a rule is unknown, say what is unknown. Do not ban a post for a rule that was not recorded.",
  "Fail the post when it clearly breaks a recorded rule, such as banned links, prices, sales pitches, or promotion on a day the group does not allow.",
  'Reply with JSON only: {"allowed":true,"summary":"one sentence","issues":[]}',
].join(" ");

export async function moderatePost(input: {
  body: string;
  groupName: string;
  promotionStatus: string;
  ruleSummary: string;
  conditions?: string | null;
  postingLabel?: string | null;
  date: string;
}): Promise<ModerationResult> {
  const fallback = { ...checkPostAgainstRules(input.body, input), source: "rules" as const };
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) {
    return {
      ...fallback,
      summary: `${fallback.summary} The AI moderator is not connected yet, so this check used the recorded rules.`,
    };
  }
  try {
    const text = await askModel(key, MODERATE_SYSTEM, [
      `Date: ${input.date}`,
      `Group: ${input.groupName}`,
      `Promotion status: ${input.promotionStatus}`,
      `Posting days: ${input.postingLabel || "Not stated."}`,
      `Rules: ${input.ruleSummary || "None recorded."}`,
      `Conditions: ${input.conditions || "None recorded."}`,
      `Post:\n${input.body}`,
    ].join("\n"));
    const parsed = parseModeration(text);
    if (!parsed) return fallback;
    return { ...parsed, source: "agent" };
  } catch (error) {
    if (error instanceof AgentAuthError) throw error;
    return {
      ...fallback,
      summary: `${fallback.summary} The AI moderator could not be reached, so this check used the recorded rules.`,
    };
  }
}

class AgentAuthError extends Error {}

export function isAgentAuthError(error: unknown): boolean {
  return error instanceof AgentAuthError;
}

async function askAgent(key: string, input: DraftInput): Promise<string> {
  return askModel(key, SYSTEM, factSheet(input));
}

async function askModel(key: string, system: string, user: string): Promise<string> {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL?.trim() || "gpt-6.2-sol",
      store: false,
      reasoning: { effort: "low" },
      input: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (response.status === 401 || response.status === 403) {
    throw new AgentAuthError("The writing agent rejected the API key.");
  }
  if (!response.ok) throw new Error(`agent ${response.status}`);
  return readOutput(await response.json());
}

function parseModeration(text: string): RuleCheck | null {
  const cleaned = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    const parsed = JSON.parse(cleaned) as { allowed?: unknown; summary?: unknown; issues?: unknown };
    if (typeof parsed.allowed !== "boolean" || typeof parsed.summary !== "string") return null;
    const issues = Array.isArray(parsed.issues) ? parsed.issues.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
    return { allowed: parsed.allowed, summary: parsed.summary.trim(), issues };
  } catch {
    return null;
  }
}

function factSheet(input: DraftInput): string {
  return [
    `Business: ${input.businessName}`,
    `Owner: ${input.ownerName?.trim() || "Not provided."}`,
    `Category: ${input.category}`,
    `Place: ${input.city} ${input.zip}`,
    `About: ${input.about?.trim() || "Not provided."}`,
    `Services: ${input.services?.trim() || "Not provided."}`,
    `Offerings: ${input.offerings.trim() || "Not provided."}`,
    `Who it is for: ${input.audience?.trim() || "Not provided."}`,
    `Also works in: ${input.serviceArea?.trim() || "Not provided."}`,
    `Hours: ${input.hours?.trim() || "Not provided."}`,
    `Website: ${input.website?.trim() || "Not provided."}`,
    `Phone: ${input.phone?.trim() || "Not provided."}`,
    `Email: ${input.email?.trim() || "Not provided."}`,
    `How to reach them: ${input.contact?.trim() || "Not provided."}`,
    `Do not add: ${input.boundaries?.trim() || "Nothing extra was listed."}`,
    `Tone: ${input.tone}`,
    `Theme: ${input.themeName}`,
    `Theme direction: ${input.themePrompt}`,
    `Owner notes: ${input.talkingPoints.trim() || "None."}`,
    `Group: ${input.groupName || "None selected."}`,
    `Group conditions: ${input.conditions || "None recorded. Do not assume a rule."}`,
  ].join("\n");
}

function allowedFacts(input: DraftInput): string {
  return [input.businessName, input.ownerName ?? "", input.category, input.city, input.zip, input.about ?? "", input.services ?? "", input.offerings, input.audience ?? "", input.serviceArea ?? "", input.hours ?? "", input.website ?? "", input.phone ?? "", input.email ?? "", input.contact ?? "", input.boundaries ?? "", input.tone, input.talkingPoints, input.groupName ?? "", input.conditions ?? ""].join("\n");
}

export function parsePost(text: string): { title: string; body: string } {
  const cleaned = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    const parsed = JSON.parse(cleaned) as { title?: unknown; body?: unknown };
    if (typeof parsed.body === "string") {
      return { title: typeof parsed.title === "string" ? parsed.title.trim() : "", body: parsed.body };
    }
  } catch {
    // The model sometimes returns the post itself.
  }
  return { title: "", body: cleaned };
}

function readOutput(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const record = payload as { output_text?: unknown; output?: unknown };
  if (typeof record.output_text === "string") return record.output_text;
  if (!Array.isArray(record.output)) return "";
  const chunks: string[] = [];
  for (const item of record.output) {
    if (!item || typeof item !== "object") continue;
    const content = (item as { content?: unknown }).content;
    if (typeof content === "string") chunks.push(content);
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (!part || typeof part !== "object") continue;
      const piece = part as { type?: string; text?: string };
      if (piece.type === "output_text" && typeof piece.text === "string") chunks.push(piece.text);
    }
  }
  return chunks.join("\n");
}
