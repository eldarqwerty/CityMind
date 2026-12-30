-- Cities of guests, the table of mayors and shared copies. The site reads and writes them through three functions with a secret,
-- browsers never do. Each secret opens one space, so checks on Preview cannot touch the cities of players.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.kv_spaces (
  space text primary key,
  -- Only the hash of a long random secret is stored
  secret_hash bytea not null unique
);
create table private.kv (
  space text not null references private.kv_spaces (space) on delete cascade,
  key text not null check (length(key) between 1 and 200),
  rev bigint not null default 1,
  -- Text, not jsonb: the order of the fields is part of the fingerprint of a city
  value text not null check (length(value) <= 4000000),
  updated_at timestamptz not null default now(),
  primary key (space, key)
);
alter table private.kv_spaces enable row level security;
alter table private.kv enable row level security;
create index kv_updated on private.kv (space, updated_at);

create function private.kv_space(secret text) returns text language plpgsql stable set search_path = '' as $$
declare found text;
begin
  select s.space into found from private.kv_spaces s where s.secret_hash = sha256(convert_to(coalesce(secret, ''), 'UTF8'));
  if found is null then raise exception 'Not allowed' using errcode = '42501'; end if;
  return found;
end $$;

create function public.kv_read(secret text, item text) returns table (rev bigint, value text) language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare here text := private.kv_space(secret);
begin
  return query select k.rev, k.value from private.kv k where k.space = here and k.key = item;
end $$;

-- expected null means "create only". False says that somebody else was faster.
create function public.kv_write(secret text, item text, content text, expected bigint default null) returns boolean language plpgsql security definer set search_path = '' as $$
declare here text := private.kv_space(secret); changed integer;
begin
  if expected is null then
    insert into private.kv (space, key, value) values (here, item, content) on conflict (space, key) do nothing;
    get diagnostics changed = row_count;
    -- Cities made by checks are not needed for long
    if here = 'test' and random() < 0.05 then delete from private.kv k where k.space = 'test' and k.updated_at < now() - interval '3 days'; end if;
  else
    update private.kv k set rev = k.rev + 1, value = content, updated_at = now() where k.space = here and k.key = item and k.rev = expected;
    get diagnostics changed = row_count;
  end if;
  return changed = 1;
end $$;

create function public.kv_remove(secret text, item text) returns void language plpgsql security definer set search_path = '' as $$
declare here text := private.kv_space(secret);
begin
  delete from private.kv k where k.space = here and k.key = item;
end $$;

revoke all on function private.kv_space(text) from public, anon, authenticated;
revoke all on function public.kv_read(text, text), public.kv_write(text, text, text, bigint), public.kv_remove(text, text) from public, anon, authenticated;
grant execute on function public.kv_read(text, text), public.kv_write(text, text, text, bigint), public.kv_remove(text, text) to anon;
