-- A meal request needs its delivery address (building, floor, apartment) and a phone number.
-- The form checks each part; here the server refuses a new request with an empty address or phone.
-- Only new requests: existing boards are not affected. Applied live when the site change merges.

create or replace function public.meal_create_board(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b public.meal_boards;
  tok text := meal_private.new_token();
begin
  perform meal_private.check(auth.uid() is not null, 'signin_required');
  perform meal_private.validate_board(p);
  -- A request can't be sent without its delivery address and a phone (owner's request, 2026-12-01).
  perform meal_private.check(
        btrim(coalesce(p->'private'->>'address', '')) <> ''
    and btrim(coalesce(p->'private'->>'phone', '')) <> '', 'invalid');
  insert into public.meal_boards (slug, family_name, start_date, end_date, slots, per_slot, blocked_dates, details, created_by)
  values (
    meal_private.new_slug(),
    btrim(p->>'familyName'),
    (p->>'startDate')::date,
    (p->>'endDate')::date,
    meal_private.json_texts(p->'slots'),
    (p->>'perSlot')::int,
    meal_private.json_dates(p->'blockedDates'),
    p->'details',
    auth.uid()
  ) returning * into b;

  insert into public.meal_board_private (board_id, address, instructions, phone, organizer_email)
  values (b.id,
    coalesce(p->'private'->>'address', ''),
    coalesce(p->'private'->>'instructions', ''),
    coalesce(p->'private'->>'phone', ''),
    coalesce(p->'private'->>'organizerEmail', ''));

  insert into public.meal_managers (board_id, token, name, role)
  values (b.id, tok, left(coalesce(p->'details'->>'organizerName', ''), 80), 'owner');

  return jsonb_build_object('slug', b.slug, 'manageToken', tok);
end $$;

