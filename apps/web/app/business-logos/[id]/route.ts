import { actorFromToken } from "@/lib/services";
import { hasDatabase, listBusinessRecords } from "@/lib/accounts";
import { readBusinessLogo } from "@/lib/business-logos";
import { hydrateStore, readStore } from "@/lib/store";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[\w-]+$/.test(id)) return new Response(null, { status: 404 });
  const header = req.headers.get("authorization");
  const bearer = header?.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : null;
  const jar = await cookies();
  const actor = await actorFromToken(bearer || jar.get("mm_session")?.value || null);
  if (!actor) return new Response(null, { status: 401 });
  await hydrateStore();
  let logoFile = readStore().businesses.find((item) => item.id === id)?.logoFile ?? null;
  if (!logoFile && hasDatabase()) {
    logoFile = (await listBusinessRecords()).find((item) => item.id === id)?.logoFile ?? null;
  }
  if (!logoFile) return new Response(null, { status: 404 });
  const saved = await readBusinessLogo(id, logoFile);
  if (!saved) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(saved.bytes), {
    headers: {
      "content-type": TYPES[saved.ext] ?? "application/octet-stream",
      "cache-control": "private, max-age=0, must-revalidate",
    },
  });
}
