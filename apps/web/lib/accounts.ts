import { Pool } from "pg";
import { parseCategories, parseServiceTypes, serializeCategories, serializeServiceTypes } from "@marketmap/domain";
import { withNotificationSettings, type Business, type Role, type User } from "./model";

type Sql = Pool;

const globalPool = globalThis as unknown as {
  __marketmapPool?: Pool;
  __posterniaNotifyColumns?: Promise<void>;
  __posterniaProfileColumns?: Promise<void>;
};

export function ensureNotificationColumns(): Promise<void> {
  const db = getPool();
  if (!db) return Promise.resolve();
  if (!globalPool.__posterniaNotifyColumns) {
    const pending = (async () => {
      await db.query(`alter table public.businesses add column if not exists notification_time text not null default '08:00'`);
      await db.query(`alter table public.businesses add column if not exists notify_windows boolean not null default true`);
      await db.query(`alter table public.businesses add column if not exists notify_personal boolean not null default true`);
    })().catch((error: unknown) => {
      globalPool.__posterniaNotifyColumns = undefined;
      throw error;
    });
    globalPool.__posterniaNotifyColumns = pending;
  }
  if (!globalPool.__posterniaProfileColumns) {
    const pending = (async () => {
      await globalPool.__posterniaNotifyColumns;
      await db.query(`alter table public.businesses add column if not exists town text not null default ''`);
      await db.query(`alter table public.businesses add column if not exists service_area text not null default ''`);
      await db.query(`alter table public.businesses add column if not exists audience text not null default ''`);
      await db.query(`alter table public.businesses add column if not exists hours text not null default ''`);
      await db.query(`alter table public.businesses add column if not exists contact text not null default ''`);
      await db.query(`alter table public.businesses add column if not exists boundaries text not null default ''`);
      await db.query(`alter table public.businesses add column if not exists owner_name text not null default ''`);
      await db.query(`alter table public.businesses add column if not exists about text not null default ''`);
      await db.query(`alter table public.businesses add column if not exists services text not null default ''`);
      await db.query(`alter table public.businesses add column if not exists website text not null default ''`);
      await db.query(`alter table public.businesses add column if not exists phone text not null default ''`);
      await db.query(`alter table public.businesses add column if not exists email text not null default ''`);
      await db.query(`alter table public.businesses add column if not exists logo_file text`);
      await db.query(`alter table public.businesses add column if not exists service_types text not null default '[]'`);
      await db.query(`alter table public.businesses add column if not exists categories text not null default '[]'`);
    })().catch((error: unknown) => {
      globalPool.__posterniaProfileColumns = undefined;
      throw error;
    });
    globalPool.__posterniaProfileColumns = pending;
  }
  return globalPool.__posterniaProfileColumns;
}

function databaseConfig() {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) return null;
  const url = new URL(raw);
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
    max: 8,
    ssl: { rejectUnauthorized: false },
  };
}

export function hasDatabase(): boolean {
  return Boolean(databaseConfig());
}

export function getPool(): Sql | null {
  const config = databaseConfig();
  if (!config) return null;
  if (!globalPool.__marketmapPool) globalPool.__marketmapPool = new Pool(config);
  return globalPool.__marketmapPool;
}

type ActorRow = {
  id: string;
  email: string;
  name: string;
  role: Role;
  business_id: string | null;
  business_name: string | null;
  category: string | null;
  categories: string | null;
  zip: string | null;
  time_zone: string | null;
  offerings: string | null;
  town: string | null;
  owner_name: string | null;
  about: string | null;
  services: string | null;
  service_types: string | null;
  audience: string | null;
  service_area: string | null;
  hours: string | null;
  website: string | null;
  phone: string | null;
  business_email: string | null;
  logo_file: string | null;
  contact: string | null;
  boundaries: string | null;
  tone: string | null;
  reminders_opt_in: boolean | null;
  notification_time: string | null;
  notify_windows: boolean | null;
  notify_personal: boolean | null;
};

