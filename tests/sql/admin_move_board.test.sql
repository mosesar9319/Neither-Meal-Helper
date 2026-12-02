-- Admins move a board's dates and the cooks move with them.
\set ON_ERROR_STOP on

reset role;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000b5', 'move-admin@example.com', now()),
  ('00000000-0000-0000-0000-0000000000b6', 'move-org@example.com', now());
insert into public.meal_admins (email) values ('move-admin@example.com') on conflict do nothing;

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b6"}';
do $$
declare
  r jsonb; a text; b text;
  board jsonb := jsonb_build_object(
    'familyName', 'Mover', 'startDate', current_date + 1, 'endDate', current_date + 5,
    'slots', '["dinner"]'::jsonb, 'perSlot', 1, 'blockedDates', '[]'::jsonb, 'details', '{}'::jsonb,
    'private', '{"address":"בניין 64, כניסה א, קומה 1, דירה 1","instructions":"","phone":"050","organizerEmail":""}'::jsonb);
  c jsonb := '{"name":"Cook","phone":"050","email":"cook@example.com","dish":"","note":""}'::jsonb;
begin
  r := public.meal_create_board(board);
  perform public.test_approve(r->>'slug');
  a := public.meal_sign_up(r->>'slug', c || jsonb_build_object('date', current_date + 1, 'slot', 'dinner'))->>'signupId';
  b := public.meal_sign_up(r->>'slug', c || jsonb_build_object('date', current_date + 2, 'slot', 'dinner'))->>'signupId';
  perform set_config('test.mv_slug', r->>'slug', false);
  perform set_config('test.mv_board', board::text, false);
  perform set_config('test.mv_a', a, false);
  perform set_config('test.mv_b', b, false);
  begin
    perform public.meal_admin_update_board_move(r->>'slug', board, '[]'::jsonb);
    raise exception 'expected forbidden';
  exception when raise_exception then assert sqlerrm = 'forbidden', sqlerrm; end;
end $$;

reset role;
set request.jwt.claims = '';
set role anon;
do $$ begin
  begin
    perform public.meal_admin_update_board_move('x', '{}'::jsonb, '[]'::jsonb);
    raise exception 'anon could move a board';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
update public.meal_signups set reminder_sent_at = now(), reminded_at = now(), reminded_by = 'x@example.com'
 where id::text = current_setting('test.mv_a');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b5"}';
do $$
declare
  slug text := current_setting('test.mv_slug');
  board jsonb := current_setting('test.mv_board')::jsonb;
  a text := current_setting('test.mv_a');
  b text := current_setting('test.mv_b');
  moved jsonb := board || jsonb_build_object('startDate', current_date + 8, 'endDate', current_date + 12);
  x jsonb;
begin
  -- A move outside the new dates is refused, and nothing changes (not even the dates).
  begin
    perform public.meal_admin_update_board_move(slug, moved, jsonb_build_array(jsonb_build_object('id', a, 'date', current_date + 1)));
    raise exception 'expected invalid';
  exception when raise_exception then assert sqlerrm = 'invalid', sqlerrm; end;
  assert (public.meal_get_public_board(slug)->'board'->>'startDate') = (current_date + 1)::text, 'dates unchanged after a failed move';

  -- A week later, both cooks with it.
  perform public.meal_admin_update_board_move(slug, moved, jsonb_build_array(
    jsonb_build_object('id', a, 'date', current_date + 8),
    jsonb_build_object('id', b, 'date', current_date + 9)));
  assert (public.meal_get_public_board(slug)->'board'->>'startDate') = (current_date + 8)::text;
  select v into x from jsonb_array_elements(public.meal_admin_list_signups(slug)) v where v->>'id' = a;
  assert x->>'date' = (current_date + 8)::text, x::text;
  assert x->'remindedAt' = 'null'::jsonb and x->>'remindedBy' = '', 'Reminded is cleared';
  select v into x from jsonb_array_elements(public.meal_admin_list_signups(slug)) v where v->>'id' = b;
  assert x->>'date' = (current_date + 9)::text, x::text;

  -- A sign-up from another board can't be moved through this one.
  begin
    perform public.meal_admin_update_board_move(slug, moved, jsonb_build_array(jsonb_build_object('id', '00000000-0000-0000-0000-000000000000', 'date', current_date + 9)));
    raise exception 'expected invalid';
  exception when raise_exception then assert sqlerrm = 'invalid', sqlerrm; end;

  raise notice 'ALL ADMIN MOVE BOARD TESTS PASSED';
end $$;
reset role;
do $$ begin
  assert (select reminder_sent_at from public.meal_signups where id::text = current_setting('test.mv_a')) is null, 'reminder reset';
end $$;
