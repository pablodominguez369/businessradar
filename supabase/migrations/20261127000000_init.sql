-- Business Radar: initial schema, helper functions and Row Level Security.
-- Apply with: supabase db push   (or paste into the SQL editor of the project)

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('admin', 'collaborator');
create type public.confidence_level as enum ('high', 'medium', 'low');
create type public.prospect_stage as enum ('pending', 'contacted', 'interested', 'client', 'discarded');
create type public.list_permission as enum ('view', 'edit');
create type public.activity_type as enum ('call', 'email', 'meeting');
create type public.search_mode as enum ('quick', 'advanced');
create type public.search_status as enum ('running', 'completed', 'partial', 'stopped', 'failed');
create type public.duplicate_status as enum ('pending', 'merged', 'dismissed');

-- ---------------------------------------------------------------------------
-- Generic updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  role public.user_role not null default 'collaborator',
  activated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Creates the profile for every new auth user.
-- The very first user of the project becomes admin; everyone else is a collaborator.
-- Public sign-ups must be DISABLED in Supabase Auth settings (invite-only app).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_first boolean;
begin
  select not exists (select 1 from public.profiles) into is_first;
  insert into public.profiles (id, email, full_name, role, activated_at)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'full_name',
    case when is_first then 'admin'::public.user_role else 'collaborator'::public.user_role end,
    case when is_first then now() else null end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Global settings (single row): scoring weights and source configuration
-- ---------------------------------------------------------------------------
create table public.app_settings (
  id smallint primary key default 1 check (id = 1),
  scoring_weights jsonb not null default '{
    "no_website": 35,
    "outdated_website": 20,
    "mobile_issues": 20,
    "no_https": 10,
    "maintenance_need": 15,
    "ecommerce_need": 10,
    "app_need": 10,
    "process_improvement": 5,
    "growth_signals": 5,
    "contact_available": 10
  }'::jsonb,
  sources jsonb not null default '{
    "osm_overpass": {"enabled": true},
    "osm_nominatim": {"enabled": true},
    "website_check": {"enabled": true}
  }'::jsonb,
  ai jsonb not null default '{"ollama_enabled": false, "ollama_url": "http://localhost:11434", "ollama_model": "llama3.1"}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

insert into public.app_settings (id) values (1);

create trigger app_settings_updated_at before update on public.app_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Companies (prospects). Cumulative base shared through lists.
-- ---------------------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,

  name text not null,
  sector text,
  -- Internal sector catalog id (src/lib/domain/sectors.ts) used by the recommendation rules
  sector_id text,
  address text,
  city text,
  province text,
  postal_code text,
  lat double precision,
  lng double precision,
  website text,
  socials text[] not null default '{}',
  phone text,
  email text,
  opened_at date,
  rating numeric(2, 1) check (rating is null or (rating >= 0 and rating <= 5)),
  review_count integer check (review_count is null or review_count >= 0),

  -- Automatic opportunity score (0-100). Never edited by hand: see column grants below.
  score integer not null default 0 check (score between 0 and 100),
  score_factors jsonb not null default '[]'::jsonb,
  confidence public.confidence_level not null default 'low',
  -- [{ "code": "no_website", "label": "...", "kind": "fact" | "inference", "evidence": "...", "source": "..." }]
  signals jsonb not null default '[]'::jsonb,
  recommended_services text[] not null default '{}',
  recommendation_reason text,
  proposal text,

  primary_source text not null,
  -- [{ "source": "osm_overpass", "ref": "node/123", "checked_at": "..." }]
  sources jsonb not null default '[]'::jsonb,
  source_ref text,
  checked_at timestamptz not null default now(),
  verified boolean not null default false,
  -- Fields that could not be verified, e.g. {"phone","email"}
  unverified_fields text[] not null default '{}',

  stage public.prospect_stage not null default 'pending',
  is_saved boolean not null default false,
  possibly_inactive boolean not null default false,
  merged_into uuid references public.companies (id) on delete set null,

  -- Normalized keys for duplicate detection (filled by trigger)
  name_key text,
  phone_key text,
  domain_key text,

  -- Main results require: name, location and at least one contact (phone, email or website)
  is_complete boolean generated always as (
    name is not null
    and length(trim(name)) > 0
    and ((lat is not null and lng is not null) or coalesce(length(trim(address)), 0) > 0 or coalesce(length(trim(city)), 0) > 0)
    and (coalesce(length(trim(phone)), 0) > 0 or coalesce(length(trim(email)), 0) > 0 or coalesce(length(trim(website)), 0) > 0)
  ) stored,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index companies_owner_idx on public.companies (owner_id);