function businessFrom(row: ActorRow): Business | null {
  if (!row.business_id || !row.business_name || !row.category || !row.zip || !row.time_zone || !row.tone) return null;
  return withNotificationSettings({
    id: row.business_id,
    ownerId: row.id,
    ownerName: row.owner_name ?? "",
    name: row.business_name,
    category: row.category,
    categories: parseCategories(row.categories && row.categories !== "[]" ? row.categories : row.category),
    town: row.town ?? "",
    zip: row.zip,
    timeZone: row.time_zone,
    about: row.about ?? "",
    services: row.services ?? "",
    serviceTypes: parseServiceTypes(row.service_types && row.service_types !== "[]" ? row.service_types : row.services),
    offerings: row.offerings ?? "",
    audience: row.audience ?? "",
    serviceArea: row.service_area ?? "",
    hours: row.hours ?? "",
    website: row.website ?? "",
    phone: row.phone ?? "",
    email: row.business_email ?? "",
    logoFile: row.logo_file || null,
    contact: row.contact ?? "",
    boundaries: row.boundaries ?? "",
    tone: row.tone,
    remindersOptIn: Boolean(row.reminders_opt_in),
    notificationTime: row.notification_time ?? "08:00",
    notifyWindows: row.notify_windows !== false,
    notifyPersonal: row.notify_personal !== false,
  });
}

export async function findAccount(token: string): Promise<{ user: User; business: Business | null } | null> {
  const db = getPool();
  if (!db) return null;
  await ensureNotificationColumns();
  const result = await db.query<ActorRow>(
    `select u.id, u.email, u.name, u.role,
            b.id as business_id, b.name as business_name, b.category, b.categories, b.zip, b.time_zone,
            b.offerings, b.town, b.owner_name, b.about, b.services, b.service_types, b.audience, b.service_area, b.hours, b.website, b.phone, b.email as business_email, b.logo_file, b.contact, b.boundaries,
            b.tone, b.reminders_opt_in, b.notification_time, b.notify_windows, b.notify_personal
     from public.sessions s
     join public.users u on u.id = s.user_id
     left join public.businesses b on b.owner_id = u.id
     where s.token = $1`,
    [token],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    user: { id: row.id, email: row.email, name: row.name, role: row.role, passwordHash: null },
    business: businessFrom(row),
  };
}

export async function findUserByEmail(email: string): Promise<(User & { passwordHash: string | null }) | null> {
  const db = getPool();
  if (!db) return null;
  const result = await db.query<{ id: string; email: string; name: string; role: Role; password_hash: string | null }>(
    `select id, email, name, role, password_hash from public.users where email = $1`,
    [email],
  );
  const row = result.rows[0];
  if (!row) return null;
  return { id: row.id, email: row.email, name: row.name, role: row.role, passwordHash: row.password_hash };
}

