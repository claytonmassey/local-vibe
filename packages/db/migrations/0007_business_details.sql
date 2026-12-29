alter table public.businesses add column if not exists owner_name text not null default '';
alter table public.businesses add column if not exists about text not null default '';
alter table public.businesses add column if not exists services text not null default '';
alter table public.businesses add column if not exists website text not null default '';
alter table public.businesses add column if not exists phone text not null default '';
alter table public.businesses add column if not exists email text not null default '';
