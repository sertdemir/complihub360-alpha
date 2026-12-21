import { useTranslation } from 'react-i18next';

// ─── Texte des Admin-Cockpits ─────────────────────────────────────────────────
// Interne Oberfläche: wie die übrigen Admin-Seiten mit eigener DE/EN-Tabelle
// statt der Produkt-Sprachdateien. Ton: sachlich, kein Alarm — auch intern
// zählt, was eine Zahl wirklich weiß ("nicht gemessen" statt 0).

const de = {
  // Navigation
  navToday: 'Heute', navBusiness: 'Geschäft', navOps: 'Betrieb', navAdmin: 'Verwaltung',
  navFinance: 'Umsatz & Finanzen', navLeads: 'Leads & Matching', navDemand: 'Nachfrage', navSupply: 'Angebot',
  navQuality: 'Qualität & Vertrauen', navSystem: 'System & Fehler', navPrivacy: 'Privacy & AI', navAudit: 'Audit',
  navApplications: 'Bewerbungen', navProviders: 'Anbieter', navApi: 'API-Zugang',
  systemFooter: 'System {ok}/{all}', checkedAgo: 'geprüft {ago}', systemUnknown: 'System: nicht geprüft',
  // Allgemein
  updated: 'Stand {ago}', reload: 'Neu laden', signOut: 'Abmelden', loading: 'Lädt …', notMeasured: 'nicht gemessen', none: 'Keine',
  failedHeading: 'Konnte nicht geladen werden', failedMessage: 'Die Daten dieses Bereichs kamen nicht an. Es wird nichts geschätzt — bitte neu laden.',
  unavailable: 'Nicht lesbar: {list}. Zahlen aus diesen Quellen fehlen (—), sie sind nicht 0.',
  truncated: 'Lesegrenze erreicht: {list}. Zahlen daraus sind eine Untergrenze.',
  sourceMissing: 'Quelle fehlt', preview: 'Vorschau',
  justNow: 'gerade eben', minAgo: 'vor {n} Min.', hAgo: 'vor {n} Std.', dAgo: 'vor {n} Tg.', inDays: 'in {n} Tg.',
  last7: 'letzte 7 Tage', last30: 'letzte 30 Tage', vsPrev: 'Vorperiode {n}', open: 'Öffnen',
  // Heute
  todayTitle: 'Heute', todaySub: 'Was jetzt eine Entscheidung braucht — und der Puls der Plattform.',
  inbox: 'Eingang', inboxEmpty: 'Nichts offen. Alles, was eine Entscheidung braucht, steht hier.',
  inboxIncomplete: 'Eine Quelle fehlte — der Eingang kann unvollständig sein.',
  ib_applications: 'Bewerbungen warten auf Prüfung', ib_disputes: 'Offene Einsprüche', ib_invoices_overdue: 'Rechnungen überfällig',
  ib_provider_attention: 'Anbieter brauchen Aufmerksamkeit', ib_evidence_expiring: 'Nachweise laufen in 14 Tagen ab', ib_evidence_submitted: 'Eingereichte Nachweise warten auf Prüfung',
  ib_market_requests: 'Marktanfragen ohne Antwort', ib_system_failing: 'Dienste gestört', ib_watchers_silent: 'Wächter laufen nicht',
  pulse: 'Puls', revenueMonth: 'Umsatz im Monat', leads7: 'Leads', demand7: 'Nachfrage (Sitzungen)', system: 'System',
  systemOk: 'Alle Prüfungen ok', systemFailing: 'Gestört: {list}',
  // Finanzen
  financeTitle: 'Umsatz & Finanzen', financeSub: 'Einnahmen je Strom, Ausgaben von Hand erfasst, offene Rechnungen. Leitwährung EUR.',
  revenue: 'Umsatz', mrr: 'MRR', expenses: 'Ausgaben', result: 'Ergebnis', thisMonth: 'dieser Monat',
  fxMissing: 'Ohne Kurs nicht eingerechnet: {list} (ADMIN_FX_TO_EUR).',
  streamLead: 'Lead-Gebühren', streamPartner: 'Partner-Abos', streamMonitoring: 'Monitoring-Abos', streamAffiliate: 'Affiliate',
  revenueByMonth: 'Umsatz je Monat', partnerSubs: 'Partner-Abos aktiv', pastDue: 'im Verzug', monitoringSubs: 'Monitoring-Abos aktiv',
  costsTitle: 'Ausgaben', addCost: 'Ausgabe erfassen', costDate: 'Datum', costCategory: 'Kategorie', costVendor: 'Anbieter',
  costNote: 'Notiz', costAmount: 'Betrag (EUR)', costRecurrence: 'Wiederkehr', save: 'Speichern', cancel: 'Abbrechen', remove: 'Löschen',
  costSaved: 'Ausgabe gespeichert.', costRemoved: 'Ausgabe gelöscht.', costFailed: 'Speichern fehlgeschlagen.', costInvalid: 'Bitte prüfen: {field}.',
  costsEmpty: 'Noch keine Ausgaben erfasst.',
  rec_once: 'einmalig', rec_monthly: 'monatlich', rec_yearly: 'jährlich',
  cat_infrastructure: 'Infrastruktur', cat_ai: 'AI', cat_software: 'Software', cat_payments: 'Zahlungsverkehr', cat_marketing: 'Marketing', cat_legal: 'Recht', cat_other: 'Sonstiges',
  openInvoices: 'Offene Rechnungen', invoice: 'Rechnung', provider: 'Anbieter', amount: 'Betrag', due: 'Fällig', overdue: 'überfällig', invoicesEmpty: 'Keine offenen Rechnungen.',
  // Leads
  leadsTitle: 'Leads & Matching', leadsSub: 'Belastete Leads, was daraus wurde und wo sie herkommen.',
  leads30: 'Leads', proposalRate: 'Angebot gemeldet', refundRate: 'Erstattet', heldRate: 'Termin wahrgenommen',
  matrix: 'Rechtsgebiet × Land', topProviders: 'Meiste Leads', leakage: 'Abwanderung', noLeads: 'Keine Leads in den letzten 30 Tagen.',
  // Nachfrage
  demandTitle: 'Nachfrage', demandSub: 'Was Nutzer suchen — und wo es noch kein Angebot gibt.',
  sessions7: 'Neue Sitzungen', funnel: 'Weg durch den Wizard', f_started: 'Gestartet', f_scoped: 'Bereich gewählt', f_result: 'Ergebnis gesehen', f_booked: 'Termin gebucht',
  topMarkets: 'Märkte in Sitzungen', marketRequests: 'Marktanfragen', market: 'Markt', requests: 'Anfragen', notify: 'Benachrichtigung gewünscht',
  openReq: 'offen', since: 'seit', domains: 'Bereiche', sessionsPerDay: 'Sitzungen je Tag', noRequests: 'Keine Marktanfragen.',
  // Angebot
  supplyTitle: 'Angebot', supplySub: 'Vom Antrag bis live — und wo Nachfrage ohne Abdeckung ist.',
  pipeline: 'Pipeline', p_applied: 'Bewerbung', p_invited: 'Eingeladen', p_onboarding: 'Onboarding', p_verifying: 'Prüfung', p_live: 'Live',
  coverage: 'Abdeckung × Nachfrage (90 Tage)', coverageLegend: 'Zahl = freigegebene Leistungen · Rahmen = Nachfrage ohne Abdeckung',
  gap: 'Lücke', expiring: 'Nachweise, die ablaufen (60 Tage)', evidence: 'Nachweis', expires: 'Läuft ab', noExpiring: 'Kein Nachweis läuft in den nächsten 60 Tagen ab.',
  providersLive: 'Anbieter live', paused: 'pausiert', suspended: 'gesperrt',
  // Qualität
  qualityTitle: 'Qualität & Vertrauen', qualitySub: 'Offene Fälle und wie Anbieter bei Nutzern ankommen.',
  cases: 'Offene Fälle', k_dispute: 'Einspruch', k_enforcement: 'Maßnahme', k_incident: 'Vorfall', noCases: 'Keine offenen Fälle.',
  stage: 'Stand', profiles: 'Anbieter im Blick', rating: 'Bewertung', reviews: 'Bewertungen', incidents: 'Vorfälle 30 T.', measures: 'Maßnahmen',
  noRating: 'noch keine', reviewsTotal: 'Bewertungen gesamt', avg: 'Ø',
  // System
  systemTitle: 'System & Fehler', systemSub: 'Abhängigkeiten, Wächter, Schema und Fehlerereignisse.',
  last24: 'Letzte 24 Stunden', dependency: 'Dienst', state: 'Zustand', latency: 'Antwortzeit', noHistory: 'Noch kein Verlauf — die Prüfung schreibt stündlich.',
  watchers: 'Wächter', runs24: 'Takte (24 Std.)', failed: 'fehlgeschlagen', lastRun: 'Letzter Takt', shadow: 'Schattenbetrieb', live: 'Live', disabled: 'aus',
  schema: 'Datenbank-Schema', schema_current: 'aktuell', schema_behind: '{n} Migration(en) fehlen', schema_unknown: 'unbekannt',
  build: 'Build', env: 'Umgebung', commit: 'Commit', errors7: 'Fehlerereignisse (7 Tage)', noErrors: 'Keine Fehlerereignisse.',
  uptime: 'Uptime', ci: 'CI',
  checkNow: 'Jetzt prüfen', checking: 'Prüft …', checkDone: 'Prüfung abgeschlossen.', checkFailed: 'Die Prüfung ist nicht durchgelaufen. Die Werte unten sind der letzte bekannte Stand.',
  s_ok: 'ok', s_degraded: 'eingeschränkt', s_down: 'ausgefallen', s_not_configured: 'nicht eingerichtet', s_misconfigured: 'falsch eingerichtet',
  d_database: 'Datenbank', d_stripe: 'Stripe', d_mail: 'Mail', d_calendar: 'Kalender', d_calendar_grants: 'Kalenderfreigaben', d_llm: 'Sprachmodell',
  // Privacy
  privacyTitle: 'Privacy & AI', privacySub: 'Grenzübertritte, AI-Nutzung und was sie kostet.',
  aiRequests: 'AI-Anfragen', redacted: 'davon geschwärzt', reveals: 'Kontaktfreigaben', retention: 'Aufbewahrung gelöscht', consents: 'AI-Einwilligungen',
  aiPerDay: 'AI-Anfragen je Tag', tokenCost: 'Token und Kosten (Schätzung)', model: 'Modell', calls: 'Aufrufe', tokensIn: 'Token rein', tokensOut: 'Token raus', cost: 'Kosten',
  monthCost: 'Kosten im Monat', budget: 'Budget', notPriced: 'Ohne Preise (LLM_PRICE_EUR_PER_MTOK_IN/OUT) keine Kostenschätzung.',
  unmetered: '{n} Aufrufe ohne Token-Angabe des Anbieters.',
  llmBudget: 'LLM-Budget', budgetFree: '{amount} frei bis Monatsende', budgetOver: '{amount} über dem Budget', budgetEstimate: 'Schätzung aus Aufrufen und Preisliste.', noBudget: 'Kein Monatsbudget hinterlegt (LLM_MONTHLY_BUDGET_EUR).', usageUnreadable: 'Der Verbrauch ist gerade nicht lesbar.',
  dataPath: 'Weg der Daten', dp_upload: 'Upload', dp_upload_sub: 'Rohdaten bleiben im Raw Vault', dp_redact: 'Schwärzung', dp_redact_sub: 'Feste Regeln, keine AI', dp_vault: 'Sanitized Vault', dp_vault_sub: 'Nur die geschwärzte Fassung', dp_ai: 'AI-Endpunkt', dp_ai_sub: 'Bekommt nie Rohdaten', uploadGate: 'Upload-Gate', noUsage: 'Noch keine Modellaufrufe protokolliert.',
  // Audit
  auditTitle: 'Audit', auditSub: 'Das Betriebsprotokoll. Nur freigegebene Felder — keine Mailadressen, keine Freitexte.',
  search: 'Ereignistyp suchen', from: 'Von', to: 'Bis', exportCsv: 'CSV exportieren', more: 'Weitere laden', time: 'Zeit', area: 'Bereich', event: 'Ereignis', object: 'Objekt', correlation: 'Correlation-ID',
  noEvents: 'Keine Ereignisse für diese Suche.',
  allAreas: 'Alle', noEventsArea: 'In den geladenen Zeilen gibt es keine Ereignisse aus diesem Bereich.', filterScope: 'Der Bereichsfilter gilt für die {n} geladenen Zeilen.',
  details: 'Details', pickEvent: 'Wähle ein Ereignis, um alle freigegebenen Felder zu sehen.', copy: 'Kopieren', copied: 'Kopiert', copyFailed: 'Kopieren nicht möglich. Bitte markieren und von Hand kopieren.',
  a_money: 'Geld', a_leads: 'Leads', a_provider: 'Anbieter', a_ai: 'AI & Privacy', a_system: 'System', a_booking: 'Termine', a_other: 'Sonstiges',
};

