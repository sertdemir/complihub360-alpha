import { useTranslation } from 'react-i18next';

// ─── Texte der Verwaltung (Bewerbungen, Anbieter, Dossier, API-Zugang) ───────
// Seit 24.12.2026 zweisprachig wie das Cockpit (cockpit/strings.ts). Der
// englische Text IST der Schlüssel: die Seiten bleiben lesbar, und was hier
// fehlt, meldet der Typecheck. Alles hinter „|" unterscheidet gleich
// geschriebene englische Wörter mit verschiedener deutscher Bedeutung und wird
// nie angezeigt.
//
// Nicht übersetzt sind Werte, die der Server als Code schreibt (Protokoll,
// Details in der Warteschlange).

const DE = {
  // Allgemein
  'All': 'Alle', 'Open': 'Öffnen', 'Open|state': 'Offen', 'Cancel': 'Abbrechen', 'Confirm': 'Bestätigen', 'Status': 'Status', 'View': 'Ansehen', 'Show all': 'Alle zeigen',
  'Document': 'Dokument', 'Email': 'E-Mail', 'Website': 'Website', 'Provider': 'Anbieter', 'Service': 'Leistung', 'Country': 'Land', 'File': 'Datei',
  'Nothing in this view': 'Nichts in dieser Ansicht', 'That did not work.': 'Das hat nicht geklappt.',
  '{a} of {n}': '{a} von {n}', 'since {date}': 'seit {date}', 'until {date}': 'bis {date}', 'valid until {date}': 'gültig bis {date}',

  // Bewerbungen
  'Provider ': 'Anbieter-', 'Applications': 'Bewerbungen',
  'Applications could not be loaded. The API answers 403 without an admin login.': 'Die Bewerbungen konnten nicht geladen werden. Ohne Admin-Anmeldung antwortet die API mit 403.',
  'Every application from the provider form, with everything the applicant entered. Inviting sends a link that belongs to this application. Invited does not mean verified: verification starts once the provider submits details and documents.':
    'Alle Bewerbungen aus dem Anbieterformular, mit allen Angaben. Die Einladung verschickt einen Link, der zu genau dieser Bewerbung gehört. Eingeladen heißt nicht geprüft: Die Prüfung beginnt, sobald der Anbieter Angaben und Dokumente einreicht.',
  'New': 'Neu', 'Invited': 'Eingeladen', 'Invited to onboarding': 'Zum Onboarding eingeladen', 'Account set up': 'Konto eingerichtet', 'Declined': 'Abgelehnt',
  'New, not yet reviewed': 'Neu, noch nicht gesichtet', 'Invited, account pending': 'Eingeladen, Konto offen',
  'Firm': 'Firma', 'Areas · markets': 'Bereiche · Märkte', 'Received': 'Eingegangen', 'Invitation': 'Einladung',
  'No application matches the filter.': 'Keine Bewerbung passt zum Filter.',
  'Show details for {firm}': 'Details zu {firm} zeigen', 'Hide details for {firm}': 'Details zu {firm} ausblenden',
  'Declined {when}': 'Abgelehnt {when}', 'Sent {when}': 'Gesendet {when}', 'Used {when}': 'Genutzt {when}', 'Link expired {when}': 'Link abgelaufen {when}', 'Valid until {when}': 'Gültig bis {when}',
  'sent {n} times': '{n}-mal gesendet', 'Not sent': 'Nicht gesendet',
  'Decline': 'Ablehnen', 'Invite to onboarding': 'Zum Onboarding einladen', 'Send again': 'Erneut senden', 'Open dossier': 'Dossier öffnen',
  'Contact person': 'Kontaktperson', 'Form language': 'Sprache des Formulars', 'License / qualification': 'Zulassung / Qualifikation', 'Message': 'Nachricht', 'Areas': 'Bereiche', 'Markets': 'Märkte', 'Reference': 'Referenz',
  'Reason sent to the applicant': 'Begründung in der Nachricht', 'Declined is not final. Inviting later sends a fresh link.': 'Eine Ablehnung ist nicht endgültig. Eine spätere Einladung verschickt einen neuen Link.',
  'Sending again creates a new link. The earlier link stops working.': 'Erneutes Senden erzeugt einen neuen Link. Der frühere Link gilt dann nicht mehr.',
  'Reason for declining': 'Begründung der Ablehnung',
  'This text goes into the message to {name}, word for word. Write it in the form language ({lang}), plainly and without judging the firm.':
    'Dieser Text steht wörtlich in der Nachricht an {name}. Bitte in der Sprache des Formulars ({lang}) schreiben, sachlich und ohne Urteil über die Firma.',
  'The open invitation link stops working.': 'Der offene Einladungslink gilt dann nicht mehr.',
  'Please give a reason of {min} to {max} characters. The applicant reads it.': 'Bitte eine Begründung mit {min} bis {max} Zeichen angeben. Sie steht in der Nachricht an die Firma.',
  'Decline and send message': 'Ablehnen und Nachricht senden',
  '{firm}: declined. The message with your reason went to {email} on {when}.': '{firm}: abgelehnt. Die Nachricht mit der Begründung ging am {when} an {email}.',
  'Invitation sent to {email} on {when}. The link is valid until {until}.': 'Einladung am {when} an {email} gesendet. Der Link gilt bis {until}.',
  'Newest first. After the account is set up, the provider continues under Providers in the review queue.': 'Neueste zuerst. Nach der Einrichtung des Kontos geht es unter Anbieter in der Prüf-Warteschlange weiter.',
  '{n} applications': 'Bewerbungen: {n}',
  'Mail delivery is not configured here. No invitation was sent.': 'Der Mailversand ist hier nicht eingerichtet. Es wurde keine Einladung gesendet.',
  'The invitation could not be sent. Nothing was changed; you can try again.': 'Die Einladung konnte nicht gesendet werden. Es wurde nichts geändert, ein neuer Versuch ist möglich.',
  'This invitation was already used. The provider has an account.': 'Diese Einladung wurde schon genutzt. Der Anbieter hat ein Konto.',
  'The message could not be sent. Nothing was changed; you can try again.': 'Die Nachricht konnte nicht gesendet werden. Es wurde nichts geändert, ein neuer Versuch ist möglich.',
  'This application was already declined.': 'Diese Bewerbung wurde schon abgelehnt.',
  'The message did not go through. Nothing was changed.': 'Die Nachricht ging nicht durch. Es wurde nichts geändert.',

  // Prüf-Warteschlange
  'Review ': 'Prüf-', 'Queue': 'Warteschlange',
  'The queue could not be loaded. The API answers 403 without an admin login.': 'Die Warteschlange konnte nicht geladen werden. Ohne Admin-Anmeldung antwortet die API mit 403.',
  'Applications, re-verifications, change requests, submitted and expiring evidence — sorted by risk, then deadline.': 'Bewerbungen, erneute Prüfungen, Änderungsanträge, eingereichte und ablaufende Nachweise, sortiert nach Risiko und Frist.',
  'Application': 'Bewerbung', 'Re-verification': 'Erneute Prüfung', 'Change request': 'Änderungsantrag', 'Evidence expiring': 'Nachweis läuft ab', 'Evidence submitted': 'Nachweis eingereicht',
  'Changes': 'Änderungen', 'Evidence': 'Nachweise', 'Expiring': 'Ablaufend', 'High': 'Hoch', 'Medium': 'Mittel', 'Low': 'Niedrig',
  'Draft': 'Entwurf', 'Submitted': 'Eingereicht', 'Evidence requested': 'Nachweis angefordert', 'Under review': 'In Prüfung', 'Approved · activation pending': 'Freigegeben · Aktivierung offen',
  'Active': 'Aktiv', 'Active (limited)': 'Aktiv (eingeschränkt)', 'Re-verification due': 'Erneute Prüfung fällig', 'Paused': 'Pausiert', 'Suspended': 'Gesperrt', 'Closed': 'Geschlossen',
  '{n} h ago': 'vor {n} Std.', 'in {n} h': 'in {n} Std.', 'due {when}': 'fällig {when}',
  'Open items': 'Offene Vorgänge', 'High risk': 'Hohes Risiko', 'New applications': 'Neue Bewerbungen', 'Expiring in 30 days': 'Läuft in 30 Tagen ab',
  'Search provider': 'Anbieter suchen', 'No open items match the filter.': 'Kein offener Vorgang passt zum Filter.',
  'Item': 'Vorgang', 'Detail': 'Detail', 'Since / due': 'Seit / fällig', 'Risk': 'Risiko', 'Decide': 'Entscheiden', 'Review': 'Prüfen',
  'Order: risk, then deadline. High = regulated area or suspension · Medium = new application, change or submitted evidence · Low = expiry.':
    'Reihenfolge: Risiko, dann Frist. Hoch = regulierter Bereich oder Sperre · Mittel = neue Bewerbung, Änderung oder eingereichter Nachweis · Niedrig = Ablauf.',
  '{n} items': 'Vorgänge: {n}',

  // Dossier
  '← Queue': '← Warteschlange', 'High risk · regulated area': 'Hohes Risiko · regulierter Bereich',
  'Provider not found.': 'Anbieter nicht gefunden.', 'The dossier could not be loaded. The API answers 403 without an admin login.': 'Das Dossier konnte nicht geladen werden. Ohne Admin-Anmeldung antwortet die API mit 403.',
  'no services': 'keine Leistungen', 'no countries': 'keine Länder', 'no dashboard login linked': 'kein Zugang zum Dashboard verknüpft',
  'Approved': 'Freigegeben', 'Limited': 'Eingeschränkt', 'Requested': 'Beantragt', 'Rejected': 'Abgelehnt', 'Suspended|cell': 'Ausgesetzt', 'Expired': 'Abgelaufen',
  'Commercial register extract': 'Handelsregisterauszug', 'Tax ID': 'Steuer-ID', 'Professional liability insurance': 'Berufshaftpflicht', 'Authorized representative': 'Vertretungsberechtigte Person', 'Professional license': 'Berufszulassung',
  'Received · to review': 'Eingegangen · zu prüfen', 'Verified': 'Geprüft', 'Registry-verified': 'Im Register bestätigt',
  'VAT ID': 'USt-IdNr.', 'National tax number': 'Nationale Steuernummer', 'Other tax ID': 'Andere Steuer-ID',
  'Register extract verified': 'Registerauszug geprüft', 'Tax ID reviewed': 'Steuer-ID geprüft', 'Insurance verified': 'Versicherung geprüft', 'Representative verified': 'Vertretung geprüft',
  '≥ 1 cell approved': 'Mindestens 1 Leistung je Land freigegeben', 'Provider agreement accepted': 'Anbietervertrag angenommen', 'Privacy notice accepted': 'Datenschutzhinweise angenommen', 'Billing authorization accepted': 'Abrechnungsvollmacht angenommen',
  'not ready': 'nicht bereit', 'no payment method': 'keine Zahlungsart', 'billing details incomplete': 'Rechnungsangaben unvollständig', 'no active subscription': 'kein aktives Abo', 'authorization withdrawn': 'Vollmacht widerrufen', 'overdue invoice': 'überfällige Rechnung', 'account paused': 'Konto pausiert',
  'Plan category allowance': 'Bereiche im Tarif', 'Account closed': 'Konto geschlossen', 'over: {list}': 'darüber: {list}', 'no plan chosen': 'kein Tarif gewählt',
  'Activation gate': 'Bedingungen der Aktivierung', 'of {n} conditions': 'von {n} Bedingungen', 'Target on activation today:': 'Status bei Aktivierung heute:', '{a} of {n} cells approved': '{a} von {n} freigegeben',
  'Not chargeable for bookings yet': 'Buchungen noch nicht abrechenbar',
  '. This does not block activation: billing readiness blocks the chargeable booking, not the status (Spec A §21.1). A booking attempt answers 409 PROVIDER_NOT_BOOKABLE (the user does not see the reason).':
    '. Die Aktivierung ist trotzdem möglich: Fehlende Zahlungsbereitschaft sperrt die kostenpflichtige Buchung, nicht den Status (Spec A §21.1). Ein Buchungsversuch antwortet mit 409 PROVIDER_NOT_BOOKABLE, der Grund bleibt für Nutzer unsichtbar.',
  'Activation is possible only once every condition is met. The API returns the same points — this bar is not a copy, it is the same state.': 'Die Aktivierung ist erst möglich, wenn alle Bedingungen erfüllt sind. Die Anzeige kommt direkt aus der API.',
  'Request evidence': 'Nachweis anfordern', 'Start review': 'Prüfung starten', 'Moved to under review.': 'Status auf „In Prüfung“ gesetzt.', 'Pause': 'Pausieren', 'Activate': 'Aktivieren', 'Activate as limited': 'Eingeschränkt aktivieren',
  'Documents / Evidence': 'Dokumente / Nachweise', 'of {n} required verified': 'von {n} Pflichtnachweisen geprüft', '{n} uploaded · not reviewed': '{n} hochgeladen · ungeprüft', 'Showing {label}': 'Angezeigt: {label}', 'Review status': 'Prüfstand',
  'No evidence uploaded yet.': 'Noch kein Nachweis hochgeladen.', 'Select a document to open and review it.': 'Ein Dokument auswählen, um es zu öffnen und zu prüfen.',
  'Uploaded is not reviewed, and a reviewed document is not an approval: a service and country is approved in the table below, after its documents are verified.':
    'Hochgeladen heißt nicht geprüft, und ein geprüftes Dokument ist noch keine Freigabe: Leistung und Land werden in der Tabelle unten freigegeben, sobald die Dokumente dazu geprüft sind.',
  'Claimed · legal entity & representation': 'Angaben · Rechtsträger und Vertretung', 'confidential': 'vertraulich',
  'Company': 'Firma', 'Legal form': 'Rechtsform', 'Registration no.': 'Registernummer', 'Registered address': 'Eingetragene Adresse', 'Representative': 'Vertretung', 'Insurance': 'Versicherung', 'Contact': 'Kontakt', 'Agreements': 'Vereinbarungen',
  'Check mark = matches a verified piece of evidence. The representative is decided on the register extract (identity service to follow).': 'Häkchen = stimmt mit einem geprüften Nachweis überein. Über die Vertretung entscheidet der Registerauszug (Identitätsprüfung folgt).',
  'Approvals per service and country': 'Freigaben je Leistung und Land', '{a} of {n} approved': '{a} von {n} freigegeben',
  'Cell actions: approve · limit (with note) · reject (with reason) · pause · request evidence. Reject, limit and request need a reason the provider reads.':
    'Aktionen: freigeben · einschränken (mit Hinweis) · ablehnen (mit Begründung) · pausieren · Nachweis anfordern. Ablehnen, Einschränken und Anfordern brauchen eine Begründung, die der Anbieter liest.',
  'Approve': 'Freigeben', 'Limit': 'Einschränken', 'Reject': 'Ablehnen', 'Request': 'Anfordern', 'Reopen': 'Wieder öffnen', 'Request another': 'Weiteren anfordern', 'Request license': 'Zulassung anfordern',
  'No license needed': 'Keine Zulassung nötig', 'License reviewed': 'Zulassung geprüft', 'License uploaded · not reviewed yet': 'Zulassung hochgeladen · noch nicht geprüft', 'License expired': 'Zulassung abgelaufen', 'No reviewed license for {country}': 'Keine geprüfte Zulassung für {country}',
  'Open document': 'Dokument öffnen', 'Open {n} documents': '{n} Dokumente öffnen',
  'Open requests': 'Offene Nachfragen', 'Withdraw': 'Zurückziehen', 'Request withdrawn.': 'Nachfrage zurückgezogen.', 'Answered requests · waiting for review': 'Beantwortete Nachfragen · warten auf Prüfung',
  'uploaded {when}': 'hochgeladen {when}', 'not reviewed yet': 'noch nicht geprüft', 'Review each document under Documents / Evidence. An upload is not an approval.': 'Jedes Dokument unter Dokumente / Nachweise prüfen. Ein Upload ist keine Freigabe.',
  'Decision log': 'Entscheidungsprotokoll', 'Nothing decided yet.': 'Noch nichts entschieden.',
  'not applicable': 'nicht anwendbar', 'not checked': 'nicht geprüft', 'Number': 'Nummer', 'Issuing country': 'Ausstellendes Land', 'Kind of ID': 'Art der Nummer',
  'The provider enters the tax ID; you decide on it in the document list. A VIES answer is a hint for your review, not a decision.': 'Der Anbieter trägt die Steuer-ID ein, entschieden wird in der Dokumentenliste. Eine VIES-Antwort ist ein Hinweis für die Prüfung, keine Entscheidung.',
  'Evidence requested — the provider is notified.': 'Nachweis angefordert. Der Anbieter wird benachrichtigt.',
  'A rejection needs a reason the provider can act on.': 'Eine Ablehnung braucht eine Begründung, mit der der Anbieter weiterarbeiten kann.',
  'Open file in a new tab · link valid {n} min': 'Datei in neuem Tab öffnen · Link gilt {n} Min.', 'No signed link available.': 'Kein signierter Link verfügbar.', 'Upload not confirmed yet — nothing to show.': 'Upload noch nicht bestätigt, es gibt nichts zu zeigen.',
  'Decision on this evidence': 'Entscheidung zu diesem Nachweis', 'Valid until': 'Gültig bis', 'Next review': 'Nächste Prüfung', 'Note (required for a rejection — the provider reads it)': 'Hinweis (Pflicht bei Ablehnung, der Anbieter liest ihn)',
  'Set status → {status}': 'Status setzen → {status}', 'Evidence type': 'Art des Nachweises', 'Reason — the provider reads this': 'Begründung (der Anbieter liest sie)', 'Note (optional)': 'Hinweis (optional)',
  'e.g. Please provide the tax-advisory license for Austria (chamber certificate or register extract).': 'z. B. Bitte die Zulassung zur Steuerberatung für Österreich nachreichen (Kammerbescheinigung oder Registerauszug).',
  'Plain, actionable, no deadline threats. The provider sees exactly this text in the Verification Center and by email.': 'Klar und umsetzbar, ohne Drohung mit Fristen. Der Anbieter sieht genau diesen Text im Verification Center und per E-Mail.',

  // Änderungsantrag
  '24 hours': '24 Stunden', 'within 3 business days': 'binnen 3 Werktagen', 'before effective date': 'vor Gültigkeitsdatum',
  'Reject with reason': 'Mit Begründung ablehnen', 'Require re-verification': 'Erneute Prüfung verlangen', 'Resume services': 'Leistungen fortsetzen', 'Keep paused': 'Pausiert lassen',
  'Waiting — not live. Users still see the previous value.': 'Wartet, noch nicht live. Nutzer sehen weiter den bisherigen Wert.',
  'Already live — reported fact (name, address, representative). Confirm or ask for a document.': 'Schon live, gemeldete Tatsache (Name, Adresse, Vertretung). Bestätigen oder ein Dokument anfordern.',
  'Material event — the listed services are paused and out of matching.': 'Wesentliches Ereignis. Die genannten Leistungen sind pausiert und nicht im Matching.',
  'This change could not be loaded.': 'Diese Änderung konnte nicht geladen werden.', 'The decision could not be saved.': 'Die Entscheidung konnte nicht gespeichert werden.',
  'The live value changed since this was submitted. Reject it with a note instead.': 'Der Live-Wert hat sich seit der Einreichung geändert. Bitte stattdessen mit Hinweis ablehnen.',
  'The live value changed since this was submitted — approving would overwrite it. Reject with a note instead.': 'Der Live-Wert hat sich seit der Einreichung geändert, eine Freigabe würde ihn überschreiben. Bitte stattdessen mit Hinweis ablehnen.',
  'Approve is unavailable: the live value changed since this was submitted.': 'Freigeben ist gesperrt: Der Live-Wert hat sich seit der Einreichung geändert.',
  'due in 1 day': 'fällig in 1 Tag', 'due in {n} days': 'fällig in {n} Tagen', 'effective date passed': 'Gültigkeitsdatum vorbei', '{n} days': '{n} Tage',
  'Approve · schedules for {date}': 'Freigeben · gilt ab {date}', 'submitted {when}': 'eingereicht {when}', 'effective from {date}': 'gültig ab {date}', 'under review': 'in Prüfung',
  'Less than 3 business days left. Approved after {date}, the change applies from your approval, never backdated.': 'Weniger als 3 Werktage übrig. Bei Freigabe nach dem {date} gilt die Änderung ab der Freigabe, nie rückwirkend.',
  'The effective date has passed. Approved now, the change applies from your approval, never backdated.': 'Das Gültigkeitsdatum ist vorbei. Bei Freigabe jetzt gilt die Änderung ab der Freigabe, nie rückwirkend.',
  'Field': 'Feld', 'Before': 'Vorher', 'After': 'Nachher', '{n} service(s) paused': 'Pausierte Leistungen: {n}', 'Provider note:': 'Hinweis des Anbieters:', 'User impact': 'Auswirkung auf Nutzer',
  '{n} upcoming booking(s) with this provider. Affected users were told by email and see a notice on their appointment.': 'Anstehende Buchungen bei diesem Anbieter: {n}. Betroffene Nutzer wurden per E-Mail informiert und sehen einen Hinweis am Termin.',
  '{n} upcoming booking(s) keep their booked price (price snapshot). Approved now, the new value is scheduled for {date}; until then users see the current value.': 'Anstehende Buchungen mit unverändertem Preis: {n}. Bei Freigabe jetzt gilt der neue Wert ab {date}, bis dahin sehen Nutzer den heutigen Wert.',
  '{n} upcoming booking(s) keep their booked price (price snapshot). New users see the new value after approval.': 'Anstehende Buchungen mit unverändertem Preis: {n}. Neue Nutzer sehen den neuen Wert nach der Freigabe.',
  'Note to the provider (required for reject, re-verification and keeping paused)': 'Hinweis an den Anbieter (Pflicht bei Ablehnung, erneuter Prüfung und fortgesetzter Pause)',
  'Please add a note — the provider will read it.': 'Bitte einen Hinweis angeben, der Anbieter liest ihn.',

  // API-Zugang
  'API ': 'API-', 'access': 'Zugang',
  'API clients could not be loaded. The API answers 403 without an admin login.': 'Die API-Zugänge konnten nicht geladen werden. Ohne Admin-Anmeldung antwortet die API mit 403.',
  'Enterprise-API requests from Global providers: purpose, scopes, rate limit, fee note. Every decision is an event; a suspension or rejection always carries a reason the provider reads.':
    'Anträge von Global-Anbietern auf die Enterprise-API: Zweck, Rechte, Limit, Gebührennotiz. Jede Entscheidung wird protokolliert, eine Sperre oder Ablehnung trägt immer eine Begründung, die der Anbieter liest.',
  'Approved · key pending': 'Freigegeben · Schlüssel offen', 'Revoked': 'Widerrufen', 'No API clients match the filter.': 'Kein API-Zugang passt zum Filter.',
  'Leads after disclosure': 'Leads nach Freigabe', 'Write back lead status': 'Lead-Status zurückschreiben', 'Event feed': 'Ereignisse lesen', 'Invoices and credits': 'Rechnungen und Gutschriften', 'Only with explicit approval': 'Nur mit ausdrücklicher Freigabe',
  'approve|done': 'freigegeben', 'reject|done': 'abgelehnt', 'suspend|done': 'gesperrt', 'reinstate|done': 'wieder aktiviert', 'revoke|done': 'widerrufen', 'update|done': 'geändert',
  ' — the provider creates the key in their workspace': ', der Anbieter erstellt den Schlüssel in seinem Bereich', 'the change did not go through. The provider sees the previous state.': 'Die Änderung ging nicht durch. Der Anbieter sieht den bisherigen Stand.',
  'not eligible': 'nicht berechtigt', 'Requested {date}': 'Beantragt {date}', '{version} accepted': '{version} angenommen', 'Purpose as stated': 'Angegebener Zweck', 'Scopes — the team grants': 'Rechte (vergibt das Team)', 'requested': 'beantragt',
  'Rate limit per minute': 'Anfragen je Minute', 'Default 120 · 1 to 10 000 · 429 with Retry-After above': 'Standard 120 · 1 bis 10 000 · darüber 429 mit Retry-After',
  'Fee (note only, invoiced manually)': 'Gebühr (nur Notiz, Rechnung von Hand)', 'none — standard integration': 'keine, Standardanbindung', 'Decision note (required to reject — the provider reads it)': 'Begründung (Pflicht bei Ablehnung, der Anbieter liest sie)',
  'Approval → the provider creates the key · notification api_access_decided': 'Nach der Freigabe erstellt der Anbieter den Schlüssel · Mitteilung api_access_decided',
  'no key yet': 'noch kein Schlüssel', 'last used {when}': 'zuletzt genutzt {when}', 'never': 'nie', 'Suspend': 'Sperren', 'Reinstate': 'Wieder aktivieren', 'Revoke': 'Widerrufen',
  'Reason: {reason} · since {date}': 'Grund: {reason} · seit {date}', 'Fee note: {note}': 'Gebührennotiz: {note}', 'Reason — the provider reads it': 'Begründung (der Anbieter liest sie)', 'Suspend with reason': 'Mit Begründung sperren',
} as const;

