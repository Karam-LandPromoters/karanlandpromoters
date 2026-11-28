-- Each Substation receives its own server-side PBKDF2 password hash.
-- Existing records remain locked until an administrator sets an individual password.
alter table public.substation_projects
  add column if not exists password_hash text;

revoke all on table public.substation_projects from anon, authenticated;
grant all on table public.substation_projects to service_role;
