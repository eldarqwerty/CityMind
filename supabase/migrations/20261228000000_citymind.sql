-- CityMind 2.0: accounts and cloud saves.
-- The city itself is one versioned JSON document. Buildings, districts and policies are also written as rows for queries.
-- Every table belongs to a user and is closed for everyone else by Row Level Security. The anonymous role gets nothing.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  locale text not null default 'en' check (locale in ('en', 'ru', 'kk')),
  created_at timestamptz not null default now()
);

create table public.cities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- 'main' is the synchronised city, other slots are manual saves
  slot text not null check (slot ~ '^[a-z0-9-]{1,40}$'),
  title text not null default '' check (char_length(title) <= 60),
  name text not null check (char_length(name) between 1 and 40),
  schema_version smallint not null,
  revision integer not null default 1 check (revision > 0),
  month integer not null check (month >= 0),
  population integer not null,
  cash numeric(14, 2) not null,
  state jsonb not null check (octet_length(state::text) < 1500000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slot),
  unique (id, user_id)
);

create table public.simulation_sessions (
  id bigint generated always as identity primary key,
  city_id uuid not null,
  user_id uuid not null default auth.uid(),
  revision integer not null,
  from_month integer not null,
  to_month integer not null,
  saved_at timestamptz not null default now(),
  foreign key (city_id, user_id) references public.cities (id, user_id) on delete cascade
);

create table public.buildings (
  city_id uuid not null,
  user_id uuid not null default auth.uid(),
  building_id text not null,
  kind text not null,
  district smallint not null,
  x smallint not null, z smallint not null, w smallint not null, d smallint not null,
  level smallint not null default 1,
  disabled boolean not null default false,
  started_month integer not null,
  primary key (city_id, building_id),
  foreign key (city_id, user_id) references public.cities (id, user_id) on delete cascade
);

create table public.districts (
  city_id uuid not null,
  user_id uuid not null default auth.uid(),
  district smallint not null check (district between 0 and 9),
  population numeric not null, jobs numeric not null, income numeric not null, employment numeric not null, housing numeric not null,
  pollution numeric not null, traffic numeric not null, land_value numeric not null, education numeric not null, healthcare numeric not null,
  energy numeric not null, satisfaction numeric not null, infrastructure numeric not null,
  primary key (city_id, district),
  foreign key (city_id, user_id) references public.cities (id, user_id) on delete cascade
);

create table public.policy_history (
  id bigint generated always as identity primary key,
  city_id uuid not null,
  user_id uuid not null default auth.uid(),
  month integer not null,
  type text not null,
  key text not null,
  cost numeric not null default 0,
  source text not null check (source in ('user', 'council')),
  foreign key (city_id, user_id) references public.cities (id, user_id) on delete cascade
);

create table public.scenario_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  model_version integer not null,
  months integer not null check (months between 1 and 240),
  payload jsonb not null check (octet_length(payload::text) < 400000),
  created_at timestamptz not null default now()
);

create table public.ai_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month integer not null,
  question text not null check (char_length(question) <= 500),
  mode text not null check (mode in ('local', 'ai', 'fallback')),
  approved text,
  payload jsonb not null check (octet_length(payload::text) < 200000),
  created_at timestamptz not null default now()
);

create index cities_user on public.cities (user_id, updated_at desc);
create index sessions_city on public.simulation_sessions (city_id, saved_at desc);
create index policy_history_city on public.policy_history (city_id, month);
create index snapshots_user on public.scenario_snapshots (user_id, created_at desc);
create index reports_user on public.ai_reports (user_id, created_at desc);

