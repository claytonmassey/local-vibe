import { readGroupCover } from "@/lib/covers";
import { hydrateStore, readStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

const PALETTES = [
  ["#111111", "#ffffff"],
  ["#262626", "#f5f5f5"],
  ["#404040", "#ffffff"],
  ["#171717", "#e5e5e5"],
  ["#000000", "#d4d4d4"],
];

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[\w-]+$/.test(id)) return new Response(null, { status: 404 });
  await hydrateStore();
  const group = readStore().groups.find((item) => item.id === id);
  if (!group) return new Response(null, { status: 404 });
  const avatar = new URL(req.url).searchParams.get("avatar") === "1";
  const saved = await readGroupCover(id, group.coverFile);
  if (saved) {
    return new Response(new Uint8Array(saved.bytes), {
      headers: {
        "content-type": TYPES[saved.ext] ?? "application/octet-stream",
        "cache-control": "private, max-age=86400",
      },
    });
  }
  return new Response(avatar ? drawnAvatar(group.name, group.city) : drawnCover(group.name, group.city), {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "private, max-age=0, must-revalidate",
    },
  });
}

function coverInitials(name: string) {
  return name
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z]/g, "")[0] ?? "")
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "PL";
}

function drawnAvatar(name: string, city: string) {
  const [ground, ink] = PALETTES[hash(name + city) % PALETTES.length];
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" role="img" aria-label="${escapeXml(name)}">
  <rect width="80" height="80" fill="${ground}"/>
  <text x="40" y="48" text-anchor="middle" fill="${ink}" font-family="Helvetica, Arial, sans-serif" font-size="28" font-weight="700">${escapeXml(coverInitials(name))}</text>
</svg>`;
}

function drawnCover(name: string, city: string) {
  const [ground, ink] = PALETTES[hash(name + city) % PALETTES.length];
  const initials = coverInitials(name);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" role="img" aria-label="${escapeXml(name)}">
  <rect width="800" height="450" fill="${ground}"/>
  <circle cx="690" cy="60" r="150" fill="${ink}" opacity="0.16"/>
  <circle cx="70" cy="420" r="180" fill="${ink}" opacity="0.1"/>
  <text x="400" y="214" text-anchor="middle" fill="${ink}" font-family="Helvetica, Arial, sans-serif" font-size="84" font-weight="700">${escapeXml(initials)}</text>
  <text x="400" y="258" text-anchor="middle" fill="${ink}" font-family="Helvetica, Arial, sans-serif" font-size="26">${escapeXml(city)}</text>
</svg>`;
}

function hash(value: string) {
  let total = 0;
  for (const char of value) total = (total + char.charCodeAt(0) * 17) % 997;
  return total;
}

function escapeXml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char] ?? char);
}
