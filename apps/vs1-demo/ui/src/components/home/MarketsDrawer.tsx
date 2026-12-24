import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useTranslation } from 'react-i18next';
import { getSupabase, isSupabaseConfigured } from '../../lib/supabase';
import { hintSigninLocale } from '../../lib/accountLanguage';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Search, Check, ArrowRight } from 'lucide-react';
import { Button } from '../ui/Button';
import { focusField } from '../ui/FormErrorSummary';
import { FieldError, FIELD_ERROR_CLASS, errorAria } from '../ui/FieldError';
import type { SearchProfile } from '../wizard/WizardContext';
import { ISO_COUNTRIES, countryName } from '../../lib/countries';

// ─── Wizard drawers · Figma 1698:293 (Other Markets) + 1740:428 (Country) ────
// Both open INSIDE the wizard container (absolute, not a viewport portal): a
// blurred scrim sits over the wizard, a 520px sheet slides in from the right.
// All copy lives in the 'home' namespace (marketsDrawer.*, countryInfo.*, account.*).

// ── Shared shell ────────────────────────────────────────────────────────────
function WizardDrawer({ open, onClose, label, children }: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: React.ReactNode;
}) {
  // Dieser Drawer oeffnet INNERHALB des Wizard-Containers statt als
  // Viewport-Portal — der Fokus konnte deshalb besonders leicht in die Seite
  // dahinter entwischen. aria-modal fehlte hier zusaetzlich.
  const panelRef = useFocusTrap<HTMLElement>(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="absolute inset-0 z-30 bg-black/20 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onClick={onClose}
          />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-40 w-full max-w-[520px]">
            <motion.aside
              ref={panelRef}
              aria-modal="true"
              tabIndex={-1}
              role="dialog"
              aria-label={label}
              // Der Wizard-Container kann seitenhoch sein (lange Fachfragen-Seite).
              // Das Panel bleibt deshalb im sichtbaren Bereich: hoechstens
              // bildschirmhoch und oben angeheftet, Kopf und Bestaetigung sind
              // ohne Scrollen der Seite erreichbar.
              className="pointer-events-auto sticky top-0 flex h-full max-h-[100dvh] w-full flex-col bg-surface shadow-2xl"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'tween', ease: [0.32, 0.72, 0, 1], duration: 0.42 }}
            >
              {children}
            </motion.aside>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

// ── Other Markets list (1698:293) ───────────────────────────────────────────
// Ids double as stable selection values; the i18n key is the lowercase id
// (marketsDrawer.markets.<id>.{name,desc}).
const EUROPEAN_IDS = ['Switzerland', 'Austria', 'Belgium', 'Sweden', 'Denmark', 'Poland', 'Czechia', 'Romania'] as const;
const EXPANDING_IDS = ['Norway', 'Ireland', 'Finland', 'Portugal'] as const;

// Alle uebrigen Staaten (CW-F03): das Land des Nutzers ist waehlbar, auch wenn
// es noch nicht ausgewertet wird. Als Id dient die ISO-Kennung. Was die Karten
// und die benannten Listen oben schon fuehren, steht hier nicht noch einmal.
const LISTED_CODES = new Set(['DE', 'UK', 'NL', 'FR', 'IT', 'ES', 'US', 'TR', 'CH', 'AT', 'BE', 'SE', 'DK', 'PL', 'CZ', 'RO', 'NO', 'IE', 'FI', 'PT']);
const OTHER_CODES = ISO_COUNTRIES.filter((c) => !LISTED_CODES.has(c));

type Market = { id: string; name: string; desc: string };

// Wizard v1a: Sitz und Lager fragen nach LAENDERN, nicht nach weiteren
// Maerkten. Dann stehen oben die Hauptlaender, die nicht schon als eigene
// Karte im Schritt liegen (primary), und eigene Maerkte fallen aus der Liste
// (exclude) — sonst stuende ein Land doppelt da.
export type DrawerCountry = { id: string; name: string; desc: string };

