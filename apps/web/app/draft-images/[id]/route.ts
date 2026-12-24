import { actorFromToken, actorOwnsDraft } from "@/lib/services";
import { readDraftImage } from "@/lib/draft-images";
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
  if (!actor?.business) return new Response(null, { status: 401 });
  await hydrateStore();
  const draft = readStore().drafts.find((item) => item.id === id && actorOwnsDraft(actor, item));
  if (!draft?.imageFile) return new Response(null, { status: 404 });
  const saved = await readDraftImage(id, draft.imageFile);
  if (!saved) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(saved.bytes), {
    headers: {
      "content-type": TYPES[saved.ext] ?? "application/octet-stream",
      "cache-control": "private, max-age=0, must-revalidate",
    },
  });
}