export async function findUserById(id: string): Promise<(User & { passwordHash: string | null }) | null> {
  const db = getPool();
  if (!db) return null;
  const result = await db.query<{ id: string; email: string; name: string; role: Role; password_hash: string | null }>(
    `select id, email, name, role, password_hash from public.users where id = $1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) return null;
  return { id: row.id, email: row.email, name: row.name, role: row.role, passwordHash: row.password_hash };
}

export type BusinessRecord = {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  category: string;
  categories: string[];
  town: string;
  zip: string;
  about: string;
  services: string;
  serviceTypes: string[];
  offerings: string;
  audience: string;
  serviceArea: string;
  hours: string;
  website: string;
  phone: string;
  email: string;
  logoFile: string | null;
};

export async function listBusinessRecords(): Promise<BusinessRecord[]> {
  const db = getPool();
  if (!db) return [];
  await ensureNotificationColumns();
  const result = await db.query<{
    id: string;
    owner_id: string;
    owner_name: string | null;
    name: string;
    category: string;
    categories: string | null;
    town: string | null;
    zip: string | null;
    about: string | null;
    services: string | null;
    service_types: string | null;
    offerings: string | null;
    audience: string | null;
    service_area: string | null;
    hours: string | null;
    website: string | null;
    phone: string | null;
    email: string | null;
    logo_file: string | null;
    profile_owner_name: string | null;
  }>(
    `select b.id, b.owner_id, u.name as owner_name, b.owner_name as profile_owner_name, b.name, b.category, b.categories, b.town, b.zip,
            b.about, b.services, b.service_types, b.offerings, b.audience, b.service_area, b.hours, b.website, b.phone, b.email, b.logo_file
     from public.businesses b
     left join public.users u on u.id = b.owner_id
     order by lower(b.name)`,
  );
  return result.rows.map((row) => ({
    id: row.id,
    ownerId: row.owner_id,
    ownerName: row.profile_owner_name?.trim() || row.owner_name?.trim() || "",
    name: row.name,
    category: row.category ?? "",
    categories: parseCategories(row.categories && row.categories !== "[]" ? row.categories : row.category),
    town: row.town ?? "",
    zip: row.zip ?? "",
    about: row.about ?? "",
    services: row.services ?? "",
    serviceTypes: parseServiceTypes(row.service_types && row.service_types !== "[]" ? row.service_types : row.services),
    offerings: row.offerings ?? "",
    audience: row.audience ?? "",
    serviceArea: row.service_area ?? "",
    hours: row.hours ?? "",
    website: row.website ?? "",
    phone: row.phone ?? "",
    email: row.email ?? "",
    logoFile: row.logo_file || null,
  }));
}

export async function listAllUsers(): Promise<Array<{ id: string; email: string; name: string; role: Role }>> {
  const db = getPool();
  if (!db) return [];
  const result = await db.query<{ id: string; email: string; name: string; role: Role }>(
    `select id, email, name, role from public.users order by lower(name), email`,
  );
  return result.rows;
}

export async function updateUserRole(userId: string, role: Role): Promise<void> {
  const db = getPool();
  if (!db) return;
  await db.query(`update public.users set role = $2 where id = $1`, [userId, role]);
}

export async function listUsersWithRoles(roles: Role[]): Promise<Array<{ id: string; email: string; name: string; role: Role }>> {
  const db = getPool();
  if (!db) return [];
  const result = await db.query<{ id: string; email: string; name: string; role: Role }>(
    `select id, email, name, role from public.users where role = any($1::text[]) order by email`,
    [roles],
  );
  return result.rows;
}

export async function insertUser(user: User): Promise<void> {
  const db = getPool();
  if (!db) return;
  await db.query(
    `insert into public.users (id, email, name, role, password_hash) values ($1, $2, $3, $4, $5)`,
    [user.id, user.email, user.name, user.role, user.passwordHash],
  );
}

export async function updateUserName(userId: string, name: string): Promise<void> {
  const db = getPool();
  if (!db) return;
  await db.query(`update public.users set name = $2 where id = $1`, [userId, name]);
}

export async function insertSession(token: string, userId: string): Promise<void> {
  const db = getPool();
  if (!db) return;
  await db.query(`insert into public.sessions (token, user_id) values ($1, $2)`, [token, userId]);
}

export async function deleteSession(token: string): Promise<void> {
  const db = getPool();
  if (!db) return;
  await db.query(`delete from public.sessions where token = $1`, [token]);
}

export async function userHasBusiness(userId: string): Promise<boolean> {
  const db = getPool();
  if (!db) return false;
  const result = await db.query(`select 1 from public.businesses where owner_id = $1 limit 1`, [userId]);
  return result.rowCount !== null && result.rowCount > 0;
}

export async function saveBusinessRecord(business: Business): Promise<void> {
  const db = getPool();
  if (!db) return;
  await ensureNotificationColumns();
  const record = withNotificationSettings(business);
  await db.query(
    `insert into public.businesses (
       id, owner_id, owner_name, name, category, categories, town, zip, time_zone, about, services, service_types, offerings, audience, service_area, hours,
       website, phone, email, logo_file, contact, boundaries, tone, reminders_opt_in, notification_time, notify_windows, notify_personal
     )
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
     on conflict (owner_id) do update set
       id = excluded.id,
       owner_name = excluded.owner_name,
       name = excluded.name,
       category = excluded.category,
       categories = excluded.categories,
       town = excluded.town,
       zip = excluded.zip,
       time_zone = excluded.time_zone,
       about = excluded.about,
       services = excluded.services,
       service_types = excluded.service_types,
       offerings = excluded.offerings,
       audience = excluded.audience,
       service_area = excluded.service_area,
       hours = excluded.hours,
       website = excluded.website,
       phone = excluded.phone,
       email = excluded.email,
       logo_file = excluded.logo_file,
       contact = excluded.contact,
       boundaries = excluded.boundaries,
       tone = excluded.tone,
       reminders_opt_in = excluded.reminders_opt_in,
       notification_time = excluded.notification_time,
       notify_windows = excluded.notify_windows,
       notify_personal = excluded.notify_personal`,
    [
      record.id,
      record.ownerId,
      record.ownerName,
      record.name,
      record.category,
      serializeCategories(record.categories),
      record.town,
      record.zip,
      record.timeZone,
      record.about,
      record.services,
      serializeServiceTypes(record.serviceTypes),
      record.offerings,
      record.audience,
      record.serviceArea,
      record.hours,
      record.website,
      record.phone,
      record.email,
      record.logoFile,
      record.contact,
      record.boundaries,
      record.tone,
      record.remindersOptIn,
      record.notificationTime,
      record.notifyWindows,
      record.notifyPersonal,
    ],
  );
}
