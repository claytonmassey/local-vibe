alter table public.businesses add column if not exists town text not null default '';
alter table public.businesses add column if not exists service_area text not null default '';
alter table public.businesses add column if not exists audience text not null default '';
alter table public.businesses add column if not exists hours text not null default '';
alter table public.businesses add column if not exists contact text not null default '';
alter table public.businesses add column if not exists boundaries text not null default '';