function MarketsContent({ value, onChange, onClose, requestClose, onDirty, askLeave = false, onStay, primary = [], exclude = [], variant = 'markets' }: {
  value: string[];
  onChange: (v: string[]) => void;
  /** Schliesst ohne Rueckfrage (nach Uebernehmen oder Verwerfen). */
  onClose: () => void;
  /** Schliessen ueber X: fragt nach, wenn eine Auswahl noch nicht uebernommen ist. */
  requestClose: () => void;
  /** Meldet, ob die Auswahl von der uebernommenen abweicht. */
  onDirty: (dirty: boolean) => void;
  /** Der Nutzer wollte mit nicht uebernommener Auswahl schliessen. */
  askLeave?: boolean;
  onStay: () => void;
  primary?: DrawerCountry[];
  exclude?: string[];
  variant?: 'markets' | 'countries';
}) {
  const { t, i18n } = useTranslation('home');
  const locale = i18n.resolvedLanguage || 'en';
  const [local, setLocal] = useState<string[]>(value);
  const [query, setQuery] = useState('');
  useEffect(() => {
    setLocal(value);
    setQuery('');
  }, [value]);
  const dirty = local.length !== value.length || local.some((id) => !value.includes(id));
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);

  const toMarket = (id: string): Market => ({
    id,
    name: t(`marketsDrawer.markets.${id.toLowerCase()}.name`),
    desc: t(`marketsDrawer.markets.${id.toLowerCase()}.desc`),
  });
  const toggle = (id: string) => setLocal((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const match = (m: Market) => m.name.toLowerCase().includes(query.trim().toLowerCase());
  const keep = (id: string) => !exclude.includes(id);
  const main = primary.filter((m) => keep(m.id)).filter(match);
  const eu = EUROPEAN_IDS.filter(keep).map(toMarket).filter(match);
  const ex = EXPANDING_IDS.filter(keep).map(toMarket).filter(match);
  const others = OTHER_CODES.filter(keep)
    .map((c): Market => ({ id: c, name: countryName(c, locale), desc: '' }))
    .sort((a, b) => a.name.localeCompare(b.name, locale))
    .filter(match);
  const total = primary.filter((m) => keep(m.id)).length + [...EUROPEAN_IDS, ...EXPANDING_IDS].filter(keep).length + OTHER_CODES.filter(keep).length;
  const copy = variant === 'countries' ? 'marketsDrawer.countries' : 'marketsDrawer';

  const Row = (m: Market) => {
    const on = local.includes(m.id);
    return (
      <button key={m.id} type="button" onClick={() => toggle(m.id)} className="flex w-full items-start gap-3 py-2.5 text-left">
        <span
          className={
            'mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border transition-colors ' +
            (on ? 'border-selected bg-selected text-fg-on-selected' : 'border-stroke bg-surface')
          }
        >
          {on && <Check size={12} strokeWidth={3} />}
        </span>
        <span className="min-w-0">
          <span className="block text-body-sm font-semibold text-fg">{m.name}</span>
          {m.desc && <span className="block text-body-2xs text-fg-secondary">{m.desc}</span>}
        </span>
      </button>
    );
  };

  return (
    <>
      <div className="flex items-center justify-between border-b border-stroke-subtle px-8 py-5">
        <span className="text-body-2xs font-semibold uppercase tracking-[0.14em] text-fg-tertiary">{t(`${copy}.header`)}</span>
        <button onClick={requestClose} aria-label={t('drawer.close')} className="text-fg-tertiary transition-colors hover:text-fg">
          <X size={22} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-8 pt-6">
        <h3 className="font-title text-[32px] leading-none text-fg">{t(`${copy}.title`)}</h3>
        <p className="mt-3 text-body-sm font-semibold text-fg-brand">
          {t(`${copy}.count`, { selected: local.length, total })}
        </p>
        <p className="mt-4 text-body-sm leading-relaxed text-fg-secondary">
          {t(`${copy}.desc`)}
        </p>

        <div className="mt-6 flex items-center gap-2.5 rounded-xl border border-stroke px-4 py-3 focus-within:border-stroke-brand">
          <Search size={16} className="text-fg-tertiary" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('marketsDrawer.searchPlaceholder')}
            className="w-full bg-transparent text-body-sm text-fg outline-none placeholder:text-fg-tertiary"
          />
        </div>

        <hr className="my-6 border-stroke-subtle" />

        {main.length > 0 && (
          <>
            <p className="text-body-3xs font-semibold uppercase tracking-[0.12em] text-fg-tertiary">{t('marketsDrawer.countries.main')}</p>
            <div className="mt-2">{main.map(Row)}</div>
            {eu.length > 0 && <hr className="my-6 border-stroke-subtle" />}
          </>
        )}
        {eu.length > 0 && (
          <>
            <p className="text-body-3xs font-semibold uppercase tracking-[0.12em] text-fg-tertiary">{t('marketsDrawer.european')}</p>
            <div className="mt-2">{eu.map(Row)}</div>
          </>
        )}
        {ex.length > 0 && (
          <>
            <hr className="my-6 border-stroke-subtle" />
            <p className="text-body-3xs font-semibold uppercase tracking-[0.12em] text-fg-tertiary">{t('marketsDrawer.expanding')}</p>
            <div className="mt-2">{ex.map(Row)}</div>
          </>
        )}
        {others.length > 0 && (
          <>
            <hr className="my-6 border-stroke-subtle" />
            <p className="text-body-3xs font-semibold uppercase tracking-[0.12em] text-fg-tertiary">{t('marketsDrawer.allOthers')}</p>
            <p className="mt-1 text-body-2xs text-fg-secondary">{t('marketsDrawer.allOthersNote')}</p>
            <div className="mt-2">{others.map(Row)}</div>
          </>
        )}
        {main.length === 0 && eu.length === 0 && ex.length === 0 && others.length === 0 && (
          <p className="py-8 text-center text-body-sm text-fg-tertiary">{t('marketsDrawer.noMatch', { query })}</p>
        )}
        <div className="h-6" />
      </div>

      <div className="shrink-0 border-t border-stroke-subtle bg-surface px-8 py-5">
        {askLeave ? (
          // Schliessen mit nicht uebernommener Auswahl: der Nutzer entscheidet,
          // nichts geht still verloren und nichts wird still uebernommen.
          <div role="alertdialog" aria-label={t('marketsDrawer.leave.title')}>
            <p className="text-body-sm font-semibold text-fg">{t('marketsDrawer.leave.title')}</p>
            <p className="mt-1 text-body-xs text-fg-secondary">{t('marketsDrawer.leave.body')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="md" shape="soft" type="button" onClick={() => { onChange(local); onClose(); }}>{t('marketsDrawer.leave.apply')}</Button>
              <Button size="md" shape="soft" variant="ghost" type="button" onClick={onClose}>{t('marketsDrawer.leave.discard')}</Button>
              <Button size="md" shape="soft" variant="ghost" type="button" onClick={onStay}>{t('marketsDrawer.leave.stay')}</Button>
            </div>
          </div>
        ) : (
          <>
            <p className="text-body-xs text-fg-tertiary">{t(`${copy}.footNote`)}</p>
            <Button
              size="lg"
              shape="soft"
              fullWidth
              type="button"
              onClick={() => {
                onChange(local);
                onClose();
              }}
              className="mt-3 flex transition-transform duration-200 hover:-translate-y-0.5"
            >
              {local.length > 0
                ? t(variant === 'countries' ? 'marketsDrawer.countries.apply' : 'marketsDrawer.add', { count: local.length })
                : t('marketsDrawer.done')}
              <ArrowRight size={17} />
            </Button>
          </>
        )}
      </div>
    </>
  );
}

// ── Country info (1740:428) ─────────────────────────────────────────────────
// Wizard card id → i18n key under countryInfo.countries.<key>. The record also
// marks which markets carry an info sheet (AnimatedWizard checks membership).
export const COUNTRY_INFO: Record<string, string> = {
  Germany: 'germany',
  'United Kingdom': 'unitedKingdom',
  Netherlands: 'netherlands',
  France: 'france',
  Italy: 'italy',
  Spain: 'spain',
  'United States': 'unitedStates',
  'Türkiye': 'turkiye',
};

function InfoList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="text-body-3xs font-semibold uppercase tracking-[0.12em] text-fg-tertiary">{title}</p>
      <ul className="mt-4 space-y-3">
        {items.map((it) => (
          <li key={it} className="flex gap-3 text-body-sm text-fg">
            <Check size={16} strokeWidth={2.5} className="mt-0.5 shrink-0 text-fg-brand" />
            {it}
          </li>
        ))}
      </ul>
    </div>
  );
}

