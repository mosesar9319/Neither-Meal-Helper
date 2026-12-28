import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { CalendarClock, Check, ChevronDown, EyeOff, ExternalLink, Info, LogOut, Pencil, Phone, RotateCcw, Search, Trash2, Undo2, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { FamilySection, FoodSection, PrivateSection, ScheduleSection, validateBoard, type Errors } from '../components/BoardForm';
import { SignupFields, useSignupForm } from '../components/SignupParts';
import { AdminHelp } from './AdminHelp';
import { BoardSummary } from '../components/BoardView';
import { LoadingState, Page, useTitle } from '../components/Layout';
import {
  Badge,
  Button,
  Card,
  Dialog,
  Field,
  Segmented,
  Select,
  Spinner,
  Switch,
  TextArea,
  TextInput,
  buttonClass,
  cx,
  useConfirm,
  useToast,
} from '../components/ui';
import { ApiError, api } from '../lib/api';
import { addDays, diffDays, formatDate, formatRange, todayISO } from '../lib/dates';
import { SLOT_LABELS, useI18n } from '../lib/i18n';
import { boardFinished, computeBlockedDates, computeDays } from '../lib/schedule';
import { planShift } from '../lib/shift';
import type { AdminEntry, AdminMeal, AdminRequest, BoardInput, BoardStatus, MealSlot, Signup } from '../lib/types';

type Tab = 'boards' | 'meals' | 'help' | 'admins';

/** Whether this admin may approve and decline requests (only the main admin, owner's request). */
const CanApproveContext = createContext(true);

// ---------------------------------------------------------------- edit everything on a request (admins)

function EditBoardDialog({ r, onClose, onSaved }: { r: AdminRequest; onClose: () => void; onSaved: () => void }) {
  const { t, f, lang } = useI18n();
  const toast = useToast();
  const [draft, setDraft] = useState<BoardInput>(() => ({
    familyName: r.familyName,
    startDate: r.startDate,
    endDate: r.endDate,
    slots: r.slots,
    perSlot: r.perSlot,
    details: r.details,
    private: r.private,
  }));
  const [errors, setErrors] = useState<Errors>({});
  const [affected, setAffected] = useState<Signup[] | null>(null);
  const [busy, setBusy] = useState(false);
  const warning = useRef<HTMLDivElement>(null);
  // Moving the dates moves the cooks too (owner's request): plan where each one goes.
  const [signups, setSignups] = useState<Signup[] | null>(null);
  const [moveCooks, setMoveCooks] = useState(true);
  useEffect(() => {
    api.admin.listSignups(r.slug).then(setSignups, () => setSignups([]));
  }, [r.slug]);
  const delta = draft.startDate && r.startDate ? diffDays(r.startDate, draft.startDate) : 0;
  const moves = useMemo(
    () =>
      signups && delta !== 0 && draft.startDate <= draft.endDate
        ? planShift(
            signups,
            r.startDate,
            { startDate: draft.startDate, endDate: draft.endDate, slots: draft.slots, perSlot: draft.perSlot, blockedDates: computeBlockedDates(draft) },
            todayISO(),
          )
        : [],
    [signups, delta, draft, r.startDate],
  );
  const shifting = moveCooks && moves.length > 0;
  useEffect(() => {
    if (affected) warning.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [affected]);
  const change = (next: BoardInput) => {
    setDraft(next);
    setAffected(null);
    if (Object.keys(errors).length) setErrors(validateBoard(next, t));
  };

  const save = async () => {
    const errs = validateBoard(draft, t);
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast(t.fixErrors, 'error');
      return;
    }
    setBusy(true);
    try {
      // Warn once about people this change leaves on a closed day, outside the dates, or on a meal that was removed.
      if (!affected) {
        const closed = new Set(computeBlockedDates(draft));
        const wasOk = (s: Signup) => !offSchedule(r, s);
        const moving = new Set(shifting ? moves.map((m) => m.id) : []);
        const hit = (await api.admin.listSignups(r.slug)).filter(
          (s) =>
            !moving.has(s.id) &&
            s.date >= todayISO() &&
            wasOk(s) &&
            (s.date < draft.startDate || s.date > draft.endDate || closed.has(s.date) || !draft.slots.includes(s.slot)),
        );
        if (hit.length) {
          setAffected(hit);
          return;
        }
      }
      if (shifting) {
        // A meal with no day inside the new dates stays where it is (it shows as outside the dates).
        const inRange = moves.filter((m) => m.to >= draft.startDate && m.to <= draft.endDate);
        await api.admin.updateBoardMove(r.slug, draft, inRange.map((m) => ({ id: m.id, date: m.to })));
      } else {
        await api.admin.updateBoard(r.slug, draft);
      }
      toast(t.editRequestSaved);
      onSaved();
    } catch {
      toast(t.error, 'error');
    } finally {
      setBusy(false);
    }
  };

  const sections = [
    { title: t.stepFamily, body: <FamilySection value={draft} onChange={change} errors={errors} forAdmin /> },
    { title: t.stepFood, body: <FoodSection value={draft} onChange={change} /> },
    { title: t.stepSchedule, body: <ScheduleSection value={draft} onChange={change} errors={errors} /> },
    { title: t.stepPrivate, body: <PrivateSection value={draft} onChange={change} errors={errors} /> },
  ];

  return (
    <Dialog open wide onClose={onClose} title={t.editRequestTitle}>
      <form
        className="space-y-6"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <p className="text-muted">{t.editRequestHint}</p>
        {sections.map((x) => (
          <section key={x.title} className="space-y-4 border-t border-line pt-5">
            <h3 className="text-xl font-bold">{x.title}</h3>
            {x.body}
          </section>
        ))}
        {moves.length > 0 && (
          <div className="space-y-3 rounded-2xl border border-primary/30 bg-primary-soft/40 p-4">
            <Switch
              checked={moveCooks}
              onChange={setMoveCooks}
              label={f('moveCooksLabel', { n: moves.length })}
              hint={t.moveCooksHint}
            />
            {moveCooks && (
              <ul className="space-y-1.5 text-sm">
                {moves.map((m) => (
                  <li key={m.id} className={cx(m.problem && 'text-warn')}>
                    <span className="font-medium">{m.name}</span> · {SLOT_LABELS[lang][m.slot]}: {formatDate(m.from, lang)} {lang === 'he' ? '←' : '→'} {formatDate(m.to, lang)}
                    {m.adjusted && <span className="text-muted"> ({t.shiftAdjusted})</span>}
                    {m.problem && <span className="font-medium"> ({t.shiftProblem})</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {affected && (
          <div ref={warning} role="alert" className="space-y-2 rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn">
            <p>{t.calendarAffects}</p>
            <ul className="list-disc ps-5">
              {affected.map((s) => (
                <li key={s.id}>
                  {formatDate(s.date, lang)} · {SLOT_LABELS[lang][s.slot]} · {s.name}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="sticky bottom-0 -mx-5 flex flex-wrap justify-end gap-2 border-t border-line bg-surface px-5 py-3 sm:-mx-7 sm:px-7">
          <Button variant="secondary" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy && <Spinner />}
            {affected ? t.saveAnyway : t.save}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** An admin fixing a cook's name, phone, email, dish or note. */
function EditSignupDialog({ s, onClose, onSaved }: { s: Signup; onClose: () => void; onSaved: () => void }) {
  const { t, f } = useI18n();
  const toast = useToast();
  const form = useSignupForm({ name: s.name, phone: s.phone, email: s.email, dish: s.dish, note: s.note });
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onClose={onClose} title={f('editCookTitle', { name: s.name })}>
      <form
        className="space-y-5"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          if (!form.validate()) return;
          setBusy(true);
          try {
            await api.admin.updateSignup(s.id, form.value);
            toast(t.cookSaved);
            onSaved();
          } catch {
            toast(t.error, 'error');
          } finally {
            setBusy(false);
          }
        }}
      >
        <SignupFields value={form.value} onChange={form.setValue} errors={form.errors} forAdmin />
        <p className="text-sm text-muted">{t.noEmailNote}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy && <Spinner />}
            {t.save}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------- who cooks when (admins can move or remove)

/** The parts of a board the move dialog needs (an admin request, or the board of a meal in "all meals"). */
type BoardShape = Pick<AdminRequest, 'startDate' | 'endDate' | 'slots' | 'perSlot' | 'blockedDates' | 'details'>;

const offSchedule = (b: BoardShape, s: Signup) =>
  s.date < b.startDate || s.date > b.endDate || b.blockedDates.includes(s.date) || !b.slots.includes(s.slot);

function MoveDialog({ r, s, list, onClose, onMoved }: { r: BoardShape; s: Signup; list: Signup[]; onClose: () => void; onMoved: () => void }) {
  const { t, f, lang } = useI18n();
  const toast = useToast();
  const [date, setDate] = useState(s.date);
  const [slot, setSlot] = useState<MealSlot>(s.slot);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);
  const days = computeDays(r);
  const closed = new Set(r.blockedDates);
  const taken = list.filter((x) => x.date === date && x.slot === slot && x.id !== s.id).length;
  const same = date === s.date && slot === s.slot;

  const move = async (force: boolean) => {
    setBusy(true);
    try {
      await api.admin.moveSignup(s.id, date, slot, force);
      toast(t.movedSignupToast);
      onMoved();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'slot_full') setFull(true);
      else toast(t.error, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} title={f('moveTitle', { name: s.name })}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!same) void move(full);
        }}
      >
        <Field id={`move-day-${s.id}`} label={t.moveDay}>
          <Select
            id={`move-day-${s.id}`}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setFull(false);
            }}
          >
            {days.map((d) => (
              <option key={d.date} value={d.date}>
                {formatDate(d.date, lang)}
                {closed.has(d.date) ? ` (${t.closed})` : ''}
              </option>
            ))}
          </Select>
        </Field>
        <div className="space-y-2">
          <p className="text-sm font-medium">{t.moveMeal}</p>
          <Segmented
            label={t.moveMeal}
            value={slot}
            options={r.slots.map((x) => ({ value: x, label: SLOT_LABELS[lang][x] }))}
            onChange={(v) => {
              setSlot(v);
              setFull(false);
            }}
          />
          <p className="text-sm text-muted">{same ? t.sameSpot : f('placesTaken', { taken, max: r.perSlot })}</p>
        </div>
        {full && (
          <p role="alert" className="rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn">
            {f('moveFullWarn', { taken, max: r.perSlot })}
          </p>
        )}
        <p className="text-sm text-muted">{t.noEmailNote}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button type="submit" disabled={busy || same}>
            {busy && <Spinner />}
            {full ? t.moveAnyway : t.moveSubmit}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** "Move to another day" and "Remove" for one sign-up. `list` is the board's sign-ups (for "places taken"). */
function SignupActions({ board, s, list, onChanged }: { board: BoardShape; s: Signup; list: Signup[]; onChanged: () => void }) {
  const { t, f, lang } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const [moving, setMoving] = useState(false);
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
        <Pencil className="size-4" aria-hidden />
        {t.editCook}
      </Button>
      <Button size="sm" variant="secondary" onClick={() => setMoving(true)}>
        <CalendarClock className="size-4" aria-hidden />
        {t.moveSignup}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="text-danger"
        onClick={async () => {
          const ok = await confirm({
            title: t.remove,
            body: f('removeSignupConfirm', { name: s.name, date: formatDate(s.date, lang) }),
            confirmLabel: t.remove,
            danger: true,
          });
          if (!ok) return;
          try {
            await api.admin.removeSignup(s.id);
            toast(t.removedSignupToast);
            onChanged();
          } catch {
            toast(t.error, 'error');
          }
        }}
      >
        <UserMinus className="size-4" aria-hidden />
        {t.remove}
      </Button>
      {editing && (
        <EditSignupDialog
          s={s}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onChanged();
          }}
        />
      )}
      {moving && (
        <MoveDialog
          r={board}
          s={s}
          list={list}
          onClose={() => setMoving(false)}
          onMoved={() => {
            setMoving(false);
            onChanged();
          }}
        />
      )}
    </div>
  );
}

/** "מתוזכרת / Reminded": an admin ticks it after reminding the cook, so the other admins know. */
function RemindedCheck({ s, onChanged }: { s: Signup; onChanged: () => void }) {
  const { t, f, lang } = useI18n();
  const toast = useToast();
  const [checked, setChecked] = useState(!!s.remindedAt);
  const [busy, setBusy] = useState(false);
  useEffect(() => setChecked(!!s.remindedAt), [s.remindedAt]);
  const when = s.remindedAt ? new Date(s.remindedAt) : null;
  const time =
    when &&
    new Intl.DateTimeFormat(lang === 'he' ? 'he-IL' : 'en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      ...(when.toDateString() === new Date().toDateString() ? {} : { day: 'numeric', month: 'short' }),
    }).format(when);
  const who = (s.remindedBy ?? '').split('@')[0];
  return (
    <label
      className={cx(
        'inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
        checked ? 'border-accent/40 bg-accent-soft text-accent' : 'border-line bg-surface hover:bg-surface-2',
        busy && 'opacity-60',
      )}
    >
      <input
        type="checkbox"
        className="size-4 accent-[var(--color-accent)]"
        checked={checked}
        disabled={busy}
        onChange={async (e) => {
          const next = e.target.checked;
          setChecked(next);
          setBusy(true);
          try {
            await api.admin.setReminded(s.id, next);
            onChanged();
          } catch {
            setChecked(!next);
            toast(t.error, 'error');
          } finally {
            setBusy(false);
          }
        }}
      />
      {t.reminded}
      {checked && when && (
        <span className="font-normal text-muted" dir="auto">
          {f('remindedMeta', { who, time: time ?? '' })}
        </span>
      )}
    </label>
  );
}

/** Name, phone and email of a cook, each tappable. */
function CookContact({ s }: { s: Signup }) {
  return (
    <p className="text-[15px]">
      <span className="font-medium">{s.name}</span>
      {s.phone && (
        <>
          {' · '}
          <a href={`tel:${s.phone}`} dir="ltr" className="underline underline-offset-4">
            {s.phone}
          </a>
        </>
      )}
      {s.email && (
        <>
          {' · '}
          <a href={`mailto:${s.email}`} dir="ltr" className="break-all underline underline-offset-4">
            {s.email}
          </a>
        </>
      )}
    </p>
  );
}

function SignupsSection({ r, onChanged }: { r: AdminRequest; onChanged: () => void }) {
  const { t, f, lang } = useI18n();
  const toast = useToast();
  // Opening a family shows its whole week straight away (owner's request).
  const [open, setOpen] = useState(true);
  const [list, setList] = useState<Signup[] | null>(null);

  const load = useCallback(async () => {
    try {
      setList(await api.admin.listSignups(r.slug));
    } catch {
      toast(t.error, 'error');
    }
  }, [r.slug, t.error, toast]);
  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const changed = () => {
    void load();
    onChanged();
  };

  return (
    <div className="rounded-2xl border border-line">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-start font-medium hover:bg-surface-2/60"
      >
        <span className="flex items-center gap-2">
          <Users className="size-4 text-primary" aria-hidden />
          {f('signupsTitle', { n: r.signupCount })}
        </span>
        <span className="flex items-center gap-1 text-sm text-muted">
          {open ? t.hideSignups : t.showSignups}
          <ChevronDown className={cx('size-4 transition-transform', open && 'rotate-180')} aria-hidden />
        </span>
      </button>
      {open && (
        <div className="border-t border-line px-4 py-3">
          {!list ? (
            <div className="py-4 text-center">
              <Spinner />
            </div>
          ) : list.length === 0 ? (
            <p className="py-2 text-muted">{t.noSignupsYet}</p>
          ) : (
            <ul className="divide-y divide-line">
              {list.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {formatDate(s.date, lang)} · {SLOT_LABELS[lang][s.slot]}
                    </p>
                    {offSchedule(r, s) && (
                      <Badge tone="warn" className="my-1">
                        {t.outsideSchedule}
                      </Badge>
                    )}
                    <CookContact s={s} />
                    {s.dish && <p className="text-sm text-muted">{s.dish}</p>}
                    <div className="mt-2">
                      <RemindedCheck s={s} onChanged={() => void load()} />
                    </div>
                  </div>
                  <SignupActions board={r} s={s} list={list} onChanged={changed} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- one request

function RequestCard({ r, onChanged }: { r: AdminRequest; onChanged: () => void }) {
  const { t, f, lang } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [editingBoard, setEditingBoard] = useState(false);
  const [note, setNote] = useState(r.reviewNote);
  const [open, setOpen] = useState(false);
  const canApprove = useContext(CanApproveContext);
  const days = computeDays(r);
  const openDays = days.filter((d) => !r.blockedDates.includes(d.date)).length;

  const review = async (status: BoardStatus, reviewNote: string, message: string) => {
    setBusy(true);
    try {
      await api.admin.review(r.slug, status, reviewNote);
      // Approval and decline emails go to the organizer; taking offline is quiet.
      if (status === 'approved' || status === 'declined') void api.notifyDecision(r.slug);
      toast(message);
      onChanged();
    } catch {
      toast(t.error, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card as="li" className="overflow-hidden">
      {/* Closed, a board is just the family's name (owner's request); tap to see everything. */}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-start hover:bg-surface-2/50 sm:px-6"
      >
        <span className="min-w-0 space-y-1">
          <span className="block text-xl font-bold">{f('familyLabel', { name: r.familyName })}</span>
          <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
            {formatRange(r.startDate, r.endDate, lang)}
            {r.status === 'approved' && boardFinished(r, todayISO()) && <Badge tone="neutral">{t.finishedBadge}</Badge>}
            {r.status === 'approved' && <Badge tone="accent">{f('signupCount', { n: r.signupCount })}</Badge>}
          </span>
        </span>
        <ChevronDown className={cx('size-5 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      {open && (
        <div className="space-y-4 border-t border-line px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
          <h3 className="text-2xl font-bold">{f('boardFor', { name: r.familyName })}</h3>
          <p className="-mt-3 text-sm text-muted">
            {f('sentOn', { date: formatDate(r.createdAt.slice(0, 10), lang) })}
            {r.reviewedBy && ` · ${f('reviewedBy', { email: r.reviewedBy })}`}
          </p>

          <p className="text-[15px]">
            <strong className="font-medium">{formatRange(r.startDate, r.endDate, lang)}</strong> · {openDays} {t.days} ·{' '}
            {r.slots.map((s) => SLOT_LABELS[lang][s]).join(', ')}
            {r.perSlot > 1 && ` × ${r.perSlot}`}
          </p>

          <BoardSummary board={r} />

          <dl className="grid gap-x-6 gap-y-2 rounded-2xl bg-surface-2/70 p-4 text-[15px] sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">{t.organizer}</dt>
              <dd>
                {r.details.organizerName || t.none}
                {r.private.organizerEmail && (
                  <>
                    {' · '}
                    <a href={`mailto:${r.private.organizerEmail}`} className="underline underline-offset-4">
                      {r.private.organizerEmail}
                    </a>
                  </>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t.contactPhone}</dt>
              <dd>
                {r.private.phone ? (
                  <a href={`tel:${r.private.phone}`} dir="ltr" className="inline-flex items-center gap-1 underline underline-offset-4">
                    <Phone className="size-3.5" aria-hidden />
                    {r.private.phone}
                  </a>
                ) : (
                  t.none
                )}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted">{t.address}</dt>
              <dd>{r.private.address || t.none}</dd>
              {r.private.instructions && <dd className="mt-1 text-sm whitespace-pre-line text-muted">{r.private.instructions}</dd>}
            </div>
          </dl>

          {(r.status === 'approved' || r.status === 'offline' || r.signupCount > 0) && <SignupsSection r={r} onChanged={onChanged} />}

          {r.reviewNote && r.status !== 'approved' && (
            <p className="rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn">
              <strong className="font-semibold">{t.adminNote}: </strong>
              {r.reviewNote}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            {!canApprove && (r.status === 'pending' || r.status === 'declined' || r.status === 'offline') && (
              <p className="w-full text-sm text-muted">{t.mainAdminOnly}</p>
            )}
            {canApprove && (r.status === 'pending' || r.status === 'declined') && (
              <Button disabled={busy} onClick={() => review('approved', '', t.approvedToast)}>
                <Check className="size-4" aria-hidden />
                {t.approve}
              </Button>
            )}
            {canApprove && r.status === 'offline' && (
              <Button disabled={busy} onClick={() => review('approved', '', t.backOnlineToast)}>
                <RotateCcw className="size-4" aria-hidden />
                {t.putBackOnline}
              </Button>
            )}
            {canApprove && r.status === 'pending' && (
              <Button variant="secondary" disabled={busy} onClick={() => setDeclining(true)}>
                <X className="size-4" aria-hidden />
                {t.decline}
              </Button>
            )}
            {r.status === 'declined' && (
              <Button variant="ghost" disabled={busy} onClick={() => review('pending', r.reviewNote, t.movedToast)}>
                <Undo2 className="size-4" aria-hidden />
                {t.moveToPending}
              </Button>
            )}
            {r.status === 'approved' && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={async () => {
                  if (!(await confirm({ title: t.takeOffline, body: t.takeOfflineConfirm, confirmLabel: t.takeOffline }))) return;
                  await review('offline', r.reviewNote, t.offlineToast);
                }}
              >
                <EyeOff className="size-4" aria-hidden />
                {t.takeOffline}
              </Button>
            )}
            {r.status === 'approved' && (
              <Link to={`/b/${r.slug}`} className={buttonClass('ghost', 'md')}>
                <ExternalLink className="size-4" aria-hidden />
                {t.viewBoard}
              </Link>
            )}
            <Button variant="secondary" disabled={busy} onClick={() => setEditingBoard(true)}>
              <Pencil className="size-4" aria-hidden />
              {t.editRequest}
            </Button>
            {r.manageToken && (
              <Link to={`/m/${r.manageToken}`} className={buttonClass('ghost', 'md')}>
                {t.organizerPage}
              </Link>
            )}
            <Button
              variant="secondary"
              className="ms-auto border-danger/40 text-danger hover:bg-danger-soft"
              disabled={busy}
              onClick={async () => {
                if (!(await confirm({ title: t.deletePermanently, body: f('deletePermanentlyConfirm', { n: r.signupCount }), confirmLabel: t.yesDelete, danger: true }))) return;
                try {
                  await api.admin.deleteBoard(r.slug);
                  toast(t.deletedToast);
                  onChanged();
                } catch {
                  toast(t.error, 'error');
                }
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              {t.deletePermanently}
            </Button>
          </div>

          {editingBoard && (
            <EditBoardDialog
              r={r}
              onClose={() => setEditingBoard(false)}
              onSaved={() => {
                setEditingBoard(false);
                onChanged();
              }}
            />
          )}

          <Dialog open={declining} onClose={() => setDeclining(false)} title={t.declineTitle}>
            <form
              className="space-y-5"
              onSubmit={async (e) => {
                e.preventDefault();
                setDeclining(false);
                await review('declined', note, t.declinedToast);
              }}
            >
              <Field id={`note-${r.slug}`} label={t.declineNote} hint={t.declineNoteHint} optional>
                <TextArea id={`note-${r.slug}`} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secondary" onClick={() => setDeclining(false)}>
                  {t.cancel}
                </Button>
                <Button type="submit" variant="danger">
                  {t.decline}
                </Button>
              </div>
            </form>
          </Dialog>
        </div>
      )}
    </Card>
  );
}

function RequestList({ status, onCount, finished }: { status: BoardStatus; onCount: (n: number) => void; finished?: boolean }) {
  const { t } = useI18n();
  const [list, setList] = useState<AdminRequest[] | null>(null);
  const [error, setError] = useState(false);
  const load = useCallback(async () => {
    try {
      const today = todayISO();
      const all = await api.admin.listRequests(status);
      // Approved boards split into "active" and "finished" (last day passed) by date alone.
      const rows = finished === undefined ? all : all.filter((r) => boardFinished(r, today) === finished);
      setList(rows);
      onCount(rows.length);
      setError(false);
    } catch {
      setError(true);
    }
  }, [status, onCount, finished]);
  useEffect(() => {
    setList(null);
    load();
  }, [load]);

  if (error) return <p className="py-10 text-center text-danger">{t.error}</p>;
  if (!list) return <LoadingState />;
  if (list.length === 0) return <Card className="p-10 text-center text-muted">{t.noRequests}</Card>;
  return (
    <ul className="space-y-5">
      {list.map((r) => (
        <RequestCard key={r.slug} r={r} onChanged={load} />
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- boards: pending / active / declined and offline

type BoardFilter = 'pending' | 'approved' | 'finished' | 'archive';

function Boards({ pendingCount, onPendingCount }: { pendingCount: number | null; onPendingCount: (n: number) => void }) {
  const { t } = useI18n();
  // Open on the waiting requests when there are any, otherwise on the active boards.
  const [filter, setFilter] = useState<BoardFilter | null>(null);
  const shown: BoardFilter = filter ?? (pendingCount ? 'pending' : 'approved');
  const noop = useCallback(() => {}, []);
  const filters: { id: BoardFilter; label: string; badge?: number | null }[] = [
    { id: 'pending', label: t.tabPending, badge: pendingCount },
    { id: 'approved', label: t.filterActive },
    { id: 'finished', label: t.filterFinished },
    { id: 'archive', label: t.filterArchive },
  ];
  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label={t.tabBoards} className="flex flex-wrap gap-2">
        {filters.map((x) => (
          <button
            key={x.id}
            type="button"
            role="radio"
            aria-checked={shown === x.id}
            onClick={() => setFilter(x.id)}
            className={cx(
              'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors',
              shown === x.id ? 'border-primary bg-primary-soft text-primary' : 'border-line bg-surface text-muted hover:bg-surface-2 hover:text-ink',
            )}
          >
            {x.label}
            {!!x.badge && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-ink">{x.badge}</span>}
          </button>
        ))}
      </div>
      {shown === 'archive' ? (
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="text-xl font-bold">{t.tabDeclined}</h2>
            <RequestList status="declined" onCount={noop} />
          </section>
          <section className="space-y-3">
            <h2 className="text-xl font-bold">{t.tabOffline}</h2>
            <RequestList status="offline" onCount={noop} />
          </section>
        </div>
      ) : shown === 'pending' ? (
        <RequestList key="pending" status="pending" onCount={onPendingCount} />
      ) : (
        <RequestList key={shown} status="approved" finished={shown === 'finished'} onCount={noop} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- all meals, family by family (admins)

/** One family's week of meals: a card that opens to show its days and cooks (owner's request). */
function FamilyMeals({ meals, open, onToggle, onChanged }: { meals: AdminMeal[]; open: boolean; onToggle: () => void; onChanged: () => void }) {
  const { t, f, lang } = useI18n();
  const board = meals[0].board;
  const today = todayISO();
  const tomorrow = addDays(today, 1);
  const todays = meals.filter((m) => m.date === today);
  const todaysDone = todays.filter((m) => m.remindedAt).length;
  const byDate = new Map<string, AdminMeal[]>();
  for (const m of meals) byDate.set(m.date, [...(byDate.get(m.date) ?? []), m]);
  return (
    <Card as="li" className="overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-4 py-4 text-start hover:bg-surface-2/50 sm:px-5"
      >
        <span className="min-w-0 space-y-1">
          <span className="block text-lg font-bold">{f('familyLabel', { name: board.familyName })}</span>
          <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
            {formatRange(board.startDate, board.endDate, lang)} · {f('mealsCount', { n: meals.length })}
            {boardFinished(board, today) && <Badge tone="neutral">{t.finishedBadge}</Badge>}
            {todays.length > 0 && (
              <Badge tone={todaysDone < todays.length ? 'warn' : 'accent'}>{f('todayReminded', { done: todaysDone, total: todays.length })}</Badge>
            )}
          </span>
        </span>
        <ChevronDown className={cx('size-5 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="space-y-4 border-t border-line px-4 pb-4 pt-3 sm:px-5">
          <Link to={`/b/${board.slug}`} className={buttonClass('ghost', 'sm')}>
            <ExternalLink className="size-4" aria-hidden />
            {t.viewBoard}
          </Link>
          {[...byDate.entries()].map(([date, dayMeals]) => (
            <section key={date} aria-label={formatDate(date, lang)}>
              <h3 className={cx('mb-1 flex items-center gap-2 font-sans text-base font-semibold', date < today && 'text-muted')}>
                {formatDate(date, lang)}
                {date === today && <Badge tone="primary">{t.today}</Badge>}
                {date === tomorrow && <Badge tone="accent">{t.tomorrow}</Badge>}
              </h3>
              <div className="divide-y divide-line">
                {dayMeals.map((m) => (
                  <div
                    key={m.id}
                    className={cx(
                      'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3',
                      date < today && 'opacity-60',
                      // Today's meals that nobody has reminded yet stand out.
                      date === today && !m.remindedAt && '-mx-4 bg-warn-soft/60 px-4 sm:-mx-5 sm:px-5',
                    )}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="flex flex-wrap items-center gap-2">
                        <Badge tone="neutral">{SLOT_LABELS[lang][m.slot]}</Badge>
                        {offSchedule(m.board, m) && <Badge tone="warn">{t.outsideSchedule}</Badge>}
                        {date === today && !m.remindedAt && <Badge tone="warn">{t.notRemindedYet}</Badge>}
                      </p>
                      <CookContact s={m} />
                      {m.dish && <p className="text-sm text-muted">{m.dish}</p>}
                      <div className="pt-1.5">
                        <RemindedCheck s={m} onChanged={onChanged} />
                      </div>
                    </div>
                    <SignupActions board={m.board} s={m} list={meals} onChanged={onChanged} />
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </Card>
  );
}

function AllMeals() {
  const { t, f } = useI18n();
  const [query, setQuery] = useState('');
  const [list, setList] = useState<AdminMeal[] | null>(null);
  const [error, setError] = useState(false);
  const [openSlugs, setOpenSlugs] = useState<Set<string>>(new Set());
  const load = useCallback(async () => {
    try {
      // Past meals stay in the list too (owner's request), faded.
      setList(await api.admin.listMeals(true));
      setError(false);
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const today = todayISO();
  const q = query.trim().toLowerCase();
  const shown = (list ?? []).filter(
    (m) => !q || [m.board.familyName, m.name, m.phone, m.email, m.dish].some((x) => x.toLowerCase().includes(q)),
  );
  // One entry per family. Families with meals still to come first (soonest first), then finished ones.
  const families = new Map<string, AdminMeal[]>();
  for (const m of shown) families.set(m.board.slug, [...(families.get(m.board.slug) ?? []), m]);
  const nextMeal = (meals: AdminMeal[]) => meals.find((m) => m.date >= today)?.date ?? '9999';
  const ordered = [...families.values()].sort(
    (a, b) => nextMeal(a).localeCompare(nextMeal(b)) || b[0].board.startDate.localeCompare(a[0].board.startDate),
  );
  const todays = (list ?? []).filter((m) => m.date === today);
  const todaysDone = todays.filter((m) => m.remindedAt).length;
  const toggle = (slug: string) =>
    setOpenSlugs((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });

  return (
    <div className="space-y-5">
      <Card className="space-y-3 p-4 sm:p-5">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <TextInput type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.mealsSearch} aria-label={t.mealsSearch} className="ps-10" />
        </div>
        {list && <p className="text-sm text-muted">{f('familiesCount', { n: ordered.length })}</p>}
        {todays.length > 0 && (
          <p className={cx('text-sm font-medium', todaysDone < todays.length ? 'text-warn' : 'text-accent')}>
            {f('todayReminded', { done: todaysDone, total: todays.length })}
          </p>
        )}
      </Card>

      {error ? (
        <p className="py-10 text-center text-danger">{t.error}</p>
      ) : !list ? (
        <LoadingState />
      ) : ordered.length === 0 ? (
        <Card className="p-10 text-center text-muted">{list.length ? t.noMealsMatch : t.noMeals}</Card>
      ) : (
        <ul className="space-y-3">
          {ordered.map((meals) => {
            const slug = meals[0].board.slug;
            // While searching, matching families open by themselves.
            return <FamilyMeals key={slug} meals={meals} open={!!q || openSlugs.has(slug)} onToggle={() => toggle(slug)} onChanged={load} />;
          })}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- admins

function Admins({ me }: { me: string }) {
  const { t, f } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const [list, setList] = useState<AdminEntry[]>([]);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    api.admin.listAdmins().then(setList, () => toast(t.error, 'error'));
  }, [t.error, toast]);
  useEffect(load, [load]);

  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <h2 className="mb-3 text-2xl font-bold">{t.adminsTitle}</h2>
        <ul className="divide-y divide-line">
          {list.map((a) => (
            <li key={a.email} className="flex items-center justify-between gap-3 py-3">
              <span className="min-w-0 truncate" dir="ltr">
                {a.email}
                {a.email === me && <span className="ms-2 text-sm text-muted">({t.you})</span>}
                {a.isMain && (
                  <Badge tone="primary" className="ms-2">
                    {t.mainAdmin}
                  </Badge>
                )}
              </span>
              {a.email !== me && !a.isMain && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-danger"
                  onClick={async () => {
                    if (!(await confirm({ title: t.remove, body: f('removeAdminConfirm', { email: a.email }), confirmLabel: t.remove, danger: true }))) return;
                    try {
                      await api.admin.removeAdmin(a.email);
                      load();
                    } catch {
                      toast(t.error, 'error');
                    }
                  }}
                >
                  {t.remove}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>
      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-2xl font-bold">
          <UserPlus className="size-6 text-primary" aria-hidden />
          {t.addAdmin}
        </h2>
        <p className="text-muted">{t.addAdminHint}</p>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!email.trim()) return;
            setBusy(true);
            try {
              await api.admin.addAdmin(email);
              setEmail('');
              load();
            } catch (err) {
              toast(err instanceof ApiError && err.code === 'invalid' ? t.invalidEmail : t.error, 'error');
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="min-w-56 flex-1">
            <Field id="new-admin" label={t.email}>
              <TextInput id="new-admin" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
          </div>
          <Button type="submit" disabled={busy || !email.trim()}>
            {busy && <Spinner />}
            {t.add}
          </Button>
        </form>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- page

export function Admin() {
  const { t, f } = useI18n();
  useTitle(t.adminTitle);
  const [state, setState] = useState<{ loading: boolean; email: string | null; isAdmin: boolean; canApprove?: boolean }>({ loading: true, email: null, isAdmin: false });
  const [tab, setTab] = useState<Tab>('boards');
  const [pendingCount, setPendingCount] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const email = await api.admin.session();
      if (!email) return setState({ loading: false, email: null, isAdmin: false });
      const me = await api.admin.me();
      setState({ loading: false, email: me.email || email, isAdmin: me.isAdmin, canApprove: me.canApprove ?? true });
    } catch {
      setState({ loading: false, email: null, isAdmin: false });
    }
  }, []);

  useEffect(() => {
    refresh();
    return api.admin.onChange(refresh);
  }, [refresh]);

  const onPendingCount = useCallback((n: number) => setPendingCount(n), []);
  // How many requests are waiting, for the badge on "Boards" (and to open there first).
  useEffect(() => {
    if (state.isAdmin) api.admin.listRequests('pending').then((r) => setPendingCount(r.length), () => setPendingCount(0));
  }, [state.isAdmin]);

  if (state.loading) return <LoadingState />;
  if (!state.email) return <Navigate to="/login?next=/admin" replace />;

  const signOut = async () => {
    await api.admin.signOut();
    refresh();
  };

  if (!state.isAdmin) {
    return (
      <Page width="sm">
        <Card className="space-y-5 p-8 text-center">
          <p className="text-lg">{f('notAdmin', { email: state.email })}</p>
          <Button variant="secondary" onClick={signOut}>
            <LogOut className="size-4" aria-hidden />
            {t.signOut}
          </Button>
        </Card>
      </Page>
    );
  }

  const tabs: { id: Tab; label: string; badge?: number | null }[] = [
    { id: 'boards', label: t.tabBoards, badge: pendingCount },
    { id: 'meals', label: t.tabMeals },
    { id: 'help', label: t.tabHelp },
    { id: 'admins', label: t.tabAdmins },
  ];

  return (
    <Page width="md">
      {api.mode === 'local' && (
        <p className="mb-5 flex items-center gap-2 rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn">
          <Info className="size-4 shrink-0" aria-hidden />
          {t.demoAdmin}
        </p>
      )}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">{t.adminTitle}</h1>
          <p className="mt-1 text-sm text-muted">{f('signedInAs', { email: state.email })}</p>
        </div>
        {api.mode !== 'local' && (
          <Button variant="secondary" size="sm" onClick={signOut}>
            <LogOut className="size-4" aria-hidden />
            {t.signOut}
          </Button>
        )}
      </div>

      <div role="tablist" aria-label={t.adminTitle} className="-mx-4 mb-6 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {tabs.map((x) => (
          <button
            key={x.id}
            role="tab"
            type="button"
            aria-selected={tab === x.id}
            onClick={() => setTab(x.id)}
            className={cx(
              'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors',
              tab === x.id ? 'bg-primary text-primary-ink shadow-card' : 'text-muted hover:bg-surface-2 hover:text-ink',
            )}
          >
            {x.label}
            {!!x.badge && <span className={cx('rounded-full px-1.5 text-xs', tab === x.id ? 'bg-white/25' : 'bg-primary-soft text-primary')}>{x.badge}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === 'admins' ? (
          <Admins me={state.email} />
        ) : tab === 'meals' ? (
          <AllMeals />
        ) : tab === 'help' ? (
          <AdminHelp />
        ) : pendingCount === null ? (
          <LoadingState />
        ) : (
          <CanApproveContext.Provider value={state.canApprove ?? true}>
            <Boards pendingCount={pendingCount} onPendingCount={onPendingCount} />
          </CanApproveContext.Provider>
        )}
      </div>
    </Page>
  );
}
