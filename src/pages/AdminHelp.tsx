import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, Pencil, Phone, Plus, Trash2 } from 'lucide-react';
import { TimeSelect } from '../components/BoardForm';
import { LoadingState } from '../components/Layout';
import { Badge, Button, Card, Dialog, Field, Select, TextArea, TextInput, cx, useConfirm, useToast } from '../components/ui';
import { api } from '../lib/api';
import { formatDate, formatRange, todayISO } from '../lib/dates';
import { useI18n } from '../lib/i18n';
import { HELP_KINDS, type AdminRequest, type HelpEntry, type HelpInput, type HelpKind } from '../lib/types';

/** One picture per kind, so the list reads at a glance. */
const HELP_ICON: Record<HelpKind, string> = {
  babysitting: '🧸',
  cleaning: '🧹',
  rides: '🚗',
  shopping: '🛒',
  school: '🎒',
  other: '✏️',
};

function useHelpName() {
  const { t } = useI18n();
  const names: Record<HelpKind, string> = {
    babysitting: t.helpBabysitting,
    cleaning: t.helpCleaning,
    rides: t.helpRides,
    shopping: t.helpShopping,
    school: t.helpSchool,
    other: t.helpOther,
  };
  return (h: Pick<HelpEntry, 'kind' | 'label'>) => (h.kind === 'other' && h.label ? h.label : names[h.kind]);
}

const emptyInput = (slug = ''): HelpInput => ({ slug, kind: 'babysitting', label: '', helperName: '', helperPhone: '', date: '', start: '', end: '', note: '' });

