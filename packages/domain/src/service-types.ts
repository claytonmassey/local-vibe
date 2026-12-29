const MAX_SERVICE_TYPES = 20;
const MAX_SERVICE_TYPE_LENGTH = 80;

export function parseServiceTypes(value: unknown): string[] {
  if (Array.isArray(value)) return uniqueServiceTypes(value.map((item) => String(item)));
  if (typeof value !== "string") return [];
  const trimmed = value.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) return uniqueServiceTypes(parsed.map((item) => String(item)));
    } catch {
      // Fall through to the line and comma list used by older profiles.
    }
  }
  return uniqueServiceTypes(trimmed.split(/\n|,/));
}

export function joinServiceTypes(value: unknown): string {
  return parseServiceTypes(value).join("\n");
}

export function serializeServiceTypes(value: unknown): string {
  return JSON.stringify(parseServiceTypes(value));
}

export const BUSINESS_CATEGORIES = [
  "Photography",
  "Bakery",
  "Landscaping",
  "Home services",
  "Retail",
  "Professional services",
  "Food",
  "Handmade",
] as const;

export const parseCategories = parseServiceTypes;
export const serializeCategories = serializeServiceTypes;

export function joinCategories(value: unknown): string {
  return parseCategories(value).join(", ");
}

export function displayCategories(value: unknown): string {
  return parseCategories(value).join(" · ");
}

function uniqueServiceTypes(values: string[]): string[] {
  const seen = new Set<string>();
  const types: string[] = [];
  for (const raw of values) {
    const item = raw.trim().replace(/\s+/g, " ").slice(0, MAX_SERVICE_TYPE_LENGTH);
    if (!item) continue;
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    types.push(item);
    if (types.length >= MAX_SERVICE_TYPES) break;
  }
  return types;
}
