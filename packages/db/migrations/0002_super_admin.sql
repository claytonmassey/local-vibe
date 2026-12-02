-- Super admins can approve member groups and grant the admin role.

alter table public.users drop constraint if exists users_role_check;
alter table public.users add constraint users_role_check
  check (role in ('buyer', 'researcher', 'publisher', 'admin', 'super_admin'));
