alter table public.businesses add column if not exists logo_file text;

create table if not exists public.business_logos (
  business_id text primary key,
  ext text not null,
  bytes bytea not null,
  updated_at timestamptz not null default now()
);
