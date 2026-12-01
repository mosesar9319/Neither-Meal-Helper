-- The family's delivery address is shown at the top of the public meal board (owner's request, 2026-12-01),
-- next to the family name and food needs. The phone and delivery instructions stay private: they are shown
-- only to a neighbor after signing up, and to organizers and admins.
create or replace function public.meal_get_public_board(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b public.meal_boards;
begin
  select * into b from public.meal_boards where slug = p_slug and status = 'approved';
  perform meal_private.check(found, 'not_found');
  return jsonb_build_object(
    'board', meal_private.board_json(b),
    'address', coalesce((select pr.address from public.meal_board_private pr where pr.board_id = b.id), ''),
    'signups', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'date', s.meal_date, 'slot', s.slot,
               'name', split_part(btrim(s.name), ' ', 1),
               'dish', s.dish)
             order by s.meal_date, s.slot, s.created_at)
      from public.meal_signups s where s.board_id = b.id), '[]'::jsonb));
end $$;
