-- Cooks give their name, cell phone and email when they sign up (2026-11-29, owner's request), so the
-- admins can contact them. They type them in the form: still no sign-in, Google or emailed link.
-- The dish and the note stay optional. Applies to signing up, a cook editing their meal, and an admin
-- editing a cook. Sign-ups saved before this without a phone or email stay as they are.
create or replace function meal_private.validate_contact(p jsonb) returns void
language plpgsql stable set search_path = '' as $$
begin
  perform meal_private.check(jsonb_typeof(p) = 'object', 'invalid');
  perform meal_private.check(
        meal_private.text_ok(p->'name', 80, true)
    and meal_private.text_ok(p->'phone', 30, true)
    and meal_private.text_ok(p->'email', 200, true)
    and btrim(p->>'email') ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and meal_private.text_ok(p->'dish', 200)
    and meal_private.text_ok(p->'note', 500), 'invalid');
end $$;
