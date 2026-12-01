-- Local copy of the OpenStreetMap businesses of the covered region (Andalucía by default).
-- Filled monthly by .github/workflows/import-osm-pois.yml from the Geofabrik extract.
-- The public Overpass instances refuse requests from the app (Vercel IPs and browser origin),
-- so searches read this table instead.

create table public.osm_pois (
  osm_type text not null check (osm_type in ('node', 'way', 'relation')),
  osm_id bigint not null,
  name text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  -- Main category tags, as columns so searches can filter them with indexes
  amenity text,
  shop text,
  tourism text,
  office text,
  healthcare text,
  leisure text,
  craft text,
  -- Only the tags the app uses (name, contact, address, dates, lifecycle prefixes)
  tags jsonb not null default '{}'::jsonb,
  import_run text not null,
  updated_at timestamptz not null default now(),
  primary key (osm_type, osm_id)
);

comment on table public.osm_pois is 'OpenStreetMap businesses (© OpenStreetMap contributors, ODbL). Written only by the import job with the secret key.';

create index osm_pois_lat_lng_idx on public.osm_pois (lat, lng);
create index osm_pois_import_run_idx on public.osm_pois (import_run);

create table public.osm_import_runs (
  id text primary key,
  region text not null,
  status text not null check (status in ('running', 'completed', 'failed')),
  rows_imported integer not null default 0,
  rows_deleted integer not null default 0,
  message text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

comment on table public.osm_import_runs is 'Log of the monthly OpenStreetMap imports.';

-- Only the server (secret key, bypasses RLS) reads or writes these tables.
-- RLS on with no policies plus revoked grants: nothing reachable with the publishable key.
alter table public.osm_pois enable row level security;
alter table public.osm_import_runs enable row level security;
revoke all on public.osm_pois from anon, authenticated;
revoke all on public.osm_import_runs from anon, authenticated;
