// Tells the main admin (email and text message) about a new meal request that waits for
// approval; only the main admin approves (owner's request, 2026-12-28). With no main admin
// set, every admin gets the email, as before.
// Called by the app right after a request is sent, with the organizer's own
// management token, so only the requester can trigger it. The request is claimed
// (admins_notified_at) before sending and released if every send fails.
import { admin, button, cors, esc, idempotencyKey, json, layout, pageUrl, sendEmail, sendSms, siteUrl, slotLabel } from '../_shared/common.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const { manageToken } = await req.json().catch(() => ({}));
  if (typeof manageToken !== 'string' || manageToken.length < 16 || manageToken.length > 200) return json({ ok: true });

  let db: ReturnType<typeof admin>;
  try {
    db = admin();
  } catch (err) {
    console.error('meal-notify-request', err);
    return json({ error: 'config' }, 500);
  }

  const { data: m } = await db.from('meal_managers').select('board_id').eq('token', manageToken).eq('role', 'owner').maybeSingle();
  if (!m) return json({ ok: true });

  const claimedAt = new Date().toISOString();
  const { data: board } = await db
    .from('meal_boards')
    .update({ admins_notified_at: claimedAt })
    .eq('id', m.board_id)
    .eq('status', 'pending')
    .is('admins_notified_at', null)
    .select('id, family_name, start_date, end_date, slots, details')
    .maybeSingle();
  if (!board) return json({ ok: true });

  const { data: all } = await db.from('meal_admins').select('email, is_main');
  const main = (all ?? []).filter((a) => a.is_main);
  const admins = main.length ? main : all ?? [];
  const organizer = board.details?.organizerName ? ` · ${board.details.organizerName}` : '';
  const html = layout(`
    <h2>בקשה חדשה ממתינה לאישור · A new meal request is waiting</h2>
    <p><b>משפחת ${esc(board.family_name)} · ${esc(board.family_name)} family</b>${esc(organizer)}</p>
    <p>${esc(board.start_date)} – ${esc(board.end_date)}</p>
    <p>${(board.slots ?? []).map((s: string) => esc(slotLabel(s))).join('<br>')}</p>
    ${button(pageUrl(siteUrl(), '/admin'), 'לבדיקה ואישור · Review and approve')}`);

  // claimedAt is part of the key, so a request resubmitted after a decline notifies again.
  const emails = admins.map((a) =>
    sendEmail(a.email, `בקשה חדשה: משפחת ${board.family_name} · New meal request`, html, idempotencyKey(['meal-request', board.id, claimedAt, a.email])),
  );
  // The main admin's phone is a secret (MEAL_MAIN_ADMIN_PHONE), not stored in the code.
  const phone = Deno.env.get('MEAL_MAIN_ADMIN_PHONE');
  const text = phone
    ? [sendSms(phone, `שכנות למען שכנות: בקשה חדשה לארוחות למשפחת ${board.family_name} (${board.start_date} – ${board.end_date}) ממתינה לאישור שלך. ${pageUrl(siteUrl(), '/admin') ?? ''}`)]
    : [];
  const results = await Promise.all([...emails, ...text]);
  if (!results.some(Boolean)) {
    await db.from('meal_boards').update({ admins_notified_at: null }).eq('id', board.id).eq('admins_notified_at', claimedAt);
  }
  return json({ ok: true });
});
