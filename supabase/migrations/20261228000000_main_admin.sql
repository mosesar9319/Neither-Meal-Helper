-- One main admin approves and declines meal requests (owner's request, 2026-12-28).
-- Every other admin still sees everything and can do everything else (edit, move cooks,
-- reminders, take a board offline, add admins). Which admin is the main one is data,
-- set on the live database, never written here.
-- While no main admin is set, any admin may approve, so the site can't get stuck.

alter table public.meal_admins add column is_main boolean not null default false;
create unique index meal_admins_one_main on public.meal_admins (is_main) where is_main;

create function meal_private.is_main_admin() returns boolean
language sql stable set search_path = '' as $$
  select meal_private.is_admin() and exists (
    select 1 from public.meal_admins a join auth.users u on lower(u.email) = a.email
    where u.id = auth.uid() and a.is_main)
$$;

create function meal_private.can_approve() returns boolean
language sql stable set search_path = '' as $$
  select meal_private.is_main_admin() or not exists (select 1 from public.meal_admins where is_main)
$$;

create or replace function public.meal_admin_review(p_slug text, p_status text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare e text;
begin
  e := meal_private.require_admin();
  perform meal_private.check(p_status in ('pending','approved','declined','offline'), 'invalid');
  perform meal_private.check(char_length(coalesce(p_note, '')) <= 500, 'invalid');
  -- Approving (also bringing a board back online) and declining are the main admin's.
  if p_status in ('approved', 'declined') then
    perform meal_private.check(meal_private.can_approve(), 'main_admin_only');
  end if;
  update public.meal_boards set
    status = p_status,
    review_note = btrim(coalesce(p_note, '')),
    reviewed_at = now(),
    reviewed_by = e
  where slug = p_slug;
  perform meal_private.check(found, 'not_found');
end $$;

create or replace function public.meal_admin_me() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare e text;
begin
  select lower(email) into e from auth.users where id = auth.uid();
  return jsonb_build_object('email', coalesce(e, ''), 'isAdmin', meal_private.is_admin(),
    'isMain', meal_private.is_main_admin(), 'canApprove', meal_private.is_admin() and meal_private.can_approve());
end $$;

create or replace function public.meal_admin_list_admins() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform meal_private.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object('email', a.email, 'addedBy', a.added_by, 'createdAt', a.created_at, 'isMain', a.is_main)
      order by a.is_main desc, a.created_at)
    from public.meal_admins a), '[]'::jsonb);
end $$;

create or replace function public.meal_admin_remove(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare e text;
begin
  e := meal_private.require_admin();
  -- Never remove yourself, the last admin or the main admin, so the site can't lock itself out.
  perform meal_private.check(lower(btrim(coalesce(p_email, ''))) <> e, 'forbidden');
  perform meal_private.check((select count(*) from public.meal_admins) > 1, 'forbidden');
  perform meal_private.check(not exists (
    select 1 from public.meal_admins where email = lower(btrim(coalesce(p_email, ''))) and is_main), 'forbidden');
  delete from public.meal_admins where email = lower(btrim(coalesce(p_email, '')));
end $$;

revoke execute on function meal_private.is_main_admin(), meal_private.can_approve() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function meal_private.is_main_admin(), meal_private.can_approve() from anon;
  end if;
end $$;
