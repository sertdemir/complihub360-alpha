import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Info, X } from 'lucide-react';
import { Drawer } from '../ui/Drawer';
import { Button } from '../ui/Button';
import { Banner } from '../ui/Banner';
import {
  STEPS, selectionFromProfile, buildProfile, flowFor, stepDefFor, ownMarketsOf, isOthers,
  COUNTRY_PREFIX, isCountryStep, isCountryCard, isQCountryStep, isQRouteStep, qRoutes, qMarketCodes, qCountryExtras, applyQCountries, toggleStepAnswer, qCountryNameId, plannedMarketsOf, isOpenAnswer, type StepKey, type StepDef, type CountryStep, type CountryExtras,
} from '../home/AnimatedWizard';
import { domainCard, isQStep, qAnswerLabel, qCopyId, qStep, qTitle, type QStep } from '../home/wizardDomainCards';
import { RouteEditor } from '../home/RouteEditor';
import { WizardDrawerLayer } from '../home/MarketsDrawer';
import { isCountryCode, countryName } from '../../lib/countries';
import type { SearchProfile } from '../wizard/WizardContext';
import { updateSessionAnswers } from '../../api/sessions';
import { FormErrorSummary, focusField, type FormError } from '../ui/FormErrorSummary';
import { FieldError } from '../ui/FieldError';

// ─── Antworten bearbeiten — Akkordeon in der Schublade ───────────────────────
// Canvas "Antworten bearbeiten", Nutzer-Wahl 1B + 2B (2026-09-05):
//   1B  Aufklappbare Schritte. Zugeklappt zeigt jeder Schritt seine Antwort
//       als Chips, aufgeklappt eine kompakte Chip-Auswahl. Man oeffnet nur,
//       was man aendern will.
//   2B  Speichern schreibt die Antworten in DIESE Sitzung (PATCH answers), die
//       Ergebnisseite rechnet neu. Wer eine Variante will, kopiert vorher —
//       "Als Variante kopieren" oeffnet diese Schublade auf der Kopie.
// Die Schublade hat eine FESTE Hoehe (Nutzer-Vorgabe): Auf-/Zuklappen darf
// das Panel nicht wachsen lassen, der Inhalt scrollt innen.
//
// Wizard v1a (Canvas-Wahl 1B · 2A · 3C · 4A · 5A · 6C, 24.10.2026; Figma
// "Antworten-Schublade v1a"): dieselben Fragen wie der Wizard, gruppiert wie
// seine Leiste (Business · Markets · Areas).
//   2A  Lager und EPR erscheinen erst, wenn sie zutreffen (flowFor).
//   3C  Sitz und Lager: eigene Maerkte, dazu "+ Other country…" mit der
//       Laenderliste des Wizards.
//   4A  Not sure, None … ersetzen die anderen Antworten wie im Wizard
//       (toggleAnswer).
//   5A  Zugeklappt steht "Not sure" gedaempft als "still open" da.
//   6C  Faellt eine Bedingung weg, sagt der Fuss vor dem Speichern, welche
//       Antwort mit wegfaellt.
// Weitere MAERKTE lassen sich hier weiter nicht hinzufuegen (dafuer der
// Erst-Wizard); gewaehlte bleiben als Chips abwaehlbar.

const GROUPS: Array<{ rail: 'business' | 'markets' | 'domains'; steps: StepKey[] }> = [
  { rail: 'business', steps: ['situation', 'reason', 'offering', 'customers', 'channels'] },
  { rail: 'markets', steps: ['markets', 'establishment', 'planned', 'check', 'expand', 'stock', 'plannedStock'] },
  { rail: 'domains', steps: ['domains', 'eprProducts', 'packaging', 'salesPackaging', 'salesPackagingShipping'] },
];

function sameSet(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}

