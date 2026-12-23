-- Reminder delivery choices live with the business, next to reminders_opt_in.
-- The API also adds these columns on startup when they are missing.

alter table public.businesses add column if not exists notification_time text not null default '08:00';
alter table public.businesses add column if not exists notify_windows boolean not null default true;
alter table public.businesses add column if not exists notify_personal boolean not null default true;
