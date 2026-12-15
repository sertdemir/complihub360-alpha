import i18n from 'i18next';
import { answeredDomainSteps, qAnswerText, qTitle, selectionOfDomainAnswers } from '../components/home/wizardDomainCards';
import { SLUG_TO_I18N } from './requestContext';
import type { PdfSupport } from './riskMapPdf';

/** Der PDF-Abschnitt "Support you asked for" aus den Antworten des Wizards:
 *  je gewaehltem Bereich die beantworteten Fachfragen mit Laendern, Strecken
 *  und Angaben. Dieselbe Quelle wie die Karte "Requested support" an der Risk
 *  Map. Ohne beantwortete Fachfrage gibt es keinen Abschnitt (null).
 *
 *  Der Abschnitt nennt, was der Nutzer angefragt hat — keine Pflicht: der
 *  Untertitel sagt das, und "Nicht sicher" bleibt als Antwort stehen. */
export async function pdfSupportOf(profile: { categories?: readonly string[]; details?: unknown } | null | undefined): Promise<PdfSupport | null> {
  const details = (profile?.details ?? {}) as { domainAnswers?: Record<string, string[]>; customers?: string };
  const facts = details.customers ? [`cu:${details.customers}`] : [];
  const areas = answeredDomainSteps(profile?.categories, details.domainAnswers, facts);
  if (!areas.length) return null;
  await i18n.loadNamespaces(['results', 'home', 'userws']);
  const t = i18n.getFixedT(null, ['results', 'home', 'userws']);
  const selected = new Set([...selectionOfDomainAnswers(details.domainAnswers), ...facts]);
  return {
    title: t('support.title'),
    sub: t('support.sub'),
    areas: areas.map((a) => ({
      name: SLUG_TO_I18N[a.area] ? t(`userws:domain.${SLUG_TO_I18N[a.area]}`) : a.area,
      lines: a.cards.map((c) => ({
        label: qTitle(t, c.id, 'home:', selected),
        value: c.options.map((o) => qAnswerText(t, c.id, o, 'home:')).join(' · '),
      })),
    })),
  };
}