export function AnswersDrawer({ open, onClose, sessionId, sessionLabel, profile, onSaved, focusStep }: {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  sessionLabel: string;
  /** Die gespeicherten Antworten der Sitzung — vorbefuellt die Chips. */
  profile: Partial<SearchProfile>;
  /** Nach erfolgreichem Speichern: der Aufrufer laedt die Ergebnisse neu. */
  onSaved: () => void;
  /** Diese Frage ist beim Oeffnen aufgeklappt — fuer "Add answer" (CW-F06). */
  focusStep?: StepKey | null;
}) {
  const { t } = useTranslation('userws');
  const { t: th, i18n } = useTranslation('home');

  // Ausgangsstand aus dem Profil — derselbe Weg, den der Wizard fuer
  // "Refine existing" nimmt, damit beide dieselben Karten treffen.
  const initial = useMemo(() => {
    const full: SearchProfile = {
      country: '', markets: [], categories: [], businessType: '', businessTypeNote: '', marketScope: '',
      riskSignals: [], revenueBand: '', intent: '', urgency: '', note: '', existingProvider: null,
      ...profile,
    };
    return { full, ...selectionFromProfile(full) };
  }, [profile]);

  const [selected, setSelected] = useState<Set<string>>(initial.selected);
  const [extra, setExtra] = useState<string[]>(initial.extraMarkets);
  const [countryExtras, setCountryExtras] = useState<CountryExtras>(initial.countryExtras);
  const [openStep, setOpenStep] = useState<StepKey | null>(null);
  const [moreOpen, setMoreOpen] = useState<ReadonlySet<string>>(new Set());
  const [drawerFor, setDrawerFor] = useState<CountryStep | QStep | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  // Regel V2 (11.10.2026): "Speichern" bleibt aktiv, sobald es etwas zu
  // speichern gibt (ohne Aenderung bleibt er aus — das ist kein Pruefergebnis,
  // sondern nichts zu tun). Fehlt ein Markt oder ein Bereich, steht der Satz
  // am Schritt und gesammelt ueber dem Knopf; der Fokus geht auf den ersten
  // betroffenen Schritt, der sich dafuer oeffnet.
  const [tried, setTried] = useState(false);

  // Jedes Oeffnen startet frisch vom gespeicherten Stand — nichts bleibt
  // unbemerkt aus einer frueheren Runde haengen.
  useEffect(() => {
    if (!open) return;
    setSelected(new Set(initial.selected));
    setExtra(initial.extraMarkets);
    setCountryExtras(initial.countryExtras);
    setOpenStep(focusStep && flowFor(initial.selected).includes(focusStep) ? focusStep : null);
    setDrawerFor(null);
    setState('idle');
    setTried(false);
  }, [open, initial, focusStep]);

  // Die angesteuerte Frage steht oft unter dem Falz (Fachfragen stehen am
  // Ende). Ohne Rollen saehe der Nutzer nur den Anfang der Liste.
  useEffect(() => {
    if (!open || !focusStep) return;
    const id = window.setTimeout(() => {
      document.getElementById(`answers-${focusStep}`)?.scrollIntoView?.({ block: 'start', behavior: 'auto' });
    }, 80);
    return () => window.clearTimeout(id);
  }, [open, focusStep]);

  const flow = flowFor(selected);
  const initialFlow = useMemo(() => flowFor(initial.selected), [initial]);
  const own = ownMarketsOf(selected, extra);
  const initialOwn = useMemo(() => ownMarketsOf(initial.selected, initial.extraMarkets), [initial]);
  const planned = plannedMarketsOf(selected, countryExtras.expand);
  const defOf = (k: StepKey): StepDef => stepDefFor(k, own, planned, selected);
  const qCodes = qMarketCodes(own, planned);

  /** Die gewaehlten Antworten eines Schritts, als Ids (Laender mit Praefix). */
  const picked = (k: StepKey, sel: Set<string>, ownMarkets: string[]) => {
    const ids = isCountryStep(k)
      ? [...sel].filter((id) => id.startsWith(COUNTRY_PREFIX[k]))
      // Laender und Strecken einer Fachfrage sind keine Karten: sie stehen
      // als eigene Ids in der Auswahl (Befund 14.12.2026: gespeicherte
      // Strecken erschienen hier als "nichts gewaehlt").
      : isQCountryStep(k) || isQRouteStep(k) ? [...sel].filter((id) => id.startsWith(k + ':'))
      : stepDefFor(k, ownMarkets, plannedMarketsOf(sel, countryExtras.expand), sel).cards.map((c) => c.id).filter((id) => sel.has(id));
    return new Set(ids);
  };
  const extrasOf = (k: StepKey, ex: string[], cx: CountryExtras) => (k === 'markets' ? ex : isCountryStep(k) ? cx[k] : []);
  /** Laender einer Laender-Fachfrage ohne eigenen Chip, als Drawer-Ids. */
  const qExtras = (k: StepKey) => (isQCountryStep(k) ? qCountryExtras(k, selected, qCodes) : []);
  const changedSteps = flow.filter((k) =>
    !sameSet(picked(k, selected, own), picked(k, initial.selected, initialOwn))
    || !sameSet(new Set(extrasOf(k, extra, countryExtras)), new Set(extrasOf(k, initial.extraMarkets, initial.countryExtras))),
  );
  const changes = changedSteps.length;

  const hasMarkets = own.length > 0;
  const hasDomains = picked('domains', selected, own).size > 0;
  const missing: StepKey[] = [...(!hasMarkets ? ['markets' as const] : []), ...(!hasDomains ? ['domains' as const] : [])];
  const errors: FormError[] = tried
    ? missing.map((k) => ({
      id: `answers-${k}`,
      label: stepTitle(k),
      message: t(k === 'markets' ? 'common:contactSend.field.markets' : 'common:contactSend.field.areas'),
    }))
    : [];
  const errFor = (k: StepKey) => errors.find((e) => e.id === `answers-${k}`)?.message;

  function stepTitle(k: StepKey): string {
    // Fachfragen tragen ihren Fragetext selbst (Question Bank).
    if (isQStep(k)) return qTitle(th, k.slice(2), '', selected);
    return k === 'markets' || k === 'operations' || k === 'domains'
      ? th(`wizard.review.${k}`)
      : t(`answersDrawer.steps.${k}`);
  }

  // Landesname fuer Karten-Id (Germany) oder Drawer-Id (Switzerland).
  const countryLabel = (name: string) => {
    const card = STEPS[0].cards.find((c) => c.id === name);
    if (card) return th(`wizard.cards.${card.key}.title`);
    return isCountryCode(name) ? countryName(name, i18n.resolvedLanguage || 'en') : th(`marketsDrawer.markets.${name.toLowerCase()}.name`, { defaultValue: name });
  };
  const cardLabel = (k: StepKey, id: string) => {
    if (isCountryStep(k) && id.startsWith(COUNTRY_PREFIX[k])) {
      const rest = id.slice(COUNTRY_PREFIX[k].length);
      const tail = defOf(k).cards.find((c) => c.id === id);
      if (tail && !isCountryCard(tail)) return th(`wizard.cards.${tail.key}.title`);
      return countryLabel(rest);
    }
    if (isQCountryStep(k) && id.startsWith(k + ':@')) return countryLabel(qCountryNameId(id));
    if (isQRouteStep(k) && id.startsWith(k + ':@')) return qAnswerLabel(th, k.slice(2), id.slice(k.length + 1));
    // Mit Auswahl: Antworten mit Bedingung (optionWhen, z. B. E09 nur bei DE)
    // gibt es nur, wenn ihre Bedingung erfuellt ist. Ohne Auswahl fehlten sie
    // hier und der Drawer zeigte die rohe Id (Befund Fachpruefung 18.12.2026).
    const c = stepDefFor(k, own, planned, selected).cards.find((x) => x.id === id)
      ?? stepDefFor(k, initialOwn, plannedMarketsOf(initial.selected, initial.countryExtras.expand), initial.selected).cards.find((x) => x.id === id);
    if (c) return th(`wizard.cards.${c.key}.title`);
    if (isQStep(k) && id.startsWith(k + ':')) return qAnswerLabel(th, k.slice(2), id.slice(k.length + 1));
    return id;
  };
  const isNotSure = (k: StepKey, id: string) => {
    const c = defOf(k).cards.find((x) => x.id === id);
    return !!c && isOpenAnswer(c);
  };

  const toggle = (k: StepKey, id: string) => {
    const next = toggleStepAnswer(defOf(k), selected, id);
    // Eine exklusive Antwort hat "Others" abgewaehlt: dessen Laender gehen mit.
    if (isCountryStep(k) && !next.has(COUNTRY_PREFIX[k] + 'Others')) setCountryExtras((p) => ({ ...p, [k]: [] }));
    setSelected(next);
  };

  const removeExtra = (k: StepKey, name: string) => {
    if (k === 'markets') {
      const next = extra.filter((x) => x !== name);
      setExtra(next);
      if (!next.length) setSelected((prev) => { const n = new Set(prev); n.delete('Others'); return n; });
      return;
    }
    if (isQCountryStep(k)) { setSelected((prev) => applyQCountries(k, prev, qCodes, qCountryExtras(k, prev, qCodes).filter((x) => x !== name))); return; }
    if (!isCountryStep(k)) return;
    applyCountries(k, countryExtras[k].filter((x) => x !== name));
  };

  // Die Laenderliste (3C) setzt die weiteren Laender eines Schritts.
  const applyCountries = (k: CountryStep | QStep, v: string[]) => {
    if (isQStep(k)) { setSelected((prev) => applyQCountries(k, prev, qCodes, v)); return; }
    setCountryExtras((p) => ({ ...p, [k]: v }));
    setSelected((prev) => {
      const n = new Set(prev);
      if (v.length) {
        n.add(COUNTRY_PREFIX[k] + 'Others');
        for (const x of stepDefFor(k, own, planned).exclusive ?? []) n.delete(x);
      } else n.delete(COUNTRY_PREFIX[k] + 'Others');
      return n;
    });
  };

  const discard = () => {
    setSelected(new Set(initial.selected));
    setExtra(initial.extraMarkets);
    setCountryExtras(initial.countryExtras);
    setOpenStep(null);
    setTried(false);
  };

  // 6C: Antworten, deren Bedingung weggefallen ist, fallen beim Speichern
  // weg (buildProfile) — der Fuss sagt es vorher, mit der Antwort selbst.
  const answerText = (k: StepKey, sel: Set<string>, ownMarkets: string[], cx: CountryExtras) => [
    ...[...picked(k, sel, ownMarkets)].filter((id) => !isOthers(id)).map((id) => cardLabel(k, id)),
    ...extrasOf(k, [], cx).map(countryLabel),
  ];
  const removals: string[] = [];
  if (initialFlow.includes('stock') && !flow.includes('stock')) {
    const a = answerText('stock', initial.selected, initialOwn, initial.countryExtras);
    if (a.length) removals.push(t('answersDrawer.removes.stock', { answer: a.join(', ') }));
  }
  if (initialFlow.includes('eprProducts') && !flow.includes('eprProducts')) {
    const a = [...answerText('eprProducts', initial.selected, initialOwn, initial.countryExtras), ...answerText('packaging', initial.selected, initialOwn, initial.countryExtras)];
    if (a.length) removals.push(t('answersDrawer.removes.epr', { answer: a.join(', ') }));
  }

  const save = async () => {
    if (changes === 0 || state === 'busy') return;
    setTried(true);
    if (missing.length) {
      setOpenStep(missing[0]);
      focusField(`answers-${missing[0]}`);
      return;
    }
    setState('busy');
    try {
      // buildProfile setzt Markt/Taetigkeit/Bereiche und die Wizard-v1a-
      // Antworten neu; alles andere (Notiz, Dringlichkeit …) bleibt.
      const built = buildProfile(selected, extra, countryExtras);
      await updateSessionAnswers(sessionId, { ...initial.full, ...built });
      setState('done');
      onSaved();
      setTimeout(onClose, 700);
    } catch {
      setState('error');
    }
  };

  const answerChips = (k: StepKey): Array<{ label: string; open?: boolean }> => [
    ...[...picked(k, selected, own)].filter((id) => !isOthers(id)).map((id) =>
      isNotSure(k, id) ? { label: th('wizard.review.notSure'), open: true } : { label: cardLabel(k, id) }),
    ...extrasOf(k, extra, countryExtras).map((m) => ({ label: countryLabel(m) })),
  ];

  const footer = (
    <div className="flex flex-col gap-3">
      <FormErrorSummary errors={errors} />
      {removals.map((r) => (
        // Gold wie der Rest der Schublade, aber mit Info statt Sparkles: Das
        // ist eine Folge der Aenderung, kein Angebot.
        <Banner key={r} status="accent" icon={<Info size={18} strokeWidth={2} />} title={r} className="px-3 py-2.5" />
      ))}
      <div className="flex items-center justify-between gap-3">
        <span className="text-body-2xs text-fg-secondary">
          {state === 'done' ? t('answersDrawer.saved') : state === 'error' ? <span className="text-risk-high">{t('answersDrawer.error')}</span> : t('answersDrawer.footerNote')}
        </span>
        <div className="flex shrink-0 gap-2">
          <Button variant="ghost" size="sm" onClick={discard} disabled={changes === 0 || state === 'busy'}>{t('answersDrawer.discard')}</Button>
          <Button variant="primary" size="sm" onClick={save} disabled={changes === 0 || state === 'busy'}>
            {state === 'busy' ? '…' : t('answersDrawer.save')}
          </Button>
        </div>
      </div>
    </div>
  );

  const chipClass = (on: boolean) =>
    'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-[7px] text-[12px] font-semibold transition-colors '
    + (on ? 'border-selected bg-selected text-fg-on-selected' : 'border-stroke bg-surface text-fg hover:border-stroke-brand');

  let number = 0;
  return (
    // Escape geht an beide Ebenen (beide lauschen am document). Ist die
    // Laenderliste offen, schliesst Escape nur sie — sonst gingen die
    // ungespeicherten Aenderungen der Schublade gleich mit verloren.
    <Drawer open={open} onClose={drawerFor ? () => {} : onClose} size="xl" fixedHeight eyebrow={sessionLabel} title={t('answersDrawer.title')} footer={footer} className="relative">
      <div className="space-y-2.5">
        {GROUPS.map((g) => {
          // Die Fachfragen der gewaehlten Bereiche stehen hinter den festen
          // Schritten, in der Reihenfolge des Wizards.
          const steps = [...g.steps.filter((k) => flow.includes(k)), ...(g.rail === 'domains' ? flow.filter(isQStep) : [])];
          return (
            <div key={g.rail} className="space-y-2.5">
              <p className="pt-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-fg-tertiary">{th(`wizard.rail.${g.rail}`)}</p>
              {steps.map((k) => {
                number += 1;
                const def = defOf(k);
                const isOpen = openStep === k;
                const chips = answerChips(k);
                const changed = changedSteps.includes(k);
                const err = errFor(k);
                const extras = [...extrasOf(k, extra, countryExtras), ...qExtras(k)];
                return (
                  <section
                    key={k}
                    id={`answers-${k}`}
                    className={'rounded-[10px] border bg-surface transition-shadow '
                      + (err ? 'border-stroke-error ' : isOpen ? 'border-brand ' : 'border-stroke ')
                      + (isOpen ? 'shadow-[0_8px_24px_-18px_rgba(11,21,18,0.25)]' : '')}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenStep(isOpen ? null : k)}
                      aria-expanded={isOpen}
                      aria-describedby={err ? `answers-${k}-error` : undefined}
                      className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
                    >
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-[11px] font-extrabold text-fg-on-brand">{number}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="text-[13px] font-bold text-fg">{stepTitle(k)}</span>
                          {changed && <span className="rounded-full bg-accent/20 px-1.5 py-[1px] text-[9px] font-extrabold uppercase tracking-[0.06em] text-fg-accent-strong">{t('answersDrawer.changed')}</span>}
                        </span>
                        {!isOpen && (
                          <span className="mt-1.5 flex flex-wrap gap-1">
                            {chips.length ? chips.map((c) => (
                              <span
                                key={c.label}
                                className={'inline-flex whitespace-nowrap rounded-full px-2.5 py-[2px] text-[10.5px] '
                                  + (c.open ? 'bg-surface-tertiary font-semibold text-fg-secondary' : 'bg-brand-light font-bold text-fg-brand')}
                              >
                                {c.label}
                              </span>
                            )) : <span className="text-[10.5px] text-fg-tertiary">{t('answersDrawer.none')}</span>}
                          </span>
                        )}
                      </span>
                      <ChevronDown size={16} className={'shrink-0 text-fg-tertiary transition-transform ' + (isOpen ? 'rotate-180' : '')} />
                    </button>
                    {err && (
                      <div className="-mt-2 px-4 pb-3">
                        <FieldError id={`answers-${k}`} message={err} />
                      </div>
                    )}
                    {isOpen && (
                      <div className="border-t border-stroke-subtle px-4 pb-4 pt-3.5">
                        <p className="mb-2.5 text-[11px] text-fg-tertiary">
                          {th(`wizard.steps.${isQStep(k) ? qStep(qCopyId(k.slice(2))) : k}.subtitle`, { markets: own.map(countryLabel).join(', ') })}
                        </p>
                        {isQRouteStep(k) && (
                          // Dieselbe Streckenbearbeitung wie im Wizard: Paare
                          // sehen, einzeln entfernen, neue hinzufuegen.
                          <div className="-mt-3 mb-4">
                            <RouteEditor
                              routes={qRoutes(k as QStep, selected)}
                  copy={domainCard(k)?.routeCopy}
                              onAdd={(r) => setSelected((prev) => {
                                const n = new Set(prev);
                                n.add(`${k}:@${r.from}>${r.to}`);
                                for (const x of def.exclusive ?? []) n.delete(x);
                                return n;
                              })}
                              onRemove={(r) => setSelected((prev) => { const n = new Set(prev); n.delete(`${k}:@${r.from}>${r.to}`); return n; })}
                            />
                          </div>
                        )}
                        <div
                          role="group"
                          aria-label={stepTitle(k)}
                          aria-invalid={err ? true : undefined}
                          aria-describedby={err ? `answers-${k}-error` : undefined}
                          className="flex flex-wrap gap-2"
                        >
                          {def.cards.filter((c) => !isOthers(c.id)).flatMap((c) => {
                            const on = selected.has(c.id);
                            // R02: weitere Gruppen erst nach dem Aufklappen.
                            const more = def.more ?? [];
                            const moreShown = more.length > 0 && (moreOpen.has(k) || more.some((id) => selected.has(id)));
                            if (more.includes(c.id) && !moreShown) return [];
                            const toggleBefore = more.length === 0 ? null
                              : moreShown ? more[0] : def.cards[def.cards.findIndex((x) => x.id === more[0]) + more.length]?.id ?? null;
                            const toggleEl = c.id === toggleBefore ? [(
                              <button
                                key={`${k}:more`}
                                type="button"
                                aria-expanded={moreShown}
                                disabled={more.some((id) => selected.has(id))}
                                onClick={() => setMoreOpen((prev) => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n; })}
                                className={chipClass(false) + ' border-dashed'}
                              >
                                {th(`wizard.cards.${k}_more.title`)}
                              </button>
                            )] : [];
                            const el = (
                              <button
                                key={c.id}
                                type="button"
                                role={def.single ? 'radio' : 'checkbox'}
                                aria-checked={on}
                                onClick={() => toggle(k, c.id)}
                                className={chipClass(on)}
                              >
                                {on && <Check size={11} strokeWidth={3} />}
                                {cardLabel(k, c.id)}
                              </button>
                            );
                            return [...toggleEl, el];
                          })}
                          {extras.map((name) => (
                            <span key={name} className={chipClass(true)}>
                              <Check size={11} strokeWidth={3} />
                              {countryLabel(name)}
                              <button type="button" aria-label={th('wizard.removeMarket', { market: countryLabel(name) })} onClick={() => removeExtra(k, name)} className="-mr-1 opacity-80 hover:opacity-100">
                                <X size={12} />
                              </button>
                            </span>
                          ))}
                          {(isCountryStep(k) || isQCountryStep(k)) && (
                            <button
                              type="button"
                              aria-haspopup="dialog"
                              aria-expanded={drawerFor === k}
                              onClick={() => setDrawerFor(k)}
                              className="inline-flex items-center whitespace-nowrap rounded-full border border-dashed border-stroke-brand bg-surface px-3 py-[7px] text-[12px] font-semibold text-fg-brand transition-colors hover:bg-brand-light"
                            >
                              {t('answersDrawer.otherCountry')}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          );
        })}
        <p className="pt-1 text-[10.5px] text-fg-tertiary">
          {t('answersDrawer.hint')}{' '}
          <b className={changes ? 'text-fg-accent-strong' : ''}>{t('answersDrawer.unsaved', { count: changes })}</b>
        </p>
      </div>
      {/* 3C: dieselbe Laenderliste wie im Wizard, ueber der Schublade. */}
      <WizardDrawerLayer
        marketsOpen={drawerFor !== null}
        onMarketsClose={() => setDrawerFor(null)}
        value={drawerFor ? (isQStep(drawerFor) ? qExtras(drawerFor) : countryExtras[drawerFor]) : []}
        onChange={(v) => drawerFor && applyCountries(drawerFor, v)}
        primary={STEPS[0].cards
          .filter((c) => !isOthers(c.id) && !own.includes(c.id))
          .map((c) => ({ id: c.id, name: th(`wizard.cards.${c.key}.title`), desc: th(`wizard.cards.${c.key}.desc`) }))}
        exclude={drawerFor && isQStep(drawerFor) ? [...new Set([...own, ...planned])] : own}
        variant="countries"
        infoCountry={null}
        onInfoClose={() => {}}
        onSelectCountry={() => {}}
        saveOpen={false}
        onSaveClose={() => {}}
      />
    </Drawer>
  );
}
