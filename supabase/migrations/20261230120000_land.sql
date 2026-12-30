-- Cities that can buy land around them use format 4, objects there have coordinates outside the map. Formats 2 and 3 stay accepted: open pages may still send them.
create or replace function public.save_city(slot_name text, expected integer, city jsonb, slot_title text default '')
returns table (ok boolean, revision integer) language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  target uuid; old_month integer := 0; next integer;
  last jsonb := city -> 'history' -> -1;
begin
  if me is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if coalesce(city ->> 'schema', '') not in ('2', '3', '4') or jsonb_array_length(city -> 'districts') <> 10 then raise exception 'Unknown city format' using errcode = '22023'; end if;
  if expected = 0 then
    if slot_name <> 'main' and (select count(*) from public.cities c where c.user_id = me and c.slot <> 'main') >= 20 then raise exception 'Too many saves' using errcode = '54000'; end if;
    insert into public.cities as c (user_id, slot, title, name, schema_version, month, population, cash, state)
      values (me, slot_name, slot_title, city ->> 'name', (city ->> 'schema')::smallint, (city ->> 'month')::int, (last ->> 1)::numeric::int, (city ->> 'cash')::numeric, city)
      on conflict (user_id, slot) do nothing returning c.id, c.revision into target, next;
  else
    select c.month into old_month from public.cities c where c.user_id = me and c.slot = slot_name;
    update public.cities c set revision = c.revision + 1, schema_version = (city ->> 'schema')::smallint, title = slot_title, name = city ->> 'name', month = (city ->> 'month')::int, population = (last ->> 1)::numeric::int, cash = (city ->> 'cash')::numeric, state = city, updated_at = now()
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