/** Add or change one entry: which family, what help, who, which day, what hours. */
function HelpDialog({
  open,
  initial,
  families,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: HelpInput;
  families: AdminRequest[];
  onClose: () => void;
  onSaved: (slug: string) => void;
}) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const helpName = useHelpName();
  const [v, setV] = useState(initial);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setV(initial);
      setTried(false);
    }
  }, [open, initial]);
  const set = (patch: Partial<HelpInput>) => setV((x) => ({ ...x, ...patch }));
  const errors = {
    slug: !v.slug && t.helpPickFamily,
    label: v.kind === 'other' && !v.label.trim() && t.helpWhatHelp,
    helperName: !v.helperName.trim() && t.helpWhoHelps,
    date: !v.date && t.helpPickDay,
    hours: (!v.start || !v.end ? t.helpPickHours : v.end <= v.start ? t.helpEndAfterStart : false) as string | false,
  };
  const ok = !Object.values(errors).some(Boolean);
  const family = families.find((f) => f.slug === v.slug);

  return (
    <Dialog open={open} onClose={onClose} title={v.id ? t.helpEditTitle : t.helpAddTitle}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setTried(true);
          if (!ok) return;
          setBusy(true);
          try {
            await api.admin.saveHelp(v);
            toast(t.helpSaved);
            onSaved(v.slug);
          } catch {
            toast(t.error, 'error');
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field id="help-family" label={t.familyLabelShort} error={tried && errors.slug}>
          <Select id="help-family" value={v.slug} aria-invalid={(tried && !!errors.slug) || undefined} onChange={(e) => set({ slug: e.target.value })}>
            <option value="">{t.chooseBuilding}</option>
            {families.map((f) => (
              <option key={f.slug} value={f.slug}>
                {f.familyName}
              </option>
            ))}
          </Select>
        </Field>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t.helpKindLabel}</legend>
          <div role="radiogroup" aria-label={t.helpKindLabel} className="flex flex-wrap gap-2">
            {HELP_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={v.kind === k}
                onClick={() => set({ kind: k })}
                className={cx(
                  'inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors',
                  v.kind === k ? 'border-primary bg-primary-soft text-primary' : 'border-line bg-surface text-muted hover:bg-surface-2 hover:text-ink',
                )}
              >
                <span aria-hidden>{HELP_ICON[k]}</span>
                {helpName({ kind: k, label: '' })}
              </button>
            ))}
          </div>
        </fieldset>
        {v.kind === 'other' && (
          <Field id="help-label" label={t.helpWhatHelp} error={tried && errors.label}>
            <TextInput id="help-label" value={v.label} maxLength={80} invalid={tried && !!errors.label} onChange={(e) => set({ label: e.target.value })} />
          </Field>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="help-name" label={t.helpWhoHelps} error={tried && errors.helperName}>
            <TextInput id="help-name" value={v.helperName} maxLength={80} invalid={tried && !!errors.helperName} onChange={(e) => set({ helperName: e.target.value })} />
          </Field>
          <Field id="help-phone" label={t.cookPhone} optional>
            <TextInput id="help-phone" type="tel" dir="ltr" value={v.helperPhone} maxLength={30} onChange={(e) => set({ helperPhone: e.target.value })} />
          </Field>
        </div>

        <Field id="help-date" label={t.helpDay} error={tried && errors.date} hint={family ? formatRange(family.startDate, family.endDate, lang) : undefined}>
          <TextInput id="help-date" type="date" value={v.date} invalid={tried && !!errors.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field id="help-start" label={t.helpHours} error={tried && errors.hours}>
          <div className="flex items-center gap-2">
            <TimeSelect id="help-start" value={v.start} invalid={tried && !!errors.hours} onChange={(x) => set({ start: x })} />
            <span className="text-muted">–</span>
            <TimeSelect id="help-end" value={v.end} invalid={tried && !!errors.hours} onChange={(x) => set({ end: x })} />
          </div>
        </Field>
        <Field id="help-note" label={t.helpNote} optional>
          <TextArea id="help-note" value={v.note} maxLength={500} onChange={(e) => set({ note: e.target.value })} />
        </Field>

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button type="submit" disabled={busy}>
            {t.save}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** One family's help, closed to its name until tapped (like "All meals"). */
function FamilyHelp({ items, open, onToggle, onEdit, onChanged }: { items: HelpEntry[]; open: boolean; onToggle: () => void; onEdit: (h: HelpEntry) => void; onChanged: () => void }) {
  const { t, f, lang } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const helpName = useHelpName();
  const first = items[0];
  const today = todayISO();
  const kinds = [...new Set(items.map((h) => h.kind))];
  const byDate = new Map<string, HelpEntry[]>();
  for (const h of items) byDate.set(h.date, [...(byDate.get(h.date) ?? []), h]);
  return (
    <Card as="li" className="overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-4 py-4 text-start hover:bg-surface-2/50 sm:px-5"
      >
        <span className="min-w-0 space-y-1">
          <span className="block text-lg font-bold">{f('familyLabel', { name: first.familyName })}</span>
          <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
            {f('helpCount', { n: items.length })}
            <span aria-hidden>{kinds.map((k) => HELP_ICON[k]).join(' ')}</span>
          </span>
        </span>
        <ChevronDown className={cx('size-5 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="space-y-4 border-t border-line px-4 pb-4 pt-3 sm:px-5">
          {[...byDate.entries()].map(([date, list]) => (
            <section key={date} aria-label={formatDate(date, lang)}>
              <h3 className={cx('mb-1 font-sans text-base font-semibold', date < today && 'text-muted')}>{formatDate(date, lang)}</h3>
              <div className="divide-y divide-line">
                {list.map((h) => (
                  <div key={h.id} className={cx('flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3', date < today && 'opacity-60')}>
                    <div className="min-w-0 space-y-0.5">
                      <p className="flex flex-wrap items-center gap-2">
                        <Badge tone="primary">
                          <span aria-hidden>{HELP_ICON[h.kind]}</span> {helpName(h)}
                        </Badge>
                        <span dir="ltr" className="text-sm font-medium">
                          {h.start}–{h.end}
                        </span>
                      </p>
                      <p className="font-medium">
                        {h.helperName}
                        {h.helperPhone && (
                          <>
                            {' · '}
                            <a href={`tel:${h.helperPhone}`} dir="ltr" className="inline-flex items-center gap-1 underline underline-offset-4">
                              <Phone className="size-3.5" aria-hidden />
                              {h.helperPhone}
                            </a>
                          </>
                        )}
                      </p>
                      {h.note && <p className="text-sm text-muted">{h.note}</p>}
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => onEdit(h)}>
                        <Pencil className="size-4" aria-hidden />
                        {t.editCook}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-danger"
                        onClick={async () => {
                          if (!(await confirm({ title: t.remove, body: t.helpRemoveConfirm, confirmLabel: t.remove, danger: true }))) return;
                          try {
                            await api.admin.deleteHelp(h.id);
                            onChanged();
                          } catch {
                            toast(t.error, 'error');
                          }
                        }}
                      >
                        <Trash2 className="size-4" aria-hidden />
                        {t.remove}
                      </Button>
                    </div>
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

/** Admin tab "More help": babysitting, cleaning, rides... that admins arrange for a family. Admins only. */
export function AdminHelp() {
  const { t, f } = useI18n();
  const [list, setList] = useState<HelpEntry[] | null>(null);
  const [families, setFamilies] = useState<AdminRequest[]>([]);
  const [error, setError] = useState(false);
  const [openSlugs, setOpenSlugs] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<HelpInput | null>(null);
  const load = useCallback(async () => {
    try {
      const [help, approved] = await Promise.all([api.admin.listHelp(), api.admin.listRequests('approved')]);
      setList(help);
      setFamilies([...approved].sort((a, b) => a.familyName.localeCompare(b.familyName, 'he')));
      setError(false);
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const groups = new Map<string, HelpEntry[]>();
  for (const h of list ?? []) groups.set(h.slug, [...(groups.get(h.slug) ?? []), h]);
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
        <p className="text-sm text-muted">{t.helpIntro}</p>
        <Button onClick={() => setDialog(emptyInput())} disabled={!families.length}>
          <Plus className="size-4" aria-hidden />
          {t.helpAdd}
        </Button>
        {list && <p className="text-sm text-muted">{f('familiesCount', { n: groups.size })}</p>}
      </Card>

      {error ? (
        <p className="py-10 text-center text-danger">{t.error}</p>
      ) : !list ? (
        <LoadingState />
      ) : groups.size === 0 ? (
        <Card className="p-10 text-center text-muted">{t.helpNone}</Card>
      ) : (
        <ul className="space-y-3">
          {[...groups.entries()].map(([slug, items]) => (
            <FamilyHelp
              key={slug}
              items={items}
              open={openSlugs.has(slug)}
              onToggle={() => toggle(slug)}
              onEdit={(h) => setDialog({ id: h.id, slug: h.slug, kind: h.kind, label: h.label, helperName: h.helperName, helperPhone: h.helperPhone, date: h.date, start: h.start, end: h.end, note: h.note })}
              onChanged={load}
            />
          ))}
        </ul>
      )}

      <HelpDialog
        open={!!dialog}
        initial={dialog ?? emptyInput()}
        families={families}
        onClose={() => setDialog(null)}
        onSaved={(slug) => {
          setDialog(null);
          setOpenSlugs((prev) => new Set(prev).add(slug));
          void load();
        }}
      />
    </div>
  );
}