create index companies_score_idx on public.companies (score desc);
create index companies_stage_idx on public.companies (stage);
create index companies_name_trgm_idx on public.companies using gin (name_key extensions.gin_trgm_ops);
create index companies_phone_key_idx on public.companies (phone_key) where phone_key is not null;
create index companies_domain_key_idx on public.companies (domain_key) where domain_key is not null;
create unique index companies_owner_source_ref_idx on public.companies (owner_id, primary_source, source_ref)
  where source_ref is not null;

create or replace function public.companies_normalize_keys()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name_key := lower(extensions.unaccent('extensions.unaccent'::regdictionary, regexp_replace(coalesce(new.name, ''), '\s+', ' ', 'g')));
  new.phone_key := nullif(right(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), 9), '');
  new.domain_key := nullif(
    lower(regexp_replace(regexp_replace(coalesce(new.website, ''), '^(https?://)?(www\.)?', ''), '[/?#].*$', '')),
    ''
  );
  return new;
end;
$$;

create trigger companies_normalize before insert or update of name, phone, website on public.companies
  for each row execute function public.companies_normalize_keys();

create trigger companies_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Favorites (per user)
-- ---------------------------------------------------------------------------
create table public.favorites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, company_id)
);

-- ---------------------------------------------------------------------------
-- Lists, members and items
-- ---------------------------------------------------------------------------
create table public.lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  description text,
  -- 'sector' | 'city' | 'service' | 'custom'
  kind text not null default 'custom' check (kind in ('sector', 'city', 'service', 'custom')),
  -- Optional expiry: once passed, members lose access (owner and admins keep it to delete/renew).
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index lists_owner_idx on public.lists (owner_id);

create trigger lists_updated_at before update on public.lists
  for each row execute function public.set_updated_at();

