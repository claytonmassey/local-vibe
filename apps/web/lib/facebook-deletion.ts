import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getPool } from "./accounts";
import { updateStore } from "./store";

export type DeletionStatus = "removed" | "no_account";

type DeletionRecord = { code: string; status: DeletionStatus; createdAt: string };

function decode(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  return Buffer.from(padded + pad, "base64");
}

export function readFacebookUserId(signedRequest: string, secret: string): string | null {
  const [encodedSig, payload] = signedRequest.split(".");
  if (!encodedSig || !payload) return null;
  const signature = decode(encodedSig);
  const expected = createHmac("sha256", secret).update(payload).digest();
  if (signature.length !== expected.length || !timingSafeEqual(signature, expected)) return null;
  let data: { algorithm?: string; user_id?: string };
  try {
    data = JSON.parse(decode(payload).toString("utf8")) as { algorithm?: string; user_id?: string };
  } catch {
    return null;
  }
  if (data.algorithm !== "HMAC-SHA256" || !data.user_id) return null;
  return data.user_id;
}

async function ensureTable() {
  const db = getPool();
  if (!db) return null;
  await db.query(
    `create table if not exists public.deletion_requests (
      code text primary key,
      facebook_user_id text not null,
      status text not null,
      created_at timestamptz not null default now()
    )`,
  );
  return db;
}

export async function recordFacebookDeletion(facebookUserId: string): Promise<DeletionRecord> {
  const code = randomBytes(16).toString("hex");
  const createdAt = new Date().toISOString();
  let status: DeletionStatus = "no_account";
  const db = await ensureTable();
  if (db) {
    const found = await db.query<{ id: string }>(`select id from public.users where provider_subject = $1`, [facebookUserId]);
    const userId = found.rows[0]?.id;
    if (userId) {
      await db.query(`delete from public.businesses where owner_id = $1`, [userId]);
      await db.query(`delete from public.sessions where user_id = $1`, [userId]);
      await db.query(`delete from public.users where id = $1`, [userId]);
      status = "removed";
    }
    await db.query(
      `insert into public.deletion_requests (code, facebook_user_id, status, created_at) values ($1, $2, $3, $4)`,
      [code, facebookUserId, status, createdAt],
    );
    return { code, status, createdAt };
  }
  updateStore((store) => {
    store.deletionRequests = store.deletionRequests ?? [];
    store.deletionRequests.push({ code, facebookUserId, status, createdAt });
  });
  return { code, status, createdAt };
}

export async function findDeletion(code: string): Promise<DeletionRecord | null> {
  if (!/^[a-f0-9]{32}$/.test(code)) return null;
  const db = await ensureTable();
  if (db) {
    const result = await db.query<{ code: string; status: DeletionStatus; created_at: Date }>(
      `select code, status, created_at from public.deletion_requests where code = $1`,
      [code],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { code: row.code, status: row.status, createdAt: row.created_at.toISOString() };
  }
  const match = updateStore((store) => (store.deletionRequests ?? []).find((item) => item.code === code) ?? null);
  return match ? { code: match.code, status: match.status, createdAt: match.createdAt } : null;
}
