-- "More help": admins write who helps, when; nobody else can see or change it.
\set ON_ERROR_STOP on

reset role;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a8', 'help-admin@example.com', now()),
  ('00000000-0000-0000-0000-0000000000a9', 'help-org@example.com', now());
insert into public.meal_admins (email) values ('help-admin@example.com') on conflict do nothing;

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a9"}';
do $$
declare r jsonb;
begin
  r := public.meal_create_board(jsonb_build_object(
    'familyName', 'Help', 'startDate', current_date + 1, 'endDate', current_date + 4,
    'slots', '["dinner"]'::jsonb, 'perSlot', 1, 'blockedDates', '[]'::jsonb, 'details', '{}'::jsonb,
    'private', '{"address":"בניין 64, קומה 1, דירה 1","instructions":"","phone":"050","organizerEmail":""}'::jsonb));
  perform set_config('test.help_slug', r->>'slug', false);
  -- Not an admin: no access.
  begin
    perform public.meal_admin_list_help();
    raise exception 'non-admin listed help';
  exception when raise_exception then assert sqlerrm = 'forbidden', sqlerrm; end;
  begin
    perform public.meal_admin_save_help(jsonb_build_object('slug', r->>'slug', 'kind', 'cleaning', 'helperName', 'x',
      'date', current_date + 1, 'start', '10:00', 'end', '12:00'));
    raise exception 'non-admin saved help';
  exception when raise_exception then assert sqlerrm = 'forbidden', sqlerrm; end;
end $$;

reset role;
set request.jwt.claims = '';
set role anon;
do $$ begin
  begin
    perform public.meal_admin_list_help();
    raise exception 'anon listed help';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.meal_help;
    raise exception 'anon read the table';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a8"}';
do $$
declare
  slug text := current_setting('test.help_slug');
  id1 text;
  l jsonb;
  x jsonb;
begin
  id1 := public.meal_admin_save_help(jsonb_build_object('slug', slug, 'kind', 'babysitting', 'helperName', ' Ruth ',
    'helperPhone', '050-1111111', 'date', current_date + 2, 'start', '16:00', 'end', '19:00', 'note', '2 kids'));
  perform public.meal_admin_save_help(jsonb_build_object('slug', slug, 'kind', 'other', 'label', 'Painting',
    'helperName', 'Dan', 'date', current_date + 1, 'start', '09:00', 'end', '10:30'));
  l := public.meal_admin_list_help();
  select v into x from jsonb_array_elements(l) v where v->>'id' = id1;
  assert x->>'helperName' = 'Ruth' and x->>'start' = '16:00' and x->>'end' = '19:00' and x->>'familyName' = 'Help'
    and x->>'note' = '2 kids' and x->>'kind' = 'babysitting', x::text;
  -- Sorted by day: the 09:00 "other" entry comes first.
  assert (select v->>'label' from jsonb_array_elements(l) v where v->>'slug' = slug limit 1) = 'Painting', l::text;

  -- Edit.
  perform public.meal_admin_save_help(jsonb_build_object('id', id1, 'slug', slug, 'kind', 'cleaning', 'label', 'ignored',
    'helperName', 'Ruth', 'date', current_date + 3, 'start', '10:00', 'end', '12:00'));
  select v into x from jsonb_array_elements(public.meal_admin_list_help()) v where v->>'id' = id1;
  assert x->>'kind' = 'cleaning' and x->>'label' = '' and x->>'start' = '10:00' and x->>'note' = '', x::text;

  -- Bad input.
  begin
    perform public.meal_admin_save_help(jsonb_build_object('slug', slug, 'kind', 'other', 'helperName', 'A',
      'date', current_date, 'start', '10:00', 'end', '11:00'));
    raise exception 'other without a label';
  exception when raise_exception then assert sqlerrm = 'invalid', sqlerrm; end;
  begin
    perform public.meal_admin_save_help(jsonb_build_object('slug', slug, 'kind', 'rides', 'helperName', 'A',
      'date', current_date, 'start', '12:00', 'end', '11:00'));
    raise exception 'end before start';
  exception when raise_exception then assert sqlerrm = 'invalid', sqlerrm; end;
  begin
    perform public.meal_admin_save_help(jsonb_build_object('slug', slug, 'kind', 'rides', 'helperName', '',
      'date', current_date, 'start', '10:00', 'end', '11:00'));
    raise exception 'no helper name';
  exception when raise_exception then assert sqlerrm = 'invalid', sqlerrm; end;
  begin
    perform public.meal_admin_save_help(jsonb_build_object('slug', slug, 'kind', 'rides', 'helperName', 'A',
      'date', 'not a date', 'start', '10:00', 'end', '11:00'));
    raise exception 'bad date';
  exception when raise_exception then assert sqlerrm = 'invalid', sqlerrm; end;
  begin
    perform public.meal_admin_save_help(jsonb_build_object('slug', 'nope', 'kind', 'rides', 'helperName', 'A',
      'date', current_date, 'start', '10:00', 'end', '11:00'));
    raise exception 'unknown family';
  exception when raise_exception then assert sqlerrm = 'not_found', sqlerrm; end;

  -- Delete.
  perform public.meal_admin_delete_help(id1);
  assert not exists (select 1 from jsonb_array_elements(public.meal_admin_list_help()) v where v->>'id' = id1);
  begin
    perform public.meal_admin_delete_help(id1);
    raise exception 'deleted twice';
  exception when raise_exception then assert sqlerrm = 'not_found', sqlerrm; end;
end $$;

-- Deleting the family deletes its help.
reset role;
delete from public.meal_boards where slug = current_setting('test.help_slug');
do $$ begin
  assert not exists (select 1 from public.meal_help h where h.label = 'Painting');
  raise notice 'ALL ADMIN HELP TESTS PASSED';
end $$;
set request.jwt.claims = '';
