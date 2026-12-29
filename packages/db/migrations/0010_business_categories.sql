alter table public.businesses add column if not exists categories text not null default '[]';
