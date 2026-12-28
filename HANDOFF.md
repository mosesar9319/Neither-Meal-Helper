# Handoff: שכנות למען שכנות · Neighbors for Neighbors

Status as of 2026-11-22 (afternoon). Repo `mosesar9319/Neither-Meal-Helper`, branch
`claude/neighborly-meal-circle-redesign-ncgqq2`. PR #1 (Cursor's hardening work) was ported here and closed.

## How changes go live (owner's choice, 2026-11-22)

- **`main` is the live branch** (Netlify production branch; switched from the claude branch once PR #2 merged).
- Work happens on a branch, with a pull request into `main`. Netlify builds a **deploy preview** link for the pull
  request; the owner reviews it and **merges to publish**. One merge = one production deploy.
- **Batch pushes:** push once per finished set of changes, not after every step, and don't push docs-only changes
  on their own. Production deploys cost Netlify credits.
- `scripts/netlify-ignore.sh` (wired in `netlify.toml`) skips builds when a push changes nothing the site is built
  from (docs, tests, `supabase/`), and always builds for manual redeploys or when unsure.

Live site: **https://neighborly-meal-circle.netlify.app**

## Admins edit who cooks when (2026-11-23)

- On `/admin`, each board has a "הרשמות (N)" section listing every sign-up (day, meal, name, phone, dish) with
  "העברה ליום אחר" (move to another day/meal of the same board) and "הסרה" (remove).
- **Admins only, and no emails** (owner's choice): organizers' pages are unchanged, and the cook isn't emailed
  about a move or removal; the toast reminds the admin to tell them. A moved sign-up's reminder is reset so it
  goes out the evening before the new day.
- Moving into a full meal shows a warning and "להעביר בכל זאת" (move anyway); closed days are labeled but allowed.
- Migration `20261123000000_admin_edit_signups.sql` (`meal_admin_list_signups`, `meal_admin_move_signup`,
  `meal_admin_remove_signup`; admin-only, not callable by visitors) is **applied live**. Tests:
  `tests/sql/admin_signups.test.sql`, `tests/localApi.test.ts`.

## "More help" tab: babysitting, cleaning, rides... (admins only, 2026-12-28)

Owner: special help beyond meals, only in special times; admins write who helps, which day and what hours; only admins see it.
- Table `public.meal_help` (closed to the browser): family, kind (`babysitting`, `cleaning`, `rides`, `shopping`, `school` = to and from school, `other` + a typed name), helper name, optional phone, day, start and end time, note. Deleted with the family.
- RPCs (admins only): `meal_admin_list_help()`, `meal_admin_save_help(p)` (adds, or changes when `p.id` is set), `meal_admin_delete_help(id)`.
- Admin page tab **עזרה נוספת** (`src/pages/AdminHelp.tsx`): "הוספת עזרה" opens a form (family = an approved board, kind chips with pictures, who, phone, day, hours as 24-hour 15-minute lists, note). Families show closed with how many times and the kinds' pictures; tapping opens the days with edit and remove. Nothing about it appears on the public family page.
- The main admin's phone is **not** saved anywhere (owner's choice), so no texts go out; new requests reach the main admin by email.

## One main admin approves requests; told by email and text (2026-12-28)

Owner: "Only the main admin can approve or decline a new family's meal request", and the main admin is told by email and by text message.
- `meal_admins.is_main` (at most one). Which admin is main is **data on the live database**, never in the repo. Set it with SQL: `update public.meal_admins set is_main = (email = '<main email>');`
- `meal_admin_review`: approving (also putting a board back online) and declining need the main admin (`main_admin_only` error). Taking offline, editing, moving cooks, reminders, adding admins: every admin, as before. With **no** main admin set, any admin may approve (no lock-out).
- `meal_admin_me` returns `isMain` and `canApprove`; `meal_admin_list_admins` returns `isMain` (main first). The main admin can't be removed.
- Admin page: other admins see "רק המנהל/ת הראשי/ת מאשר/ת או דוחה בקשות" instead of the approve/decline buttons; the admins list shows a "מנהל/ת ראשי/ת" badge.
- `meal-notify-request` emails only the main admin (all admins if none is set), and can send a text via Twilio to `MEAL_MAIN_ADMIN_PHONE` (not set: the owner said not to save the number). Texts need Supabase Edge Function secrets: `MEAL_TWILIO_ACCOUNT_SID`, `MEAL_TWILIO_AUTH_TOKEN`, `MEAL_TWILIO_FROM` (a Twilio number or sender name) and `MEAL_MAIN_ADMIN_PHONE`. Without them the text is skipped and the email still goes.
- Demo mode: `localStorage.nmc.demoNotMain = '1'` shows the page as a non-main admin.

## Every admin sees and does the same (2026-12-28)

Owner: "there shouldn't be any difference between any admins".
- Checked: every admin database function only checks "is an admin" (`meal_private.require_admin()`); none filters by which admin added or approved a family. The admin page already showed all families to every admin.
- The one difference was "החשבון שלי" (`/me`): it listed only the families the signed-in person requested. For admins it now lists **all** families ("כל המשפחות"), with each one's status and its organizer-page link, the same for every admin. Neighbors who aren't admins still see only their own requests.
- The only rule left: an admin can't remove themself (or the last admin), so the site can't lock itself out.
- No database change.

## Admin page: three tabs, meals by family (2026-12-15)

Owner: "too many tabs" and "show me each family individually, and if I want to go into a family, I can choose which one".
- Tabs are now **לוחות / כל הארוחות / מנהלים**. "לוחות" has a filter row: ממתינות (count badge; the page opens here when requests are waiting, otherwise on פעילים), פעילים, נדחו / הוסרו (declined and taken-offline together, under two headings).
- "כל הארוחות" shows one closed card per family (dates, number of meals, today's reminded count). Tapping a card opens that family's whole week: days, cooks, phones, dish, the Reminded box and the move/edit/remove buttons. Tap again to close. While searching, matching families open by themselves.
- Board cards under לוחות are closed too: just the family name, dates and counts. Tapping opens everything (details, address, phone, the cooks list already open, and the buttons).
- **Finished weeks:** once a board's last day has passed it is "finished" automatically (by date, `boardFinished` in `src/lib/schedule.ts`). The public page shows a green "השבוע הסתיים ✓" sign with thanks and a link to open a new request, and hides the WhatsApp share; past days already take no cooks. In admin it moves from פעילים to a new הסתיימו filter, and gets a "הסתיים ✓" badge in כל הארוחות (finished families sink to the bottom). Wanting meals again means a new request; an admin can still extend the dates by editing.
- No database change.

## Moving a board's dates moves the cooks too (2026-12-02)

- Owner's request: when an admin changes a board's first day in "עריכה", every upcoming cook **keeps their
  weekday**: Sunday's cook goes to the Sunday in the new dates (the one closest to "the same number of days
  later"), Friday's to the Friday, and so on. If that weekday has no free place in the new dates, the meal goes
  to the nearest open day that **isn't Friday or Shabbat** (marked in the form); if there's
  nowhere, it's flagged. A cook whose day stays the same isn't listed. The form shows each cook's old and new day,
  with a switch to change the dates without moving anyone. Past meals don't move. Moved meals get the reminder
  again and their "מתוזכרת" tick cleared. Admins only; no emails.
- Planning is in `src/lib/shift.ts` (tests: `tests/shift.test.ts`). Saving uses `meal_admin_update_board_move`
  (migration `20261202000000_admin_move_board_with_cooks.sql`, **applied live**), which saves the board and all
  moves together (tests: `tests/sql/admin_move_board.test.sql`).

## Delivery hours must be chosen (2026-12-01)

- Owner's request: in a new request the drop-off hours ("שעת מסירה") start empty, and the days step won't move on
  until both "from" and "to" are chosen (and "to" is after "from"). The Friday/holiday-eve hours keep their
  default. The same check applies when an organizer or admin edits. No database change.
- The hour pickers are lists of times every 15 minutes (06:00–23:45), always in **24-hour format** (15:00, not
  3:00 PM), on every phone. A saved time not on the list stays selectable.

## Delivery address: building, entrance, floor, apartment (2026-12-01)

- Owner's request: in the request form (and the admin/organizer edit forms) the delivery address is four fields:
  **building** number (typed), **entrance** (chosen: א, ב, ג, or "בלי כניסה" for buildings without one),
  **floor** and **apartment** (typed). Helpers in `src/lib/address.ts`. It's saved in the existing `address`
  field as one line, e.g. "בניין 66, כניסה א, קומה 3, דירה 12", and read back into the fields when editing.
  An address typed before this shows as a note until the fields are filled in. Tests: `tests/address.test.ts`.
- **A request can't be sent without building, entrance, floor, apartment and the delivery phone**: the form marks
  each missing one "שדה חובה" (also when an organizer or admin edits). The server refuses a new request with an
  empty address or phone: migration `20261201000000_request_needs_address_phone.sql` (`meal_create_board`),
  **applied live** (2026-12-01, right after PR #11's form went live).

## Past days stay visible (2026-11-30)

- Owner's request: days that have passed stay on the meal board in their place (faded, can't be taken), with who
  cooked. The "show past days" button is gone. In "כל הארוחות" on `/admin`, past meals also stay in the list
  (faded); the "show past meals" switch is gone. No database change.

## Cooks give name, cell phone and email (2026-11-29)

- Owner's request: signing up to cook requires **name, cell phone and email**, typed in the form. Still **no
  sign-in** (no Google, no emailed link). The dish and the note stay optional. The phone is seen only by the
  organizers and the admins.
- Migration `20261129010000_cook_phone_email_required.sql` (stricter `meal_private.validate_contact`) is
  **applied live** (2026-11-30, right after PR #10's form went live). Older sign-ups saved without a phone or
  email stay as they are.

## "מתוזכרת / Reminded" checkbox for admins (2026-11-29)

- Every meal on `/admin` (in "כל הארוחות" and each board's "הרשמות") has a "מתוזכרת / Reminded" checkbox. The
  admin who reminds a cook (usually the morning of the meal) ticks it; other admins see who ticked it and when.
  It can be unticked. Moving a meal to another day clears it. Admins only (cooks and organizers never see it), no emails.
- In "כל הארוחות", today's meals not yet ticked are highlighted ("עדיין לא תוזכרה"), with a count at the top
  ("היום: X מתוך Y תוזכרו").
- Migration `20261129000000_admin_reminded.sql` (columns `reminded_at`/`reminded_by`, `meal_admin_set_reminded`,
  admin lists include them via `meal_private.admin_signup_json`) is **applied live**.
  Tests: `tests/sql/admin_reminded.test.sql`, `tests/localApi.test.ts`.

## Cooks don't need to sign in (2026-11-24, urgent fix)

- After the first real board was shared on WhatsApp, almost nobody could sign up: the board asked cooks to
  sign in first, the emailed sign-in link opens in a different browser than WhatsApp's (so it can't finish),
  and Google's screen says "continue to vipbambqmpjftdzouwsi.supabase.co".
- Now anyone with the link can take a meal by filling in the form (name, phone, email). Signing in is optional
  (a signed-in cook's name/email are filled in and the meal shows under "my meals"). **Sending a meal request
  still requires signing in.**
- Migration `20261124010000_cooks_no_signin.sql` (`meal_sign_up` without the sign-in check) is **applied live**.
- Then (owner's request) cooks only have to give their **name**; "what are you bringing" stays first, and phone
  and email are optional (an email still gets the evening-before reminder). Migration
  `20261124020000_cook_name_only.sql` (looser `validate_contact`, phone may be empty) is **applied live**.
  Organizer/admin pages hide call/WhatsApp buttons when there's no phone.
- To make Google sign-in look trustworthy, the owner can set a custom domain or brand the Google OAuth
  consent screen (shared with the other app); not needed for cooks anymore.

## Admins edit anything (2026-11-24)

- Each board on `/admin` has "עריכה" (Edit): one form with everything (family, food, meals and delivery times,
  dates and open/closed days, address/instructions/phone/organizer email). It replaced the separate "Edit dates
  and days" button. Saving keeps the status. If the change leaves cooks on a closed day, outside the dates or on
  a removed meal, the form names them first ("שמירה בכל זאת" to save anyway).
- Each cook (in a board's "הרשמות" list and in "כל הארוחות") has "עריכה" for name, phone, email, dish and note.
- No emails for either. Migration `20261124000000_admin_edit_board.sql` (`meal_admin_update_board`,
  `meal_admin_update_signup`; admin-only) is **applied live**. Tests: `tests/sql/admin_edit_board.test.sql`,
  `tests/localApi.test.ts`.

## Admin button in the top bar (2026-11-24)

- Signed-in admins see a purple "ניהול" (Admin) button with a shield next to "בית" (Home), from any page, that
  goes to `/admin`. Others never see it (checked with `meal_admin_me`). On small phones it's the shield icon only
  (the word shows from 430px in Hebrew, and on wider screens in English, whose site name is longer).

## All meals in one place (2026-11-23)

- `/admin` has a "כל הארוחות" (All meals) tab: every meal on approved boards, grouped by day from today
  ("היום"/"מחר" marked), each with the family (links to the board), the cook's name, phone and email (tap to
  call or write), and the dish. Search by family, cook, phone, email or dish; a switch shows past meals too.
  "העברה ליום אחר" and "הסרה" work here as on each board. Emails are only shown, never sent automatically.
- Migration `20261123030000_admin_all_meals.sql` (`meal_admin_list_meals`, admin-only, read-only) is
  **applied live**. Tests: `tests/sql/admin_meals.test.sql`, `tests/localApi.test.ts`.

## Calendar belongs to admins once a request is sent (2026-11-23)

- Organizers choose the dates and open/closed days when they send a request. After that only admins change them:
  "עריכת תאריכים וימים" on each board on `/admin` (dates, Shabbat/holiday switches, tap a day to close/reopen).
  If the request is **declined**, the organizer may change the calendar again and resend it.
- The organizer page shows the calendar read-only with a note to contact the admins; other details (food,
  meals per day, delivery times, address) stay editable.
- Closing days or shortening the dates keeps people already signed up; the dialog warns and names the people
  newly affected, and the admin sign-up list marks anyone on a closed day ("מחוץ לתאריכים הנוכחיים או ביום סגור").
  No emails.
- Migrations: `20261123010000_admin_calendar.sql` (`meal_admin_update_calendar`, **applied live**) and
  `20261123020000_organizer_calendar_lock.sql` (organizers' `meal_update_board` keeps the calendar unless declined).
  Both **applied live** (the lock right after PR #5 merged). Tests: `tests/sql/admin_calendar.test.sql`, `tests/localApi.test.ts`.

## Sign-in, take offline, delete (2026-11-22, PR #4)

- **One sign-in page for everyone** at `/login` (Google or an emailed link; `?next=` returns people where they
  were, same-site paths only). The header shows "כניסה" when signed out. `/admin` and `/me` send signed-out
  visitors there. Admins see an "admin area" button after signing in.
- **Signing in is required** to send a meal request (`/new`) or to sign up to cook. Enforced in SQL by migration
  `20261122030000_signin_required.sql` (`signin_required` error). **Apply that migration when PR #4 merges**, not
  before: the live site before #4 still lets visitors request without signing in. Private links (`/m/…`, `/s/…`)
  keep working without signing in. Demo mode acts as a signed-in user.
- **Take offline / delete:** new status `offline` (migration `20261122020000_offline_status.sql`, applied live).
  Admins: "הורדה מהאתר" on approved boards, "החזרה לאתר" on the "הוסרו מהאתר" tab, and "מחיקה לצמיתות" on
  every board with a confirmation. Offline boards are hidden, take no sign-ups and get no reminders.
- **Redirect URLs:** for sign-in to return to any page, Supabase → Authentication → URL Configuration must allow
  `https://neighborly-meal-circle.netlify.app/**`. To sign in on deploy previews, also allow
  `https://*--neighborly-meal-circle.netlify.app/**`; otherwise previews send people to the project's Site URL
  (the other app's site).

## What it is

A Hebrew-first (RTL) web app, with English, for organizing meals for a family after a birth, during illness,
or in hard times. An organizer sends a **meal request**; a **site admin approves** it; the organizer shares the
board link (usually in a WhatsApp group); neighbors pick a meal to cook and get an **email reminder the evening
before**. No user accounts except for admins. Light purple theme, light/dark following the system.

It rebuilds an earlier Lovable app (`neighborly-meal-circle.lovable.app`) with a new design and more features.

## Current state at a glance

| Area | State |
| --- | --- |
| Site | Live on Netlify (`neighborly-meal-circle`), deploys from this branch. Env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable), `VITE_EMAIL_ENABLED=true` |
| Database | Live; migrations `meal_boards_init`, `meal_approval_admins`, `meal_reminder_schedule`, `meal_organizer_email_lookup`, `meal_accounts` |
| Email | Resend, sending domain `meals.dafsync.com` (verified; DNS at Spaceship, subdomain records only). Function secrets `MEAL_RESEND_API_KEY`, `MEAL_EMAIL_FROM`, `MEAL_SITE_URL` are set |
| Email functions | 5 deployed (v3, 2026-11-22): claim-before-send + Resend `Idempotency-Key` |
| Reminders | pg_cron daily 16:07 UTC (18:07 Israel winter). Dry run on 2026-11-22 found the TEST sign-up for Nov 23 |
| Admins | 2 emails in `meal_admins`; one has signed in successfully |
| Google sign-in | **Built, switched off.** Optional for everyone (fills in details, "my requests and meals" at `/me` on any device); admins get it next to the email link. Turns on with `VITE_GOOGLE_AUTH_ENABLED=true` after the setup below |
| Supabase Auth | SMTP via Resend (`smtp.resend.com:465`), 30 emails/hour, redirect URL `<site>/admin` added. Site URL left as the other app's. **New sign-ups ON** (shared setting, see below) |

GrokBot's end-to-end test on 2026-11-22 passed: admin notification, admin sign-in (email landed in spam),
approval email, sign-up thank-you and organizer notice. **Pending: the reminder email from tonight's run.**

## Next tasks (in order)

1. **After tonight's reminder (18:07 Israel, Nov 22):** confirm the TEST neighbor got it, then delete the TEST board
   ("בדיקה TEST", slug `61ee215f1792`) from `/admin` or with
   `delete from public.meal_boards where slug = '61ee215f1792';`. Its management link is in GrokBot's notes, not here.
2. **Rotate the Resend API key** (it appeared in a tool log). Create a new key with **sending access only**, limited
   to `meals.dafsync.com`, set it as `MEAL_RESEND_API_KEY` and as the Auth SMTP password, then delete the old key.
3. **Apply the Auth email templates** in `supabase/templates/` (Supabase → Authentication → Emails → Magic link and
   Confirm signup). They are neutral on purpose; see the shared-Auth note below.
4. **Set up Google sign-in** (owner asked for it; code is live but hidden):
   1. Google Cloud console → APIs & Services → OAuth consent screen: External; app name "שכנות למען שכנות";
      support email; scopes `email`, `profile`, `openid` only; then **Publish app** (in "Testing" only listed test
      users can sign in). No logo, so no verification is needed.
   2. Credentials → Create OAuth client ID → Web application. Authorized JavaScript origin
      `https://neighborly-meal-circle.netlify.app`; authorized redirect URI
      `https://vipbambqmpjftdzouwsi.supabase.co/auth/v1/callback`.
   3. Supabase → Authentication → Sign In / Providers → Google: enable, paste the client ID and secret.
   4. Supabase → Authentication → URL Configuration → Redirect URLs: add
      `https://neighborly-meal-circle.netlify.app/**` (people return to the page they were on).
   5. Netlify → Site configuration → Environment variables: `VITE_GOOGLE_AUTH_ENABLED=true`, then
      Deploys → Trigger deploy (Vite reads the variable at build time).
   6. Test: Continue with Google from `/me`, send a request, confirm it appears on `/me`; sign in at `/admin` with
      an admin's Google account.
   Keep **"Allow new users to sign up" ON**: first-time Google sign-ins need it. Because that also lets anyone create
   email accounts that send confirmation mail from `meals.dafsync.com`, consider turning on Supabase Auth's CAPTCHA
   protection (Authentication → Attack Protection) and adding the widget, or watch the Resend logs.
5. **Decide on a dedicated Supabase project** (see "Shared project"). Recommended before real use grows.

## Shared Supabase project (read before touching the database)

- Project `vipbambqmpjftdzouwsi`, named **"signature-filings"**, region us-east-1, free plan. It also hosts an
  unrelated orders app (`customers`, `orders`, `order_items`, `admin_users`, `contact_messages`). The free plan's
  2-project limit forced the sharing. **Don't touch the other app's tables, functions, policies or Auth settings
  beyond what the meal app needs.**
- Everything for this app is prefixed: tables `meal_*`, browser functions `public.meal_*`, helpers in the
  `meal_private` schema, Edge Functions `meal-*`, secrets `MEAL_*`, cron job `meal-send-reminders`.
- Supabase Auth (users, SMTP, templates, redirect URLs, the sign-up switch) is shared. A meal admin's Auth account
  can't see the other app's data: every policy there requires its own `admin_users` row (checked 2026-11-22).
- Because SMTP is shared, **all of the other app's Auth emails now also come from "שכנות למען שכנות"
  &lt;meals@meals.dafsync.com&gt;**, and any template change affects both apps. That's why the templates in
  `supabase/templates/` don't name either app.
- The free project pauses after about a week without activity, which takes both apps down.
- The security advisor flags the `meal_*` functions as callable without signing in and the `meal_*` tables as
  "RLS enabled, no policy". Both are deliberate (see Architecture). Two other warnings belong to the other app.

## Live data you should know about

- **TEST board** "בדיקה TEST" (slug `61ee215f1792`), with one TEST sign-up for dinner on Nov 23. Delete it after
  tonight's reminder is confirmed.
- **One real request** (Nov 18 – Dec 1, 1 past sign-up; the only real `pending` board) existed before approvals. When the
  approval migration added `status`, it became `pending`. The owner chose to leave it waiting for an admin.
  Don't approve or delete it yourself.
- `meal_admins` holds the 2 emails the owner chose. Add or remove admins only when the owner asks.
- One Auth user was created for the meal app (the first admin), by GrokBot.

## Architecture

1. **Capability links, accounts optional.** Public slug `/b/:slug`; neighbor's own sign-up `/s/:token`; organizer
   `/m/:token`. Tokens are 18 random bytes, base64url. Signing in with Google is optional: when signed in,
   `meal_create_board` / `meal_sign_up` record `created_by` / `user_id` (= `auth.uid()`), `meal_my_activity()` lists
   them on `/me`, and `meal_link_my_items()` links items whose links are saved on the device (only unclaimed ones,
   and only with the owner/edit token). Both are callable by `authenticated` only.
2. **Tables are closed to the browser.** RLS on, no policies, no grants to `anon`/`authenticated`. The browser calls
   only `SECURITY DEFINER` functions `public.meal_*`, which check the slug, token, or (for `meal_admin_*`) that the
   signed-in user's **confirmed** email is in `meal_admins`. Supabase grants new public functions to `anon` by
   default, so the migrations revoke what visitors must not call.
3. **Approval:** `meal_boards.status` is `pending | approved | declined`. Only approved boards are visible or take
   sign-ups. Editing a declined board sets it back to pending. Admin actions: approve, decline with a note,
   move back to waiting, delete, manage the admin list (can't remove yourself or the last admin).
4. **Privacy:** the public board shows first names only. Address/phone go to a sign-up token holder; the
   organizer's email only to managers and admins.
5. **Rules exist twice.** Client: `src/lib/api/validate.ts` and `src/lib/schedule.ts`. Server: the SQL functions.
   `src/lib/api/local.ts` is a **demo mode** with the same rules (used when no Supabase env vars are set; the visitor
   acts as a demo admin there). Keep all three in step.
6. **Closed days are stored** (`blocked_dates`): Shabbat/Yom Tov (Israel or diaspora calendar via `@hebcal/core`)
   plus the organizer's manual changes. The server enforces the stored list.
7. **Email is opt-in on the client:** the app calls the Edge Functions only when `VITE_EMAIL_ENABLED=true`.

## Email functions (all deployed with JWT verification off; each checks its own caller)

| Function | Trigger | Caller check |
| --- | --- | --- |
| `meal-notify-request` | App, after a request is sent | Organizer's manage token; claims `admins_notified_at` |
| `meal-notify-decision` | App, after an admin approves/declines | Caller's Supabase session must be a listed, confirmed admin |
| `meal-notify-signup` | App, after a sign-up | Neighbor's edit token; claims `notified_at` |
| `meal-send-reminders` | pg_cron daily 16:07 UTC | Secret in Supabase Vault, checked by `meal_check_cron_secret` (service role only). Body `{"dryRun": true}` reports without sending |
| `meal-recover-links` | `/links` page | None needed; always answers OK; exact lookup via `meal_organizer_board_ids` (service role only) |

Every send is **claimed before sending** and the claim is released if the send fails, and every email carries a
Resend `Idempotency-Key`, so a retry can't deliver a second copy. Shared code: `supabase/functions/_shared/logic.ts`
(pure, unit-tested by `tests/email.test.ts`) and `common.ts` (Deno env, Supabase client, sending).
`supabase/config.toml` records `verify_jwt = false` for all five, matching the live deployment.

To redeploy with the Supabase MCP tool, upload `index.ts` plus `../_shared/common.ts` and `../_shared/logic.ts`.
The cron job, Vault secret and check function are in `supabase/setup/meal_reminder_schedule.sql`.

To check the reminder job without sending (run in the SQL editor, then read `net._http_response`):

```sql
select net.http_post(
  url := 'https://vipbambqmpjftdzouwsi.supabase.co/functions/v1/meal-send-reminders',
  headers := jsonb_build_object('Content-Type', 'application/json',
    'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'meal_cron_secret')),
  body := '{"dryRun": true}'::jsonb);
```

## Routes

`/` home · `/new` request wizard · `/b/:slug` board · `/s/:token` my sign-up · `/m/:token` organizer ·
`/admin` admin sign-in and review · `/me` my requests and meals (Google) · `/links` find your links.

## Verified on 2026-11-22

- Google sign-in: SQL tests (`tests/sql/accounts.test.sql`) cover linking, isolation between accounts, and
  visitors being refused. In the browser, with the setting off no Google UI appears; with it on the buttons appear
  (header, `/me`, `/admin`, wizard, sign-up form) and hand off to Supabase's Google authorize URL with the right
  return page. **Not tested:** a real Google sign-in (needs the OAuth client).

- After porting PR #1: `npx vitest run` 22 tests pass (adds DST, idempotency-key, email-format and branding tests);
  SQL suites pass including the exact organizer lookup; `deno check` passes for all five functions. Live: the
  lookup migration is applied, all five functions answer harmless probes as expected with no errors in the logs,
  and a reminder dry run found exactly the TEST sign-up for tomorrow.

- `npx vitest run`: 12 tests pass. `npm run build` passes. `deno check supabase/functions/meal-*/index.ts` passes.
- `npm run test:db -- <psql args>`: `tests/sql/rpc.test.sql` and `tests/sql/admin.test.sql` pass on Postgres 16 (uses a
  stand-in `auth` schema; creates and drops its own database).
- Browser (Playwright), demo mode: request → pending → admin declines with a note → organizer edits → admin approves →
  neighbor signs up (email required and validated) → edits → organizer view. Hebrew phone layout has no sideways scroll.
- Live: request → hidden while pending → approved (by SQL, since no admin has signed in) → sign-up; `meal-notify-request`
  and `meal-notify-signup` returned 200. Visitors are refused by `meal_admin_*`, `meal_admins`, and
  `meal_check_cron_secret`. The reminder job ran through pg_cron's path and returned `{"ok":true,"day":"<tomorrow>","sent":0}`.
  Test data was deleted.
- **Never verified:** an email actually being delivered, and an admin signing in with a real link.

## Other open items

1. No abuse protection: anyone can send many requests or sign-ups. Consider rate limiting or a captcha.
2. Migration history: applied via the Supabase MCP tool as `meal_boards_init`, `meal_approval_admins`,
   `meal_reminder_schedule`, `meal_organizer_email_lookup`, `meal_accounts`, so remote versions differ from the local file names.
   Run `supabase migration repair` before any `supabase db push`.
3. Admin sign-in emails land in spam: brand-new sending domain plus the default template. The templates in
   `supabase/templates/` should help; moving DMARC from `p=none` to `p=quarantine` after a few weeks of clean sending also helps.
4. Bundle about 600 KB (190 KB gzip), mostly `@hebcal/core` and Supabase. Code-split routes if load time matters.
5. Not built yet: other kinds of help besides meals, a thank-you wall, multi-board dashboard, templates, a theme toggle,
   browser tests committed to the repo.

## Run it

```bash
npm install
npm run dev     # demo mode without .env
npm test
npm run build
npm run test:db -- -h localhost -p 5432 -U postgres
```

## Map of the code

```
src/lib/types.ts           domain types and limits
src/lib/schedule.ts        day kinds, closed days, progress, delivery windows
src/lib/jewishCalendar.ts  holidays and Hebrew dates
src/lib/i18n.tsx           all UI text, Hebrew and English
src/lib/api/               Api interface; supabase.ts, local.ts (demo), validate.ts
src/pages/                 Home, NewBoard, PublicBoard, MySignup, Manage, Links, Admin
src/components/            ui kit, Calendar, BoardForm, BoardView, SignupParts, Layout
supabase/migrations/       portable schema and functions (run by the test script)
supabase/setup/            project-specific reminder schedule
supabase/functions/        meal-* Edge Functions; _shared/logic.ts (pure) and common.ts (Deno)
supabase/templates/        Auth email templates to paste into the dashboard
tests/                     vitest (app + email logic) + sql/*.test.sql
netlify.toml               build settings (Node 22) and the SPA fallback
```

## Conventions

- Prefix every new database object, function, secret and job with `meal`.
- All user-facing text goes in `src/lib/i18n.tsx`, in both languages.
- Logical CSS only (`ms-`, `me-`, `start-`, `end-`) so RTL works; colors are tokens in `src/index.css`.
- Never commit `.env`; never put secrets in `VITE_*` variables.
