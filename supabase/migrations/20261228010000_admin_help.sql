-- "More help" for a family (owner's request, 2026-12-28): babysitting, cleaning, rides, shopping,
-- taking kids to and from school, or other. Admins write who helps, which day and what hours.
-- Only admins can see or change it; the family's public page never shows it.

create table public.meal_help (
  id           uuid primary key default gen_random_uuid(),
  board_id     uuid not null references public.meal_boards(id) on delete cascade,
  kind         text not null check (kind in ('babysitting','cleaning','rides','shopping','school','other')),
  label        text not null default '' check (char_length(label) <= 80),
  helper_name  text not null check (char_length(helper_name) between 1 and 80),
  helper_phone text not null default '' check (char_length(helper_phone) <= 30),
  help_date    date not null,
  start_time   time not null,
  end_time     time not null check (end_time > start_time),
  note         text not null default '' check (char_length(note) <= 500),
  created_by   text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index meal_help_board_idx on public.meal_help (board_id, help_date, start_time);

alter table public.meal_help enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon','authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on public.meal_help from %I', r);
    end if;
  end loop;
end $$;

create function public.meal_admin_list_help() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform meal_private.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'id', h.id, 'slug', b.slug, 'familyName', b.family_name,
        'startDate', b.start_date, 'endDate', b.end_date,
        'kind', h.kind, 'label', h.label, 'helperName', h.helper_name, 'helperPhone', h.helper_phone,
        'date', h.help_date, 'start', to_char(h.start_time, 'HH24:MI'), 'end', to_char(h.end_time, 'HH24:MI'),
        'note', h.note)
      order by h.help_date, h.start_time, b.family_name)
    from public.meal_help h join public.meal_boards b on b.id = h.board_id), '[]'::jsonb);
end $$;

-- Adds a help entry, or changes one when p has an id. Returns the entry's id.
create function public.meal_admin_save_help(p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  e text;
  bid uuid;
  hid uuid;
  k text := btrim(coalesce(p->>'kind', ''));
  lbl text := btrim(coalesce(p->>'label', ''));
  nm text := btrim(coalesce(p->>'helperName', ''));
  ph text := btrim(coalesce(p->>'helperPhone', ''));
  nt text := btrim(coalesce(p->>'note', ''));
  d date;
  st time;
  en time;
begin
  e := meal_private.require_admin();
  select id into bid from public.meal_boards where slug = p->>'slug';
  perform meal_private.check(bid is not null, 'not_found');
  perform meal_private.check(k in ('babysitting','cleaning','rides','shopping','school','other'), 'invalid');
  perform meal_private.check(k <> 'other' or lbl <> '', 'invalid');
  perform meal_private.check(char_length(lbl) <= 80 and char_length(nm) between 1 and 80
    and char_length(ph) <= 30 and char_length(nt) <= 500, 'invalid');
  begin
    d := (p->>'date')::date;
    st := (p->>'start')::time;
    en := (p->>'end')::time;
  exception when others then
    perform meal_private.check(false, 'invalid');
  end;
  perform meal_private.check(d is not null and st is not null and en is not null and en > st, 'invalid');
  if k <> 'other' then lbl := ''; end if;

  if coalesce(p->>'id', '') = '' then
    insert into public.meal_help (board_id, kind, label, helper_name, helper_phone, help_date, start_time, end_time, note, created_by)
    values (bid, k, lbl, nm, ph, d, st, en, nt, e)
    returning id into hid;
  else
    begin
      hid := (p->>'id')::uuid;
    exception when others then
      perform meal_private.check(false, 'not_found');
    end;
    update public.meal_help set board_id = bid, kind = k, label = lbl, helper_name = nm, helper_phone = ph,
      help_date = d, start_time = st, end_time = en, note = nt, updated_at = now()
    where id = hid;
    perform meal_private.check(found, 'not_found');
  end if;
  return hid::text;
end $$;

create function public.meal_admin_delete_help(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform meal_private.require_admin();
  delete from public.meal_help where id::text = p_id;
  perform meal_private.check(found, 'not_found');
end $$;

revoke execute on function public.meal_admin_list_help(), public.meal_admin_save_help(jsonb), public.meal_admin_delete_help(text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.meal_admin_list_help(), public.meal_admin_save_help(jsonb), public.meal_admin_delete_help(text) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function public.meal_admin_list_help(), public.meal_admin_save_help(jsonb), public.meal_admin_delete_help(text) to authenticated;
  end if;
end $$;
