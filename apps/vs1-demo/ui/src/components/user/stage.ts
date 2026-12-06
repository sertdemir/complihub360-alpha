// ─── Buehne des Nutzer-Arbeitsbereichs ───────────────────────────────────────
// Die Nutzer-Seiten legen den Gradient selbst unter ihren Inhalt: Die Huelle
// hebt den Innenabstand des `main` der AppShell auf (negative Raender), zieht
// die getoente Flaeche bis an den Rand und setzt den Abstand neu.
//
// Der neue Abstand stand bis 06.12.2026 an neun Stellen fest auf `px-8 py-7`
// (40/32 px), auch am Telefon: Dashboard, Risk Maps, Termine und
// Benachrichtigungen rueckten bei 390 px um 40 px ein, jede andere Seite der
// drei Arbeitsbereiche um 16 px. Jetzt gilt derselbe Abstand wie im `main` der
// Anbieter-Huelle (`ProviderShell`): 16/24 px, ab `lg` 40/32 px.
//
// Eine Stelle, damit der Wert nicht wieder auseinanderlaeuft; der Waechter
// `lib/userStage.guard.test.ts` haelt das.
export const USER_STAGE =
  '-mx-4 -my-5 min-h-[calc(100%+2.5rem)] bg-gradient-stage px-4 py-6 lg:-mx-8 lg:-my-6 lg:min-h-[calc(100%+3rem)] lg:px-8 lg:py-7';
