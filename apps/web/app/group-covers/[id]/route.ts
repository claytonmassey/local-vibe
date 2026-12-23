import { readFile } from "node:fs/promises";
import { coverPath } from "@/lib/covers";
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
  ["#1e4a37", "#e7d7b2"],
  ["#5d6840", "#f3ecdf"],
  ["#8c4638", "#f6ead0"],
  ["#a67c3d", "#fbf7f1"],
  ["#132e23", "#d7e4dc"],
];

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[\w-]+$/.test(id)) return new Response(null, { status: 404 });
  await hydrateStore();
  const group = readStore().groups.find((item) => item.id === id);
  if (!group) return new Response(null, { status: 404 });
  const file = coverPath(id, group.coverFile);
  if (file) {
    try {
      const bytes = await readFile(file);
      return new Response(bytes, {
        headers: {
          "content-type": TYPES[group.coverFile ?? ""] ?? "application/octet-stream",
          "cache-control": "private, max-age=86400",
        },
      });
    } catch {
      // The saved file is gone. Fall through to the drawn cover.
    }
  }
  return new Response(drawnCover(group.name, group.city), {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "private, max-age=3600",
    },
  });
}

function drawnCover(name: string, city: string) {
  const [ground, ink] = PALETTES[hash(name + city) % PALETTES.length];
  const initials = name
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z]/g, "")[0] ?? "")
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "PL";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" role="img" aria-label="${escapeXml(name)}">
  <rect width="800" height="450" fill="${ground}"/>
  <circle cx="690" cy="60" r="150" fill="${ink}" opacity="0.16"/>
  <circle cx="70" cy="420" r="180" fill="${ink}" opacity="0.1"/>
  <text x="56" y="250" fill="${ink}" font-family="Georgia, 'Times New Roman', serif" font-size="132">${escapeXml(initials)}</text>
  <text x="60" y="360" fill="${ink}" font-family="Georgia, 'Times New Roman', serif" font-size="36">${escapeXml(city)}</text>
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