create table public.list_members (
  list_id uuid not null references public.lists (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  permission public.list_permission not null default 'view',
  created_at timestamptz not null default now(),
  primary key (list_id, user_id)
);

create index list_members_user_idx on public.list_members (user_id);

create table public.list_items (
  list_id uuid not null references public.lists (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  added_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (list_id, company_id)
);

create index list_items_company_idx on public.list_items (company_id);

-- ---------------------------------------------------------------------------
-- CRM: notes, commercial activities, tasks
-- ---------------------------------------------------------------------------
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index notes_company_idx on public.notes (company_id);

create trigger notes_updated_at before update on public.notes
  for each row execute function public.set_updated_at();

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  type public.activity_type not null,
  summary text not null,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index activities_company_idx on public.activities (company_id, occurred_at desc);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  company_id uuid references public.companies (id) on delete cascade,
  title text not null,
  details text,
  due_at timestamptz,
  remind_at timestamptz,
  done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tasks_owner_idx on public.tasks (owner_id, done, due_at);

create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Searches and their results
-- ---------------------------------------------------------------------------
create table public.searches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  mode public.search_mode not null,
  params jsonb not null,
  sources text[] not null,
  target_count integer not null check (target_count between 1 and 500),
  found_count integer not null default 0,
  incomplete_count integer not null default 0,
  status public.search_status not null default 'running',
  stop_reason text,
  -- Requests consumed per source, e.g. {"osm_overpass": 1, "osm_nominatim": 1, "website_check": 42}
  usage jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index searches_owner_idx on public.searches (owner_id, created_at desc);

create table public.search_results (
  search_id uuid not null references public.searches (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  -- State of the company before this search, to flag "ya guardado" / "ya contactado"
  was_saved boolean not null default false,
  was_contacted boolean not null default false,
  primary key (search_id, company_id)
);

create index search_results_company_idx on public.search_results (company_id);

-- ---------------------------------------------------------------------------
-- Duplicate candidates (doubtful matches the user must review)
-- ---------------------------------------------------------------------------
create table public.duplicate_candidates (
  id uuid primary key default gen_random_uuid(),
  company_a uuid not null references public.companies (id) on delete cascade,
  company_b uuid not null references public.companies (id) on delete cascade,
  reason text not null,
  similarity numeric(4, 3),
  status public.duplicate_status not null default 'pending',
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null,
  check (company_a <> company_b),
  unique (company_a, company_b)
);

-- ---------------------------------------------------------------------------
-- Source usage counters (to show consumption and enforce daily limits)
-- ---------------------------------------------------------------------------
create table public.source_usage (
  source text not null,
  day date not null default current_date,
  requests integer not null default 0,
  primary key (source, day)
);

-- ---------------------------------------------------------------------------
-- Authorization helpers. SECURITY DEFINER avoids recursive RLS evaluation.
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

create or replace function public.list_access(target_list uuid)
returns public.list_permission
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.is_admin() then 'edit'::public.list_permission
    when exists (select 1 from public.lists l where l.id = target_list and l.owner_id = (select auth.uid()))
      then 'edit'::public.list_permission
    else (
      select m.permission
      from public.list_members m
      join public.lists l on l.id = m.list_id
      where m.list_id = target_list
        and m.user_id = (select auth.uid())
        and (l.expires_at is null or l.expires_at > now())
    )
  end;
$$;

create or replace function public.can_view_company(target_company uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
    or exists (select 1 from public.companies c where c.id = target_company and c.owner_id = (select auth.uid()))
    or exists (
      select 1
      from public.list_items i
      join public.lists l on l.id = i.list_id
      left join public.list_members m on m.list_id = l.id and m.user_id = (select auth.uid())
      where i.company_id = target_company
        and (
          l.owner_id = (select auth.uid())
          or (m.user_id is not null and (l.expires_at is null or l.expires_at > now()))
        )
    );
$$;

create or replace function public.can_edit_company(target_company uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
    or exists (select 1 from public.companies c where c.id = target_company and c.owner_id = (select auth.uid()))
    or exists (
      select 1
      from public.list_items i
      join public.lists l on l.id = i.list_id
      left join public.list_members m on m.list_id = l.id and m.user_id = (select auth.uid())
      where i.company_id = target_company
        and (
          l.owner_id = (select auth.uid())
          or (m.permission = 'edit' and (l.expires_at is null or l.expires_at > now()))
        )
    );
$$;

revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.list_access(uuid) from public, anon;
revoke execute on function public.can_view_company(uuid) from public, anon;
revoke execute on function public.can_edit_company(uuid) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.list_access(uuid) to authenticated;
grant execute on function public.can_view_company(uuid) to authenticated;
grant execute on function public.can_edit_company(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.app_settings enable row level security;
alter table public.companies enable row level security;
alter table public.favorites enable row level security;
alter table public.lists enable row level security;
alter table public.list_members enable row level security;
alter table public.list_items enable row level security;
alter table public.notes enable row level security;
alter table public.activities enable row level security;
alter table public.tasks enable row level security;
alter table public.searches enable row level security;
alter table public.search_results enable row level security;
alter table public.duplicate_candidates enable row level security;
alter table public.source_usage enable row level security;

-- The anon role never touches application data.
revoke all on all tables in schema public from anon;

-- profiles: team members can see each other (needed to share lists).
-- Only the name is self-editable; role/activation changes go through the server (admin client).
create policy "profiles_select_authenticated" on public.profiles
  for select to authenticated using (true);
create policy "profiles_update_self" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- app_settings: everyone reads, only admins write.
create policy "app_settings_select" on public.app_settings
  for select to authenticated using (true);
create policy "app_settings_update_admin" on public.app_settings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- companies
create policy "companies_select" on public.companies
  for select to authenticated using (public.can_view_company(id));
create policy "companies_insert_own" on public.companies
  for insert to authenticated with check (owner_id = (select auth.uid()));
-- Inserts come from the server-side search pipeline (admin client) so scores cannot be forged.
revoke insert on public.companies from authenticated;
create policy "companies_update" on public.companies
  for update to authenticated using (public.can_edit_company(id)) with check (public.can_edit_company(id));
create policy "companies_delete" on public.companies
  for delete to authenticated using (owner_id = (select auth.uid()) or (select public.is_admin()));

-- Score and source data are written only by the server (search pipeline / rescoring with the admin client).
-- Users can only update CRM fields, enforcing "no manual edits of individual scores" at database level.
revoke update on public.companies from authenticated;
grant update (stage, is_saved, proposal, possibly_inactive, sector, phone, email, website, socials, address, city, province, postal_code)
  on public.companies to authenticated;

-- favorites: strictly personal
create policy "favorites_all_own" on public.favorites
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.can_view_company(company_id));

-- lists
create policy "lists_select" on public.lists
  for select to authenticated using (public.list_access(id) is not null);
create policy "lists_insert_own" on public.lists
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "lists_update_owner" on public.lists
  for update to authenticated
  using (owner_id = (select auth.uid()) or (select public.is_admin()))
  with check (owner_id = (select auth.uid()) or (select public.is_admin()));
create policy "lists_delete_owner" on public.lists
  for delete to authenticated using (owner_id = (select auth.uid()) or (select public.is_admin()));

-- list_members: visible to anyone with access; managed by the list owner or admins.
create policy "list_members_select" on public.list_members
  for select to authenticated using (public.list_access(list_id) is not null);
create policy "list_members_manage" on public.list_members
  for all to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.lists l where l.id = list_id and l.owner_id = (select auth.uid()))
  )
  with check (
    (select public.is_admin())
    or exists (select 1 from public.lists l where l.id = list_id and l.owner_id = (select auth.uid()))
  );

-- list_items: view with any access, add/remove with edit access.
create policy "list_items_select" on public.list_items
  for select to authenticated using (public.list_access(list_id) is not null);
create policy "list_items_insert" on public.list_items
  for insert to authenticated
  with check (public.list_access(list_id) = 'edit' and public.can_view_company(company_id));
create policy "list_items_delete" on public.list_items
  for delete to authenticated using (public.list_access(list_id) = 'edit');

-- notes
create policy "notes_select" on public.notes
  for select to authenticated using (public.can_view_company(company_id));
create policy "notes_insert" on public.notes
  for insert to authenticated
  with check (author_id = (select auth.uid()) and public.can_edit_company(company_id));
create policy "notes_update_author" on public.notes
  for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy "notes_delete_author" on public.notes
  for delete to authenticated using (author_id = (select auth.uid()) or (select public.is_admin()));

-- activities
create policy "activities_select" on public.activities
  for select to authenticated using (public.can_view_company(company_id));
create policy "activities_insert" on public.activities
  for insert to authenticated
  with check (author_id = (select auth.uid()) and public.can_edit_company(company_id));
create policy "activities_update_author" on public.activities
  for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy "activities_delete_author" on public.activities
  for delete to authenticated using (author_id = (select auth.uid()) or (select public.is_admin()));

-- tasks: personal to-do list (optionally linked to a visible company)
create policy "tasks_all_own" on public.tasks
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and (company_id is null or public.can_view_company(company_id)));

-- searches: owner (and admins) only
create policy "searches_select" on public.searches
  for select to authenticated using (owner_id = (select auth.uid()) or (select public.is_admin()));
create policy "searches_insert_own" on public.searches
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "searches_update_own" on public.searches
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "searches_delete_own" on public.searches
  for delete to authenticated using (owner_id = (select auth.uid()) or (select public.is_admin()));

-- search_results: follow the parent search
create policy "search_results_select" on public.search_results
  for select to authenticated using (
    exists (
      select 1 from public.searches s
      where s.id = search_id and (s.owner_id = (select auth.uid()) or (select public.is_admin()))
    )
  );
create policy "search_results_insert" on public.search_results
  for insert to authenticated with check (
    exists (select 1 from public.searches s where s.id = search_id and s.owner_id = (select auth.uid()))
    and public.can_view_company(company_id)
  );

-- duplicate_candidates: visible/resolvable when the user can edit both companies
create policy "duplicates_select" on public.duplicate_candidates
  for select to authenticated using (public.can_view_company(company_a) and public.can_view_company(company_b));
create policy "duplicates_insert" on public.duplicate_candidates
  for insert to authenticated with check (public.can_edit_company(company_a) and public.can_edit_company(company_b));
create policy "duplicates_update" on public.duplicate_candidates
  for update to authenticated
  using (public.can_edit_company(company_a) and public.can_edit_company(company_b))
  with check (public.can_edit_company(company_a) and public.can_edit_company(company_b));

-- source_usage: read-only for users; written by the server with the admin client.
create policy "source_usage_select" on public.source_usage
  for select to authenticated using (true);