function CountryInfoContent({ id, onSelect, onClose }: {
  id: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation('home');
  const key = COUNTRY_INFO[id];
  if (!key) return null;
  const base = `countryInfo.countries.${key}`;
  const cover = [0, 1, 2, 3, 4, 5].map((i) => t(`${base}.cover.${i}`));
  const matters = [0, 1, 2].map((i) => t(`${base}.matters.${i}`));
  return (
    <>
      <div className="flex items-center justify-between px-8 pt-6">
        <span className="text-body-2xs font-semibold uppercase tracking-[0.14em] text-fg-tertiary">{t('countryInfo.header')}</span>
        <button onClick={onClose} aria-label={t('drawer.close')} className="text-fg-tertiary transition-colors hover:text-fg">
          <X size={22} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-8 pt-2">
        <h3 className="font-title text-[2.25rem] leading-none text-fg">{t(`${base}.name`)}</h3>
        <p className="mt-3 text-body-sm font-semibold text-fg-brand">
          {t('countryInfo.activeRegime', { regime: t(`${base}.regime`) })}
        </p>
        <p className="mt-5 text-body-md leading-relaxed text-fg-secondary">{t(`${base}.intro`)}</p>

        <hr className="my-7 border-stroke-subtle" />
        <InfoList title={t('drawer.whatWeCover')} items={cover} />
        <hr className="my-7 border-stroke-subtle" />
        <InfoList title={t('drawer.whenThisMatters')} items={matters} />
        <div className="h-6" />
      </div>

      <div className="border-t border-stroke-subtle bg-surface-secondary px-8 py-5">
        <p className="text-body-xs text-fg-tertiary">{t('drawer.continues')}</p>
        <Button
          size="lg"
          shape="soft"
          fullWidth
          type="button"
          onClick={() => {
            onSelect(id);
            onClose();
          }}
          className="mt-3 flex transition-transform duration-200 hover:-translate-y-0.5"
        >
          {t('drawer.seeIfApplies')} <ArrowRight size={17} />
        </Button>
      </div>
    </>
  );
}

// ── Save progress / free account ─────────────────────────────────────────────
// Copy variants live under account.saveProgress.* and account.freeAccount.*.
export type AccountCopyKey = 'saveProgress' | 'freeAccount';

export function SaveProgressContent({ onClose, copyKey = 'saveProgress', draft }: {
  onClose: () => void;
  copyKey?: AccountCopyKey;
  /** Der Wizard-Stand beim Klick auf "Save progress". Hat er einen Markt, wird
      er als Profil abgelegt, das /results nach dem Magic Link wieder aufbaut. */
  draft?: SearchProfile;
}) {
  const { t } = useTranslation('home');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  // "Your progress is safe" darf nur stehen, wenn der Stand wirklich abgelegt
  // ist (Wizard-Audit B7b). Ohne Markt gibt es noch nichts zu sichern.
  const [draftKept, setDraftKept] = useState(false);
  const valid = /.+@.+\..+/.test(email);
  // Regel V2 (11.10.2026): der Knopf bleibt aktiv (gesperrt nur, solange der
  // Link unterwegs ist). Ein Feld — der Satz steht am Feld, der Fokus geht hinein.
  const [tried, setTried] = useState(false);
  const emailError = tried && !valid
    ? t('common:contactSend.field.email')
    : sendFailed ? t('account.sendFailed') : null;
  const base = `account.${copyKey}`;

  return (
    <>
      <div className="flex items-center justify-between border-b border-stroke-subtle px-8 py-5">
        <span className="text-body-2xs font-semibold uppercase tracking-[0.14em] text-fg-tertiary">{t(`${base}.eyebrow`)}</span>
        <button onClick={onClose} aria-label={t('drawer.close')} className="text-fg-tertiary transition-colors hover:text-fg">
          <X size={22} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-8 pt-6">
        <h3 className="font-title text-[32px] leading-tight text-fg">{t(`${base}.title`)}</h3>
        <p className="mt-4 text-body-md leading-relaxed text-fg-secondary">{t(`${base}.desc`)}</p>

        <ul className="mt-6 space-y-3">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex gap-3 text-body-sm text-fg">
              <Check size={16} strokeWidth={2.5} className="mt-0.5 shrink-0 text-fg-brand" />
              {t(`${base}.benefits.${i}`)}
            </li>
          ))}
        </ul>

        {!sent ? (
          <div className="mt-7">
            <label htmlFor="save-email" className="text-body-3xs font-semibold uppercase tracking-[0.12em] text-fg-tertiary">
              {t('account.workEmail')}
            </label>
            <input
              id="save-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setSendFailed(false); }}
              placeholder={t('account.emailPlaceholder')}
              className={'mt-2 w-full rounded-xl border border-stroke px-4 py-3 text-body-md text-fg outline-none transition-colors placeholder:text-fg-tertiary focus:border-stroke-brand' + (emailError ? FIELD_ERROR_CLASS : '')}
              {...errorAria('save-email', !!emailError)}
            />
            <FieldError id="save-email" message={emailError} alert />
          </div>
        ) : (
          <div className="mt-7 rounded-xl border border-stroke-subtle bg-surface-secondary p-5 text-body-sm text-fg">
            <p className="font-semibold text-fg-brand">{t('account.checkInbox')}</p>
            <p className="mt-1 text-fg-secondary">
              {t('account.sentTo.pre')}
              <span className="font-semibold text-fg">{email}</span>
              {t('account.sentTo.post')} {t(draft && !draftKept ? 'account.freeAccount.confirm' : `${base}.confirm`)}
            </p>
          </div>
        )}
        <div className="h-6" />
      </div>

      <div className="border-t border-stroke-subtle px-8 py-5">
        {/* 5A (23.11.2026): Nach dem ersten Anmelden kommt in der Beta ein Blatt.
            "Dauert 20 Sekunden" stimmt dann nicht mehr, und das Blatt soll niemanden
            ueberraschen. Beta-Copy: zum Launch mit den uebrigen Beta-Texten raus. */}
        <p className="text-body-xs text-fg-tertiary">{t(copyKey === 'freeAccount' ? 'account.freeAccount.footNote' : 'account.footNote')}</p>
        <Button
          size="lg"
          shape="soft"
          fullWidth
          type="button"
          disabled={sending}
          onClick={async () => {
            if (sent) { onClose(); return; }
            setTried(true);
            if (!valid) { focusField('save-email'); return; }
            setSending(true);
            // Real magic-link signup (Wave A2): the link returns to /results,
            // where the saved profile (localStorage) rebuilds the page and the
            // fresh session unlocks the partner matches.
            const sb = isSupabaseConfigured ? await getSupabase() : null;
            if (sb) {
              const lang = document.documentElement.lang || 'en';
              // signInWithOtp meldet Fehler im Ergebnis, nicht per throw — bis
              // 23.10.2026 stand deshalb bei jedem Fehler "Check your inbox"
              // (Wizard-Audit B7a). Jetzt: Fehler am Feld, kein Erfolg.
              await hintSigninLocale(email, lang);
              const failed = await sb.auth.signInWithOtp({
                email,
                options: { emailRedirectTo: `${window.location.origin}/${lang}/results`, data: { locale: lang } },
              }).then(({ error }) => !!error, () => true);
              if (failed) {
                setSending(false);
                setSendFailed(true);
                focusField('save-email');
                return;
              }
            }
            if (draft && draft.markets.length > 0) {
              try {
                localStorage.setItem('ch360_last_profile', JSON.stringify(draft));
                setDraftKept(true);
              } catch { /* privater Modus: dann gilt die ehrliche Bestaetigung ohne Sicherung */ }
            }
            setSending(false);
            setSent(true);
          }}
          className="mt-3 flex transition-transform duration-200 hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-40"
        >
          {sent ? t('account.done') : t(`${base}.cta`)} <ArrowRight size={17} />
        </Button>
        {copyKey === 'freeAccount' && !sent && (
          <p className="mt-3 text-body-xs leading-relaxed text-fg-secondary">{t('account.freeAccount.betaNote')}</p>
        )}
      </div>
    </>
  );
}

