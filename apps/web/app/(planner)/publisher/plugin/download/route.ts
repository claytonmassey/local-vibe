import { currentActor } from "@/lib/current";
import { packPluginZip } from "@/lib/plugin-zip";

export const dynamic = "force-dynamic";

export async function GET() {
  const actor = await currentActor();
  if (!actor) return new Response(null, { status: 307, headers: { location: "/login" } });
  if (!["publisher", "admin", "super_admin"].includes(actor.user.role)) {
    return Response.json({ error: { code: "forbidden", message: "Publisher access is required." } }, { status: 403 });
  }
  const zip = await packPluginZip();
  return new Response(new Uint8Array(zip), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": 'attachment; filename="posternia-group-capture.zip"',
      "cache-control": "private, no-store",
    },
  });
}
