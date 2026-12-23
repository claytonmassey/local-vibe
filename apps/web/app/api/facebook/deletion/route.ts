import { findDeletion, readFacebookUserId, recordFacebookDeletion } from "@/lib/facebook-deletion";
import { withSharedStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function statusUrl(request: Request, code: string) {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "localhost";
  const proto = request.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/deletion?code=${code}`;
}

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code");
  if (!code) {
    return Response.json({
      ok: true,
      detail: "Facebook sends a signed deletion request here. Open /deletion?code= to check one.",
    });
  }
  const record = await withSharedStore(() => findDeletion(code));
  if (!record) return Response.json({ error: "unknown_code" }, { status: 404 });
  return Response.json({ url: statusUrl(request, record.code), confirmation_code: record.code, status: record.status });
}

export async function POST(request: Request) {
  const secret = process.env.FACEBOOK_APP_SECRET?.trim();
  if (!secret) return Response.json({ error: "not_configured" }, { status: 503 });
  const form = await request.formData().catch(() => null);
  const signed = form?.get("signed_request");
  const userId = typeof signed === "string" ? readFacebookUserId(signed, secret) : null;
  if (!userId) return Response.json({ error: "invalid_signature" }, { status: 400 });
  const record = await withSharedStore(() => recordFacebookDeletion(userId));
  return Response.json({
    url: statusUrl(request, record.code),
    confirmation_code: record.code,
  });
}
