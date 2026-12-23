import { useTranslation } from 'react-i18next';
import { DOMAIN_BY_SLUG } from '../../lib/domains';
import { suggestedTopics, wizardPrefill, type FreeTextIntent, type FreeTextRecord } from '../../lib/freeTextIntent';

// ─── Erste Orientierung zu einer Freitext-Frage (Fachpruefung, 18.12.2026) ────
//
// Dieselben Bausteine auf der Antwortseite (/search) und in der Risk Map unter
// "What you asked". Die Antwort wird aus dem Verstandenen gesetzt, nicht
// erzeugt: feste Saetze, keine KI, keine Aussage zum Einzelfall und keine
// Zusage, dass ein Anbieter verfuegbar ist oder den Fall uebernimmt. Was nicht
// erkannt wurde, kommt im Text nicht vor.

function useCountryName() {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || 'en';
  let names: Intl.DisplayNames | null = null;
  try { names = new Intl.DisplayNames([locale], { type: 'region' }); } catch { names = null; }
  return (code: string) => { try { return names?.of(code) ?? code; } catch { return code; } };
}

/** "A, B und C" in der Sprache der Ansicht. */
function useAndList() {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || 'en';
  return (items: string[]) => {
    // Intl.ListFormat fehlt in der TS-Lib dieses Projekts, nicht in Browsern.
    const LF = (Intl as unknown as { ListFormat?: new (l: string, o: { type: 'conjunction' }) => { format: (i: string[]) => string } }).ListFormat;
    try { return LF ? new LF(locale, { type: 'conjunction' }).format(items) : items.join(', '); } catch { return items.join(', '); }
  };
}

export function useFreeTextAnswer(intent: FreeTextIntent) {
  const { t } = useTranslation('results');
  const country = useCountryName();
  const andList = useAndList();
  // Das konkrete Thema (Handlung und Gegenstand) statt nur des Bereichs, wo es
  // sicher erkannt ist (Fachpruefung 19.12.2026). Ein genanntes Land steht im
  // Satz; dann heisst es nicht mehr pauschal "haengt von Ihren Maerkten ab".
  const topicKeys = intent.service ? [] : (intent.topics ?? []);
  const topic = andList(topicKeys.map((k) => t(`freeText.topic.${k}`)));
  const countries = intent.countries.map(country);
  const countryList = countries.join(', ');
  const area = intent.area
    ? t(`domains.${DOMAIN_BY_SLUG[intent.area]?.i18nKey}`, { defaultValue: DOMAIN_BY_SLUG[intent.area]?.label ?? intent.area })
    : '';
  const service = intent.service ? t(`freeText.service.${intent.service.key}`) : '';
  const takeover = intent.context.includes('changing_providers');

  const inCountry = countries.length > 0;
  // G05 (Fachpruefung 21.12.2026): Herkunft und Ziel getrennt, wo die Frage
  // beide ausdruecklich nennt. Ein Land der Unterstuetzung wird nicht geraten.
  const roles = intent.countryRoles ?? {};
  const origin = intent.countries.find((c) => roles[c] === 'origin');
  const destination = intent.countries.find((c) => roles[c] === 'destination');
  const route = !service && !!topic && !!origin && !!destination;
  // D04 (Fachpruefung 23.12.2026): Laender einer Datenuebermittlung sind
  // Datenziele, kein Ort, an dem fuer das Unternehmen etwas gilt.
  const dataTargets = intent.countries.filter((c) => roles[c] === 'data_destination');
  const transfer = !service && !!topic && dataTargets.length > 0 && dataTargets.length === intent.countries.length;
  const body = route
    ? t('freeText.body.topicRoute', { topic, origin: country(origin!), destination: country(destination!) })
    : transfer
    ? t('freeText.body.topicTransfer', { topic, country: dataTargets.map(country).join(', ') })
    : service
    ? (inCountry
      ? t(takeover ? 'freeText.body.takeoverIn' : 'freeText.body.serviceIn', { service, country: countryList })
      : t(takeover ? 'freeText.body.takeover' : 'freeText.body.service', { service }))
    : topic
      ? t(inCountry ? 'freeText.body.topicIn' : 'freeText.body.topic', { topic, area, country: countryList })
      : t(inCountry ? 'freeText.body.areaIn' : 'freeText.body.area', { area, country: countryList });
  const next = service
    ? (inCountry ? t('freeText.next.serviceIn', { service, country: countryList }) : t('freeText.next.service', { service }))
    : inCountry && !route && !transfer ? t('freeText.next.areaIn', { country: countryList }) : t('freeText.next.area');
  // "What we understood": Laender, Leistung (sonst Themen, sonst Bereich), Kontext.
  const understood = [
    ...intent.countries.map((c) => (roles[c] ? t(`freeText.role.${roles[c]}`, { country: country(c) }) : country(c))),
    ...(intent.service
      ? [t(`freeText.serviceChip.${intent.service.key}`)]
      : topicKeys.length ? topicKeys.map((k) => t(`freeText.topicChip.${k}`)) : [area]),
    ...(takeover ? [t('freeText.context.changing_providers')] : []),
  ].filter(Boolean);
  const cta = service ? t('freeText.ctaService', { service }) : t('freeText.ctaArea', { area });
  return { body, next, understood, cta };
}