/** Feldnamen im Änderungsantrag. Englisch wird aus dem Spaltennamen gebildet. */
const FIELD_DE: Record<string, string> = {
  name: 'Name', website_url: 'Website', contact_email: 'Kontakt-E-Mail', active_since: 'Tätig seit', billing_country: 'Rechnungsland', languages: 'Sprachen', region: 'Region', work_mode: 'Arbeitsweise',
  entity_type: 'Rechtsform', registration_number: 'Registernummer', registered_address: 'Eingetragene Adresse', operating_address: 'Geschäftsadresse', tax_number: 'Steuernummer',
  representative_name: 'Vertretung', representative_title: 'Funktion der Vertretung', insurance_provider: 'Versicherer', insurance_type: 'Art der Versicherung', insurance_valid_until: 'Versicherung gültig bis',
  price_min: 'Preis ab', price_max: 'Preis bis', pricing_model: 'Preismodell', currency: 'Währung', pricing_basis: 'Preisbasis', min_engagement: 'Mindestumfang', additional_costs: 'Zusatzkosten',
  deliverables: 'Ergebnisse', exclusions: 'Nicht enthalten', prerequisites: 'Voraussetzungen', required_user_documents: 'Benötigte Unterlagen', completion_days_estimate: 'Geschätzte Dauer', uses_subcontractors: 'Unterauftragnehmer', response_time_hours: 'Antwortzeit',
  service_name: 'Name der Leistung', description: 'Beschreibung', responsible_role: 'Zuständige Rolle', supervising_professional: 'Aufsicht durch Fachperson', business_models: 'Geschäftsmodelle', industries: 'Branchen', company_size_bands: 'Unternehmensgrößen',
  legal_name: 'Name der Firma', website: 'Website', support: 'Erreichbarkeit', track_record: 'Erfahrung', billing: 'Abrechnung', location: 'Standort', ownership: 'Rechtsträger', address: 'Adresse',
  responsible_professional: 'Zuständige Person', insurance: 'Versicherung', pricing: 'Preis', scope: 'Leistungsumfang', timeline: 'Dauer', subcontracting: 'Unteraufträge', services: 'Leistungen', capacity: 'Kapazität',
};

export type AdminText = keyof typeof DE;
export type Tx = (en: AdminText, vars?: Record<string, string | number>) => string;

export const adminText = (lang: 'de' | 'en'): Tx => (en, vars = {}) =>
  ((lang === 'de' ? DE[en] : undefined) ?? en.split('|')[0]).replace(/\{(\w+)\}/g, (m, v: string) => String(vars[v] ?? m));

export const fieldLabel = (k: string, lang: 'de' | 'en'): string =>
  (lang === 'de' && FIELD_DE[k]) || k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const TX = { de: adminText('de'), en: adminText('en') };

export function useAdminText(): { tx: Tx; lang: 'de' | 'en' } {
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage === 'de' ? 'de' : 'en';
  return { tx: TX[lang], lang };
}
