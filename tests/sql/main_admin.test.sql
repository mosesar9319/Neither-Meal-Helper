-- Only the main admin approves and declines; other admins do everything else.
\set ON_ERROR_STOP on

reset role;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a5', 'main-admin@example.com', now()),
  ('00000000-0000-0000-0000-0000000000a6', 'other-admin@example.com', now()),
  ('00000000-0000-0000-0000-0000000000a7', 'main-org@example.com', now());
insert into public.meal_admins (email) values ('main-admin@example.com'), ('other-admin@example.com') on conflict do nothing;
update public.meal_admins set is_main = true where email = 'main-admin@example.com';

-- Only one main admin.
do $$ begin
  begin
    update public.meal_admins set is_main = true where email = 'other-admin@example.com';
    raise exception 'two main admins';
  exception when unique_violation then null; end;
end $$;

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a7"}';
do $$
declare r jsonb;
begin
  r := public.meal_create_board(jsonb_build_object(
    'familyName', 'Main', 'startDate', current_date + 1, 'endDate', current_date + 4,
    'slots', '["dinner"]'::jsonb, 'perSlot', 1, 'blockedDates', '[]'::jsonb, 'details', '{}'::jsonb,
    'private', '{"address":"בניין 64, קומה 1, דירה 1","instructions":"","phone":"050","organizerEmail":""}'::jsonb));
  perform set_config('test.ma_slug', r->>'slug', false);
end $$;

-- Another admin sees the request but can't approve or decline it.
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a6"}';
do $$
declare slug text := current_setting('test.ma_slug'); me jsonb; lst jsonb;
begin
  me := public.meal_admin_me();
  assert (me->>'isAdmin')::boolean and not (me->>'isMain')::boolean and not (me->>'canApprove')::boolean, me::text;
  assert exists (select 1 from jsonb_array_elements(public.meal_admin_list_requests('pending')) v where v->>'slug' = slug);
  begin
    perform public.meal_admin_review(slug, 'approved', '');
    raise exception 'other admin approved';
  exception when raise_exception then assert sqlerrm = 'main_admin_only', sqlerrm; end;
  begin
    perform public.meal_admin_review(slug, 'declined', '');
    raise exception 'other admin declined';
  exception when raise_exception then assert sqlerrm = 'main_admin_only', sqlerrm; end;
  -- The admins list marks the main admin, first.
  lst := public.meal_admin_list_admins();
  assert lst->0->>'email' = 'main-admin@example.com' and (lst->0->>'isMain')::boolean, lst::text;
  -- The main admin can't be removed.
  begin
    perform public.meal_admin_remove('main-admin@example.com');
    raise exception 'main admin removed';
  exception when raise_exception then assert sqlerrm = 'forbidden', sqlerrm; end;
end $$;

-- The main admin approves.
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a5"}';
do $$
declare slug text := current_setting('test.ma_slug'); me jsonb;
begin
  me := public.meal_admin_me();
  assert (me->>'isMain')::boolean and (me->>'canApprove')::boolean, me::text;
  perform public.meal_admin_review(slug, 'approved', '');
end $$;

-- Other admins can still take it offline and edit; bringing it back is the main admin's.
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a6"}';
do $$
declare slug text := current_setting('test.ma_slug');
begin
  perform public.meal_admin_review(slug, 'offline', '');
  begin
    perform public.meal_admin_review(slug, 'approved', '');
    raise exception 'other admin restored';
  exception when raise_exception then assert sqlerrm = 'main_admin_only', sqlerrm; end;
end $$;

-- With no main admin, any admin may approve again (no lock-out); clean up for other tests.
reset role;
update public.meal_admins set is_main = false;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a6"}';
do $$ begin
  assert (public.meal_admin_me()->>'canApprove')::boolean;
  perform public.meal_admin_review(current_setting('test.ma_slug'), 'approved', '');
end $$;
reset role;
set request.jwt.claims = '';
do $$ begin raise notice 'ALL MAIN ADMIN TESTS PASSED'; end $$;