export type CockpitStrings = typeof de;

const en: CockpitStrings = {
  navToday: 'Today', navBusiness: 'Business', navOps: 'Operations', navAdmin: 'Administration',
  navFinance: 'Revenue & finance', navLeads: 'Leads & matching', navDemand: 'Demand', navSupply: 'Supply',
  navQuality: 'Quality & trust', navSystem: 'System & errors', navPrivacy: 'Privacy & AI', navAudit: 'Audit',
  navApplications: 'Applications', navProviders: 'Providers', navApi: 'API access',
  systemFooter: 'System {ok}/{all}', checkedAgo: 'checked {ago}', systemUnknown: 'System: not checked',
  updated: 'As of {ago}', reload: 'Reload', signOut: 'Sign out', loading: 'Loading …', notMeasured: 'not measured', none: 'None',
  failedHeading: 'Could not be loaded', failedMessage: 'The data for this area did not arrive. Nothing is estimated — please reload.',
  unavailable: 'Not readable: {list}. Figures from these sources are missing (—), not 0.',
  truncated: 'Read limit reached: {list}. Figures from them are a lower bound.',
  sourceMissing: 'Source missing', preview: 'Preview',
  justNow: 'just now', minAgo: '{n} min ago', hAgo: '{n} h ago', dAgo: '{n} d ago', inDays: 'in {n} d',
  last7: 'last 7 days', last30: 'last 30 days', vsPrev: 'previous period {n}', open: 'Open',
  todayTitle: 'Today', todaySub: 'What needs a decision now — and the pulse of the platform.',
  inbox: 'Inbox', inboxEmpty: 'Nothing open. Anything that needs a decision shows up here.',
  inboxIncomplete: 'A source was missing — the inbox may be incomplete.',
  ib_applications: 'Applications awaiting review', ib_disputes: 'Open disputes', ib_invoices_overdue: 'Invoices overdue',
  ib_provider_attention: 'Providers needing attention', ib_evidence_expiring: 'Evidence expiring within 14 days', ib_evidence_submitted: 'Submitted evidence awaiting review',
  ib_market_requests: 'Market requests without an answer', ib_system_failing: 'Services impaired', ib_watchers_silent: 'Watchers not running',
  pulse: 'Pulse', revenueMonth: 'Revenue this month', leads7: 'Leads', demand7: 'Demand (sessions)', system: 'System',
  systemOk: 'All checks ok', systemFailing: 'Impaired: {list}',
  financeTitle: 'Revenue & finance', financeSub: 'Revenue per stream, expenses entered by hand, open invoices. Lead currency EUR.',
  revenue: 'Revenue', mrr: 'MRR', expenses: 'Expenses', result: 'Result', thisMonth: 'this month',
  fxMissing: 'Not included without a rate: {list} (ADMIN_FX_TO_EUR).',
  streamLead: 'Lead fees', streamPartner: 'Partner plans', streamMonitoring: 'Monitoring plans', streamAffiliate: 'Affiliate',
  revenueByMonth: 'Revenue per month', partnerSubs: 'Partner plans active', pastDue: 'past due', monitoringSubs: 'Monitoring plans active',
  costsTitle: 'Expenses', addCost: 'Add expense', costDate: 'Date', costCategory: 'Category', costVendor: 'Vendor',
  costNote: 'Note', costAmount: 'Amount (EUR)', costRecurrence: 'Recurrence', save: 'Save', cancel: 'Cancel', remove: 'Delete',
  costSaved: 'Expense saved.', costRemoved: 'Expense deleted.', costFailed: 'Saving failed.', costInvalid: 'Please check: {field}.',
  costsEmpty: 'No expenses entered yet.',
  rec_once: 'once', rec_monthly: 'monthly', rec_yearly: 'yearly',
  cat_infrastructure: 'Infrastructure', cat_ai: 'AI', cat_software: 'Software', cat_payments: 'Payments', cat_marketing: 'Marketing', cat_legal: 'Legal', cat_other: 'Other',
  openInvoices: 'Open invoices', invoice: 'Invoice', provider: 'Provider', amount: 'Amount', due: 'Due', overdue: 'overdue', invoicesEmpty: 'No open invoices.',
  leadsTitle: 'Leads & matching', leadsSub: 'Charged leads, what came of them and where they come from.',
  leads30: 'Leads', proposalRate: 'Proposal reported', refundRate: 'Refunded', heldRate: 'Appointment held',
  matrix: 'Legal area × country', topProviders: 'Most leads', leakage: 'Leakage', noLeads: 'No leads in the last 30 days.',
  demandTitle: 'Demand', demandSub: 'What users look for — and where there is no supply yet.',
  sessions7: 'New sessions', funnel: 'Path through the wizard', f_started: 'Started', f_scoped: 'Area chosen', f_result: 'Result seen', f_booked: 'Appointment booked',
  topMarkets: 'Markets in sessions', marketRequests: 'Market requests', market: 'Market', requests: 'Requests', notify: 'Asked to be notified',
  openReq: 'open', since: 'since', domains: 'Areas', sessionsPerDay: 'Sessions per day', noRequests: 'No market requests.',
  supplyTitle: 'Supply', supplySub: 'From application to live — and where demand has no coverage.',
  pipeline: 'Pipeline', p_applied: 'Applied', p_invited: 'Invited', p_onboarding: 'Onboarding', p_verifying: 'Verification', p_live: 'Live',
  coverage: 'Coverage × demand (90 days)', coverageLegend: 'Number = approved services · outline = demand without coverage',
  gap: 'Gap', expiring: 'Evidence expiring (60 days)', evidence: 'Evidence', expires: 'Expires', noExpiring: 'No evidence expires in the next 60 days.',
  providersLive: 'Providers live', paused: 'paused', suspended: 'suspended',
  qualityTitle: 'Quality & trust', qualitySub: 'Open cases and how providers land with users.',
  cases: 'Open cases', k_dispute: 'Dispute', k_enforcement: 'Measure', k_incident: 'Incident', noCases: 'No open cases.',
  stage: 'Stage', profiles: 'Providers in view', rating: 'Rating', reviews: 'Reviews', incidents: 'Incidents 30 d', measures: 'Measures',
  noRating: 'none yet', reviewsTotal: 'Reviews total', avg: 'avg',
  systemTitle: 'System & errors', systemSub: 'Dependencies, watchers, schema and error events.',
  last24: 'Last 24 hours', dependency: 'Service', state: 'State', latency: 'Response time', noHistory: 'No history yet — the check writes hourly.',
  watchers: 'Watchers', runs24: 'Ticks (24 h)', failed: 'failed', lastRun: 'Last tick', shadow: 'Shadow mode', live: 'Live', disabled: 'off',
  schema: 'Database schema', schema_current: 'current', schema_behind: '{n} migration(s) missing', schema_unknown: 'unknown',
  build: 'Build', env: 'Environment', commit: 'Commit', errors7: 'Error events (7 days)', noErrors: 'No error events.',
  uptime: 'Uptime', ci: 'CI',
  checkNow: 'Check now', checking: 'Checking …', checkDone: 'Check finished.', checkFailed: 'The check did not complete. The values below are the last known state.',
  s_ok: 'ok', s_degraded: 'degraded', s_down: 'down', s_not_configured: 'not configured', s_misconfigured: 'misconfigured',
  d_database: 'Database', d_stripe: 'Stripe', d_mail: 'Mail', d_calendar: 'Calendar', d_calendar_grants: 'Calendar grants', d_llm: 'Language model',
  privacyTitle: 'Privacy & AI', privacySub: 'Boundary crossings, AI use and what it costs.',
  aiRequests: 'AI requests', redacted: 'of which redacted', reveals: 'Contact releases', retention: 'Retention deletions', consents: 'AI consents',
  aiPerDay: 'AI requests per day', tokenCost: 'Tokens and cost (estimate)', model: 'Model', calls: 'Calls', tokensIn: 'Tokens in', tokensOut: 'Tokens out', cost: 'Cost',
  monthCost: 'Cost this month', budget: 'Budget', notPriced: 'Without prices (LLM_PRICE_EUR_PER_MTOK_IN/OUT) there is no cost estimate.',
  unmetered: '{n} calls without a token count from the provider.',
  llmBudget: 'LLM budget', budgetFree: '{amount} left until the end of the month', budgetOver: '{amount} over budget', budgetEstimate: 'Estimate from calls and price list.', noBudget: 'No monthly budget set (LLM_MONTHLY_BUDGET_EUR).', usageUnreadable: 'Usage cannot be read right now.',
  dataPath: 'Path of the data', dp_upload: 'Upload', dp_upload_sub: 'Raw data stays in the raw vault', dp_redact: 'Redaction', dp_redact_sub: 'Fixed rules, no AI', dp_vault: 'Sanitized vault', dp_vault_sub: 'Redacted version only', dp_ai: 'AI endpoint', dp_ai_sub: 'Never receives raw data', uploadGate: 'Upload gate', noUsage: 'No model calls logged yet.',
  auditTitle: 'Audit', auditSub: 'The operations log. Approved fields only — no email addresses, no free text.',
  search: 'Search event type', from: 'From', to: 'To', exportCsv: 'Export CSV', more: 'Load more', time: 'Time', area: 'Area', event: 'Event', object: 'Object', correlation: 'Correlation ID',
  noEvents: 'No events for this search.',
  allAreas: 'All', noEventsArea: 'The loaded rows contain no events from this area.', filterScope: 'The area filter applies to the {n} loaded rows.',
  details: 'Details', pickEvent: 'Pick an event to see all approved fields.', copy: 'Copy', copied: 'Copied', copyFailed: 'Copying is not possible. Please select and copy by hand.',
  a_money: 'Money', a_leads: 'Leads', a_provider: 'Provider', a_ai: 'AI & privacy', a_system: 'System', a_booking: 'Appointments', a_other: 'Other',
};

export type Lang = 'de' | 'en';

export function useCockpitStrings(): { t: (k: keyof CockpitStrings, vars?: Record<string, string | number>) => string; lang: Lang } {
  const { i18n } = useTranslation();
  const lang: Lang = i18n.resolvedLanguage === 'de' ? 'de' : 'en';
  const table = lang === 'de' ? de : en;
  const t = (k: keyof CockpitStrings, vars: Record<string, string | number> = {}) =>
    table[k].replace(/\{(\w+)\}/g, (_, v: string) => String(vars[v] ?? `{${v}}`));
  return { t, lang };
}
