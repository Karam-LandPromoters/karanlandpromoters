create table if not exists public.substation_projects (
  id uuid primary key default gen_random_uuid(),
  project_name text not null unique,
  capacity_kv numeric,
  land_area_acres numeric,
  village text,
  taluk text,
  district text,
  state text,
  survey_numbers text,
  availability_status text,
  original_image_path text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint substation_projects_capacity_nonnegative check (capacity_kv is null or capacity_kv >= 0),
  constraint substation_projects_area_nonnegative check (land_area_acres is null or land_area_acres >= 0)
);

alter table public.substation_projects enable row level security;
revoke all on table public.substation_projects from anon, authenticated;
grant all on table public.substation_projects to service_role;

create or replace function public.set_substation_project_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_substation_project_updated_at on public.substation_projects;
create trigger set_substation_project_updated_at
before update on public.substation_projects
for each row execute function public.set_substation_project_updated_at();

insert into public.substation_projects (project_name)
values
  ('Substation Project 01'),
  ('Substation Project 02'),
  ('Substation Project 03'),
  ('Substation Project 04'),
  ('Substation Project 05'),
  ('Substation Project 06'),
  ('Substation Project 07'),
  ('Substation Project 08')
on conflict (project_name) do nothing;

create table if not exists public.substation_login_attempts (
  fingerprint text primary key,
  window_started_at timestamptz not null default now(),
  attempt_count integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.substation_login_attempts enable row level security;
revoke all on table public.substation_login_attempts from anon, authenticated;
grant all on table public.substation_login_attempts to service_role;
create index if not exists substation_login_attempts_updated_at_idx
  on public.substation_login_attempts (updated_at);

create or replace function public.consume_substation_login_attempt(p_fingerprint text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_attempt public.substation_login_attempts%rowtype;
begin
  if p_fingerprint is null or length(p_fingerprint) <> 64 then
    raise exception 'Invalid rate-limit fingerprint';
  end if;

  delete from public.substation_login_attempts
   where updated_at < now() - interval '24 hours';

  insert into public.substation_login_attempts (fingerprint)
  values (p_fingerprint)
  on conflict (fingerprint) do nothing;

  select *
    into current_attempt
    from public.substation_login_attempts
   where fingerprint = p_fingerprint
   for update;

  if current_attempt.locked_until is not null and current_attempt.locked_until > now() then
    return false;
  end if;

  if current_attempt.window_started_at <= now() - interval '15 minutes' then
    update public.substation_login_attempts
       set window_started_at = now(),
           attempt_count = 0,
           locked_until = null,
           updated_at = now()
     where fingerprint = p_fingerprint
     returning * into current_attempt;
  end if;

  if current_attempt.attempt_count >= 5 then
    update public.substation_login_attempts
       set locked_until = now() + interval '15 minutes',
           updated_at = now()
     where fingerprint = p_fingerprint;
    return false;
  end if;

  update public.substation_login_attempts
     set attempt_count = attempt_count + 1,
         locked_until = case when attempt_count + 1 >= 5 then now() + interval '15 minutes' else null end,
         updated_at = now()
   where fingerprint = p_fingerprint;

  return true;
end;
$$;

revoke all on function public.consume_substation_login_attempt(text) from public, anon, authenticated;
grant execute on function public.consume_substation_login_attempt(text) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'substation-photos',
  'substation-photos',
  false,
  20971520,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "substation photos are private" on storage.objects;
create policy "substation photos are private"
  on storage.objects
  as restrictive
  for all
  to anon, authenticated
  using (bucket_id <> 'substation-photos')
  with check (bucket_id <> 'substation-photos');
