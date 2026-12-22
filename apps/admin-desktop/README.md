# CompliHub360 Cockpit für den Mac

Das Admin-Cockpit als Mac-App (Tauri 2). Eigener Look „Hologramm“, dieselben
Seiten, Daten und Aktionen wie im Web. Fällt die App aus, übernimmt das Web.

## Aufbau

- **Seiten** kommen unverändert aus `apps/vs1-demo/ui`. Getauscht werden nur
  Hülle und Karte (`SWAP` in `vite.config.ts`). `src/parity.test.ts` wird rot,
  sobald im Web eine Admin-Seite dazukommt oder wegfällt.
- **Menü** kommt aus `components/admin/adminNav.ts`, für beide.
- **Look** steht in `src/hologram.css`: Frost (hell), Graphit und Dock (dunkel).
- **Mac-Teil** in `src-tauri`: Schlüsselbund, Menüleiste, CSV in den Download-Ordner.

## Starten

```bash
npm run dev:desktop:mock                              # im Browser, Demo-Daten, Port 1420
npm run app:dev -w @complihub/admin-desktop           # auf dem Mac, als App
npm run app:build -w @complihub/admin-desktop         # auf dem Mac, .app und .dmg
```

Für die App braucht der Mac Rust (`rustup`) und die Xcode Command Line Tools.
Sie ist nur ad hoc signiert: beim ersten Start Rechtsklick → Öffnen, oder unter
Systemeinstellungen → Datenschutz & Sicherheit freigeben.

## Umgebungen

`.env.example` nach `.env.local` kopieren und je Umgebung API-Adresse,
Supabase-Adresse und den **öffentlichen** Anon-Key eintragen. Eine Umgebung ohne
Werte ist im Umschalter gesperrt. Die API muss `tauri://localhost` in
`ALLOWED_ORIGINS` führen, sonst lehnt sie die App ab.

## Regeln

- **Kein Server-Schlüssel in der App.** Aktionen, die ihn brauchen
  (Abrechnungslauf, Wächter-Takt), fehlen hier wie im Web.
- **Auf Live wartet jede Änderung**, bis „LIVE“ getippt ist. Der Schutz sitzt am
  Netzwerk (`src/liveGuard.ts`), nicht an einzelnen Knöpfen.
- **Nur Admins.** Ein anderes Konto wird sofort wieder abgemeldet.
