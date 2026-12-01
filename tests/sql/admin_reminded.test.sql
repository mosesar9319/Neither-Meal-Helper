-- The admins' "Reminded" checkbox.
\set ON_ERROR_STOP on

reset role;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000b3', 'Remind-Admin@Example.com', now()),
  ('00000000-0000-0000-0000-0000000000b4', 'remind-org@example.com', now());
insert into public.meal_admins (email) values ('remind-admin@example.com') on conflict do nothing;

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b4"}';
do $$
declare r jsonb; s jsonb;
begin
  r := public.meal_create_board(jsonb_build_object(
    'familyName', 'Remind', 'startDate', current_date, 'endDate', current_date + 4,
    'slots', '["dinner"]'::jsonb, 'perSlot', 1, 'blockedDates', '[]'::jsonb, 'details', '{}'::jsonb,
    'private', '{"address":"בניין 64, קומה 1, דירה 1","instructions":"","phone":"050","organizerEmail":""}'::jsonb));
  perform public.test_approve(r->>'slug');
  s := public.meal_sign_up(r->>'slug', '{"name":"Ruth","phone":"050","email":"ruth@example.com","date":"x","slot":"dinner"}'::jsonb || jsonb_build_object('date', current_date));
  perform set_config('test.rm_slug', r->>'slug', false);
  perform set_config('test.rm_tok', r->>'manageToken', false);
  perform set_config('test.rm_edit', s->>'editToken', false);
  perform set_config('test.rm_id', s->>'signupId', false);

  -- Not an admin.
  begin
    perform public.meal_admin_set_reminded(s->>'signupId', true);
    raise exception 'expected forbidden';
  exception when raise_exception then assert sqlerrm = 'forbidden', sqlerrm; end;
end $$;

reset role;
set request.jwt.claims = '';
set role anon;
do $$ begin
  begin
    perform public.meal_admin_set_reminded('x', true);
    raise exception 'anon could tick reminded';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3"}';
do $$
declare
  slug text := current_setting('test.rm_slug');
  sid text := current_setting('test.rm_id');
  x jsonb;
begin
  select v into x from jsonb_array_elements(public.meal_admin_list_signups(slug)) v where v->>'id' = sid;
  assert x->'remindedAt' = 'null'::jsonb and x->>'remindedBy' = '', x::text;

  -- Tick: the admin and the time are recorded, and both admin lists show it.
  perform public.meal_admin_set_reminded(sid, true);
  select v into x from jsonb_array_elements(public.meal_admin_list_signups(slug)) v where v->>'id' = sid;
  assert x->>'remindedAt' is not null and x->>'remindedBy' = 'remind-admin@example.com', x::text;
  select v into x from jsonb_array_elements(public.meal_admin_list_meals(false)) v where v->>'id' = sid;
  assert x->>'remindedBy' = 'remind-admin@example.com', x::text;

  -- Cooks and organizers never see it.
  assert not (public.meal_get_my_signup(current_setting('test.rm_edit'))->'signup' ? 'remindedBy');
  assert not exists (select 1 from jsonb_array_elements(public.meal_get_manage(current_setting('test.rm_tok'))->'signups') v where v ? 'remindedBy');
  assert not (public.meal_get_public_board(slug)::text like '%remind-admin%');

  -- Untick.
  perform public.meal_admin_set_reminded(sid, false);
  select v into x from jsonb_array_elements(public.meal_admin_list_signups(slug)) v where v->>'id' = sid;
  assert x->'remindedAt' = 'null'::jsonb and x->>'remindedBy' = '', x::text;

  -- Moving to another day clears it.
  perform public.meal_admin_set_reminded(sid, true);
  perform public.meal_admin_move_signup(sid, (current_date + 2)::text, 'dinner', false);
  select v into x from jsonb_array_elements(public.meal_admin_list_signups(slug)) v where v->>'id' = sid;
  assert x->'remindedAt' = 'null'::jsonb, x::text;

  begin
    perform public.meal_admin_set_reminded('00000000-0000-0000-0000-000000000000', true);
    raise exception 'expected not_found';
  exception when raise_exception then assert sqlerrm = 'not_found', sqlerrm; end;

  raise notice 'ALL ADMIN REMINDED TESTS PASSED';
end $$;
reset role;
