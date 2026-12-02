-- Admins change a board's dates and the cooks move with them (owner's request, 2026-12-02).
-- The site works out each cook's new day (same number of days; off Shabbat to the Sunday after or the
-- Thursday before; off a closed day to the nearest open day) and sends the board and the moves together.
-- Everything is saved in one go: if one move is invalid, nothing changes. Moved meals get their evening-before
-- reminder again and their "Reminded" tick cleared. Admins only; no emails.
create function public.meal_admin_update_board_move(p_slug text, p jsonb, p_moves jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.meal_boards; m jsonb; d date; sid text;
begin
  perform meal_private.require_admin();
  perform meal_private.check(jsonb_typeof(p_moves) = 'array' and jsonb_array_length(p_moves) <= 500, 'invalid');
  perform public.meal_admin_update_board(p_slug, p);
  select * into b from public.meal_boards where slug = p_slug;
  for m in select * from jsonb_array_elements(p_moves) loop
    perform meal_private.check(jsonb_typeof(m) = 'object' and meal_private.date_ok(m->'date'), 'invalid');
    sid := m->>'id';
    d := (m->>'date')::date;
    perform meal_private.check(d between b.start_date and b.end_date, 'invalid');
    update public.meal_signups
       set meal_date = d, reminder_sent_at = null, reminded_at = null, reminded_by = ''
     where id::text = sid and board_id = b.id and slot = any(b.slots);
    perform meal_private.check(found, 'invalid');
  end loop;
end $$;

revoke execute on function public.meal_admin_update_board_move(text, jsonb, jsonb) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.meal_admin_update_board_move(text, jsonb, jsonb) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function public.meal_admin_update_board_move(text, jsonb, jsonb) to authenticated;
  end if;
end $$;
