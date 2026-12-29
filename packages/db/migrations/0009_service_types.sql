alter table public.businesses add column if not exists service_types text not null default '[]';