/** Die Antwort als Absaetze, mit dem Hinweis auf ihre Grenze. */
export function FreeTextAnswerText({ intent, className = '' }: { intent: FreeTextIntent; className?: string }) {
  const { t } = useTranslation('results');
  const a = useFreeTextAnswer(intent);
  return (
    <div className={className}>
      <p className="text-body leading-relaxed text-fg">{a.body} {a.next}</p>
      <p className="mt-2 text-body-xs leading-relaxed text-fg-tertiary">{t('freeText.limit')}</p>
    </div>
  );
}

/** "What we understood" als Chips. */
export function FreeTextUnderstood({ intent }: { intent: FreeTextIntent }) {
  const { t } = useTranslation('results');
  const a = useFreeTextAnswer(intent);
  return (
    <div data-testid="free-text-understood">
      <p className="text-body-3xs font-bold uppercase tracking-[0.1em] text-fg-tertiary">{t('freeText.understood')}</p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {a.understood.map((u) => (
          <li key={u} className="inline-flex rounded-full bg-brand-light px-2.5 py-[3px] text-[12px] font-semibold text-fg-brand">{u}</li>
        ))}
      </ul>
    </div>
  );
}

/** Risk Map: Frage und erste Orientierung als zwei getrennte Texte, klar
 *  getrennt von den Ergebnissen der Pruefung. Ohne Freitext: nichts. */
export function WhatYouAsked({ record }: { record: FreeTextRecord | null | undefined }) {
  const { t } = useTranslation('results');
  if (!record?.question?.trim() || !record.intent?.area) return null;
  return (
    <section className="rounded-xl border border-stroke-subtle bg-surface px-[18px] py-4" data-testid="what-you-asked">
      <h2 className="text-body-sm font-semibold text-fg">{t('freeText.askedTitle')}</h2>
      <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.08em] text-fg-tertiary">{t('freeText.askedQuestion')}</p>
      <p className="mt-1 text-body-sm leading-relaxed text-fg" data-testid="what-you-asked-question">{record.question}</p>
      <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.08em] text-fg-tertiary">{t('freeText.askedAnswer')}</p>
      <FreeTextAnswerText intent={record.intent} className="mt-1" />
      <p className="mt-3 border-t border-stroke-subtle pt-3 text-body-xs leading-relaxed text-fg-secondary">{t('freeText.askedNote')}</p>
    </section>
  );
}

/** Was der Wizard aus der Frage vorbelegt hat, als lesbare Liste: genau die
 *  Felder aus wizardPrefill, nichts aus dem reinen Kontext. */
export function useFreeTextSuggestions(intent: FreeTextIntent | undefined): string[] {
  const { t } = useTranslation('results');
  const country = useCountryName();
  if (!intent?.area) return [];
  const pre = wizardPrefill(intent);
  const countryCard = intent.service?.countryCard;
  const countries = countryCard && pre.domainAnswers[countryCard] ? intent.countries.map(country) : [];
  const service = intent.service && Object.keys(intent.service.answers).length ? t(`freeText.serviceChip.${intent.service.key}`) : null;
  const area = t(`domains.${DOMAIN_BY_SLUG[intent.area]?.i18nKey}`, { defaultValue: DOMAIN_BY_SLUG[intent.area]?.label ?? intent.area });
  const topics = intent.service ? [] : suggestedTopics(intent).map((k) => t(`freeText.topicChip.${k}`));
  return [area, ...(service ? [service] : []), ...topics, ...countries];
}