// ── Drawer layer rendered inside the wizard ──────────────────────────────────
export function WizardDrawerLayer({
  marketsOpen,
  onMarketsClose,
  value,
  onChange,
  infoCountry,
  onInfoClose,
  onSelectCountry,
  saveOpen,
  onSaveClose,
  draft,
  primary,
  exclude,
  variant,
}: {
  primary?: DrawerCountry[];
  exclude?: string[];
  variant?: 'markets' | 'countries';
  marketsOpen: boolean;
  onMarketsClose: () => void;
  value: string[];
  onChange: (v: string[]) => void;
  infoCountry: string | null;
  onInfoClose: () => void;
  onSelectCountry: (id: string) => void;
  saveOpen: boolean;
  onSaveClose: () => void;
  draft?: SearchProfile;
}) {
  const { t } = useTranslation('home');
  // Laenderliste: Schliessen (X, Hintergrund, Escape) mit nicht uebernommener
  // Auswahl fragt nach, statt sie still zu verwerfen.
  const [dirty, setDirty] = useState(false);
  const [askLeave, setAskLeave] = useState(false);
  const closeMarkets = () => { setAskLeave(false); setDirty(false); onMarketsClose(); };
  const requestClose = () => { if (dirty) setAskLeave(true); else closeMarkets(); };
  return (
    <>
      <WizardDrawer open={marketsOpen} onClose={requestClose} label={t(variant === 'countries' ? 'marketsDrawer.countries.title' : 'marketsDrawer.title')}>
        <MarketsContent value={value} onChange={onChange} onClose={closeMarkets} requestClose={requestClose} onDirty={setDirty} askLeave={askLeave} onStay={() => setAskLeave(false)} primary={primary} exclude={exclude} variant={variant} />
      </WizardDrawer>
      <WizardDrawer open={!!infoCountry} onClose={onInfoClose} label={t('countryInfo.drawerLabel')}>
        {infoCountry && <CountryInfoContent id={infoCountry} onSelect={onSelectCountry} onClose={onInfoClose} />}
      </WizardDrawer>
      <WizardDrawer open={saveOpen} onClose={onSaveClose} label={t('account.drawerLabel')}>
        <SaveProgressContent onClose={onSaveClose} draft={draft} />
      </WizardDrawer>
    </>
  );
}