-- Row Level Security: a row is visible and writable only for its owner
do $$
declare t text;
begin
  execute 'alter table public.profiles enable row level security';
  execute 'create policy own_profile on public.profiles for all to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()))';
  foreach t in array array['cities', 'simulation_sessions', 'buildings', 'districts', 'policy_history', 'scenario_snapshots', 'ai_reports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;
revoke all on public.profiles, public.cities, public.simulation_sessions, public.buildings, public.districts, public.policy_history, public.scenario_snapshots, public.ai_reports from anon, public;
grant select, insert, update, delete on public.profiles, public.cities, public.simulation_sessions, public.buildings, public.districts, public.policy_history, public.scenario_snapshots, public.ai_reports to authenticated;

-- A profile appears together with the account
create function public.create_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
revoke all on function public.create_profile() from public, anon, authenticated;
create trigger on_account_created after insert on auth.users for each row execute function public.create_profile();

-- Saves a city in one transaction. `expected` is the revision that the client knows, 0 for a new slot.
-- Another device may have saved earlier: then nothing changes and the current revision is returned with ok = false.
create function public.save_city(slot_name text, expected integer, city jsonb, slot_title text default '')
returns table (ok boolean, revision integer) language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  target uuid; old_month integer := 0; next integer;
  last jsonb := city -> 'history' -> -1;
begin
  if me is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if city ->> 'schema' is distinct from '2' or jsonb_array_length(city -> 'districts') <> 10 then raise exception 'Unknown city format' using errcode = '22023'; end if;
  if expected = 0 then
    if slot_name <> 'main' and (select count(*) from public.cities c where c.user_id = me and c.slot <> 'main') >= 20 then raise exception 'Too many saves' using errcode = '54000'; end if;
    insert into public.cities as c (user_id, slot, title, name, schema_version, month, population, cash, state)
      values (me, slot_name, slot_title, city ->> 'name', 2, (city ->> 'month')::int, (last ->> 1)::numeric::int, (city ->> 'cash')::numeric, city)
      on conflict (user_id, slot) do nothing returning c.id, c.revision into target, next;
  else
    select c.month into old_month from public.cities c where c.user_id = me and c.slot = slot_name;
    update public.cities c set revision = c.revision + 1, title = slot_title, name = city ->> 'name', month = (city ->> 'month')::int, population = (last ->> 1)::numeric::int, cash = (city ->> 'cash')::numeric, state = city, updated_at = now()
      where c.user_id = me and c.slot = slot_name and c.revision = expected returning c.id, c.revision into target, next;
  end if;
  if target is null then
    return query select false, coalesce((select c.revision from public.cities c where c.user_id = me and c.slot = slot_name), 0);
    return;
  end if;

  insert into public.simulation_sessions (city_id, user_id, revision, from_month, to_month) values (target, me, next, coalesce(old_month, 0), (city ->> 'month')::int);
  delete from public.buildings b where b.city_id = target;
  insert into public.buildings (city_id, user_id, building_id, kind, district, x, z, w, d, level, disabled, started_month)
    select target, me, p ->> 'id', p ->> 'kind', (p ->> 'district')::smallint, (p ->> 'x')::smallint, (p ->> 'z')::smallint, (p ->> 'w')::smallint, (p ->> 'd')::smallint,
      coalesce((m ->> 'level')::smallint, 1::smallint), coalesce((m ->> 'disabled')::boolean, false), (p ->> 'startedAt')::int
    from jsonb_array_elements(city -> 'placed') p cross join lateral (select city -> 'mods' -> (p ->> 'id') as m) x where not coalesce((m ->> 'demolished')::boolean, false);
  delete from public.districts x where x.city_id = target;
  insert into public.districts
    select target, me, (i - 1)::smallint, (d ->> 'population')::numeric, (d ->> 'jobs')::numeric, (d ->> 'income')::numeric, (d ->> 'employment')::numeric, (d ->> 'housing')::numeric,
      (d ->> 'pollution')::numeric, (d ->> 'traffic')::numeric, (d ->> 'landValue')::numeric, (d ->> 'education')::numeric, (d ->> 'healthcare')::numeric,
      (d ->> 'energy')::numeric, (d ->> 'satisfaction')::numeric, (d ->> 'infrastructure')::numeric
    from jsonb_array_elements(city -> 'districts') with ordinality as e (d, i);
  delete from public.policy_history h where h.city_id = target;
  insert into public.policy_history (city_id, user_id, month, type, key, cost, source)
    select target, me, (d ->> 'month')::int, d ->> 'type', d ->> 'key', (d ->> 'cost')::numeric, d ->> 'source' from jsonb_array_elements(city -> 'decisions') d;
  return query select true, next;
end $$;
revoke all on function public.save_city(text, integer, jsonb, text) from public, anon;
grant execute on function public.save_city(text, integer, jsonb, text) to authenticated;
