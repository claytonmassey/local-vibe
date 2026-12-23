-- Shared planner store for groups, follows, plans, and other records that
-- previously lived only in a local file or a Vercel /tmp preview.
create table if not exists public.runtime_store (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);