// ── Viewport-level free-account drawer (used outside the wizard) ──────────────
// Same content + slide-from-right mechanism as the wizard's Save Progress, but
// portaled to the viewport (frosted scrim over the page) so any section can
// trigger the free-account flow without rendering it as a full page.
export function FreeAccountDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation('home');
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[120]">
          <motion.div
            className="absolute inset-0 bg-black/20 backdrop-blur-[var(--drawer-scrim-blur)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-label={t('account.drawerLabel')}
            // Gleiche Form wie components/ui/Drawer (Canvas-Wahl 4C, 2026-09-05):
            // schwebendes helles Milchglas statt flacher Vollhoehen-Wand.
            className="absolute right-4 top-1/2 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[520px] flex-col overflow-hidden rounded-[var(--radius-3xl)] border border-white/70 bg-[var(--drawer-glass-bg)] shadow-[0_24px_60px_-24px_rgba(11,21,18,0.30),0_2px_6px_rgba(11,21,18,0.06)] backdrop-blur-[var(--drawer-glass-blur)] dark:border-white/10"
            // Die Mitte setzt Framer mit: sein Inline-transform ueberschreibt
            // eine Tailwind-Klasse -translate-y-1/2, die Schublade hing dann
            // mit der Oberkante auf halber Hoehe und lief unten aus dem Bild.
            initial={{ x: '100%', y: '-50%' }}
            animate={{ x: 0, y: '-50%' }}
            exit={{ x: '100%', y: '-50%' }}
            transition={{ type: 'tween', ease: [0.32, 0.72, 0, 1], duration: 0.42 }}
          >
            <SaveProgressContent onClose={onClose} copyKey="freeAccount" />
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
