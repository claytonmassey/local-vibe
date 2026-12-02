create table if not exists deletion_requests (
  code text primary key,
  facebook_user_id text not null,
  status text not null check (status in ('removed', 'no_account')),
  created_at timestamptz not null default now()
);
