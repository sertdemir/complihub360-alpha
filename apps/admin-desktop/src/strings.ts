import { useTranslation } from 'react-i18next';

// Texte, die es nur in der App gibt. Alles andere kommt aus dem Web-Cockpit.
const de = {
  frost: 'Frost', graphit: 'Graphit', dock: 'Dock', look: 'Darstellung', env: 'Umgebung', notSetUp: 'nicht eingerichtet', inBrowser: 'Im Browser öffnen', siteTo: '{v} im Browser öffnen', browser: 'Browser',
  hint: '⌘K Befehle · ⌘1–9 Bereiche', commands: 'Befehle', go: 'Öffnen', noHit: 'Nichts gefunden.', typeHere: 'Bereich oder Befehl suchen', actions: 'Aktion', area: 'Bereich',
  checkNow: 'Alle Dienste jetzt prüfen', reload: 'App neu laden', signOut: 'Abmelden', lookTo: 'Darstellung: {v}', envTo: 'Umgebung: {v}',
  liveTitle: 'Auf Live ausführen?', liveBody: 'Diese Aktion ändert echte Daten auf Live. Je nach Aktion gehen auch Nachrichten an echte Empfänger.', liveType: 'Zum Bestätigen „LIVE“ tippen', cancel: 'Abbrechen', run: 'Ausführen', cancelled: 'Abgebrochen. Es wurde nichts gesendet.',
  later: 'Später', open: 'Öffnen', now: 'jetzt',
  signInTitle: 'Cockpit anmelden', signInSub: 'Admin-Konto von CompliHub360 · {env}', email: 'E-Mail', password: 'Passwort', signIn: 'Anmelden', signingIn: 'Meldet an …',
  keychain: 'Danach liegt die Sitzung im Schlüsselbund.', noAdmin: 'Dieses Konto hat keinen Admin-Zugang.', badLogin: 'E-Mail oder Passwort stimmt nicht.', offline: 'Die Anmeldung ist gerade nicht erreichbar. Bitte versuchen Sie es gleich noch einmal.', envMissing: 'Für {env} ist in dieser App noch keine Adresse hinterlegt.',
  next: 'Als Nächstes', allClear: 'Nichts offen', inbox: 'Inbox', openCockpit: 'Cockpit öffnen', updated: 'Aktualisiert {time}', trayFailed: 'Der Stand ist gerade nicht abrufbar.', trayLogin: 'Bitte im Cockpit anmelden.',
};
export type AppStrings = typeof de;
const en: AppStrings = {
  frost: 'Frost', graphit: 'Graphite', dock: 'Dock', look: 'Appearance', env: 'Environment', notSetUp: 'not set up', inBrowser: 'Open in browser', siteTo: 'Open {v} in browser', browser: 'Browser',
  hint: '⌘K Commands · ⌘1–9 Areas', commands: 'Commands', go: 'Open', noHit: 'Nothing found.', typeHere: 'Search areas and commands', actions: 'Action', area: 'Area',
  checkNow: 'Check all services now', reload: 'Reload app', signOut: 'Sign out', lookTo: 'Appearance: {v}', envTo: 'Environment: {v}',
  liveTitle: 'Run this on Live?', liveBody: 'This action changes real data on Live. Depending on the action, messages also go to real recipients.', liveType: 'Type “LIVE” to confirm', cancel: 'Cancel', run: 'Run', cancelled: 'Cancelled. Nothing was sent.',
  later: 'Later', open: 'Open', now: 'now',
  signInTitle: 'Sign in to Cockpit', signInSub: 'CompliHub360 admin account · {env}', email: 'Email', password: 'Password', signIn: 'Sign in', signingIn: 'Signing in …',
  keychain: 'After that the session is kept in your keychain.', noAdmin: 'This account has no admin access.', badLogin: 'Email or password is not correct.', offline: 'Sign-in cannot be reached right now. Please try again in a moment.', envMissing: 'This app has no address for {env} yet.',
  next: 'Up next', allClear: 'Nothing open', inbox: 'Inbox', openCockpit: 'Open Cockpit', updated: 'Updated {time}', trayFailed: 'The current state cannot be loaded right now.', trayLogin: 'Please sign in to Cockpit.',
};
export type AppT = (k: keyof AppStrings, vars?: Record<string, string>) => string;
export const translate = (lang: string | undefined): AppT => (k, vars = {}) =>
  (lang === 'de' ? de : en)[k].replace(/\{(\w+)\}/g, (_, v: string) => vars[v] ?? `{${v}}`);
export function useAppStrings(): { a: AppT; lang: 'de' | 'en' } {
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage === 'de' ? 'de' : 'en';
  return { a: translate(lang), lang };
}
