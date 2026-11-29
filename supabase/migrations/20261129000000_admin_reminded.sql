-- "מתוזכרת / Reminded": an admin ticks it after reminding a cook (usually the morning of the meal),
-- so the other admins know. Admins only: cooks and organizers never see it. No emails.
alter table public.meal_signups
  add column reminded_at timestamptz,
  add column reminded_by text not null default '' check (char_length(reminded_by) <= 200);

-- A sign-up as admins see it: the usual fields plus who reminded the cook and when.
create function meal_private.admin_signup_json(s public.meal_signups) returns jsonb
language sql stable set search_path = '' as $$
  select meal_private.signup_json(s) || jsonb_build_object('remindedAt', s.reminded_at, 'remindedBy', s.reminded_by);
$$;
revoke execute on function meal_private.admin_signup_json(public.meal_signups) from public;

-- Tick or untick. Ticking records the admin's email and the time.
create function public.meal_admin_set_reminded(p_id text, p_reminded boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare e text;
begin
  perform meal_private.require_admin();
  select lower(email) into e from auth.users where id = auth.uid();
  update public.meal_signups set
    reminded_at = case when coalesce(p_reminded, false) then now() else null end,
    reminded_by = case when coalesce(p_reminded, false) then coalesce(e, '') else '' end
  where id::text = p_id;
  perform meal_private.check(found, 'not_found');
end $$;

-- The admin lists now include the reminder fields.
create or replace function public.meal_admin_list_signups(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b public.meal_boards;
begin
  perform meal_private.require_admin();
  select * into b from public.meal_boards where slug = p_slug;
  perform meal_private.check(found, 'not_found');
  return coalesce((
    select jsonb_agg(meal_private.admin_signup_json(s) order by s.meal_date, s.slot, s.created_at)
    from public.meal_signups s where s.board_id = b.id), '[]'::jsonb);
end $$;

create or replace function public.meal_admin_list_meals(p_include_past boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform meal_private.require_admin();
  return coalesce((
    select jsonb_agg(
      meal_private.admin_signup_json(s) || jsonb_build_object('board', meal_private.board_json(b))
      order by s.meal_date, array_position(array['breakfast','lunch','dinner'], s.slot), s.created_at)
    from public.meal_signups s
    join public.meal_boards b on b.id = s.board_id
    where b.status = 'approved'
      and (coalesce(p_include_past, false) or s.meal_date >= current_date)), '[]'::jsonb);
end $$;

-- Moving a meal to another day clears "Reminded" (the cook needs reminding for the new day).
create or replace function public.meal_admin_move_signup(p_id text, p_date text, p_slot text, p_force boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.meal_signups; b public.meal_boards; d date; taken int;
begin
  perform meal_private.require_admin();
  select * into s from public.meal_signups where id::text = p_id;
  perform meal_private.check(found, 'not_found');
  select * into b from public.meal_boards where id = s.board_id for update;
  perform meal_private.check(meal_private.date_ok(to_jsonb(p_date)), 'invalid');
  d := p_date::date;
  perform meal_private.check(d between b.start_date and b.end_date and p_slot = any(b.slots), 'invalid');
  if d = s.meal_date and p_slot = s.slot then
    return;
  end if;
  select count(*) into taken from public.meal_signups
   where board_id = b.id and meal_date = d and slot = p_slot and id <> s.id;
  perform meal_private.check(coalesce(p_force, false) or taken < b.per_slot, 'slot_full');
  update public.meal_signups
     set meal_date = d, slot = p_slot, reminder_sent_at = null, reminded_at = null, reminded_by = ''
   where id = s.id;
end $$;

revoke execute on function public.meal_admin_set_reminded(text, boolean) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.meal_admin_set_reminded(text, boolean) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function public.meal_admin_set_reminded(text, boolean) to authenticated;
  end if;
end $$;
