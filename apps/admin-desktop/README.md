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

### Installer zum Weitergeben

```bash
rustup target add x86_64-apple-darwin                 # einmalig
CI=true npm run app:build -w @complihub/admin-desktop -- --target universal-apple-darwin
```

Das ergibt eine .dmg für Apple Silicon und Intel. Zur Laufzeit braucht die App
nur Internet, die API und Supabase. Sie ist nur ad hoc signiert, deshalb hält
macOS sie beim ersten Start an: einmal öffnen, dann Systemeinstellungen →
Datenschutz & Sicherheit → „Dennoch öffnen“. Weg ist das erst mit einem
Apple-Entwicklerkonto (Signatur und Notarisierung).

## Umgebungen

`.env.example` nach `.env.local` kopieren und je Umgebung API-Adresse,
Supabase-Adresse und den **öffentlichen** Anon-Key eintragen. Eine Umgebung ohne
Werte ist im Umschalter gesperrt.

Anfragen an die API schickt der Mac-Teil, nicht die Web-Ansicht (`installApiFetch`
in `src/native.ts`). `ALLOWED_ORIGINS` auf dem Server bleibt deshalb unverändert.
Erlaubt sind nur Adressen unter `complihub360.com/api/`, eingetragen in
`src-tauri/capabilities/default.json`.

Die Knöpfe „Im Browser öffnen“ führen zur Website von Staging, Beta und Live
(`SITES` in `src/env.ts`). Die Beta fragt im Browser zuerst nach ihrem
Zugangspasswort, die App nicht: Die API liegt nicht hinter dieser Wand.

## Regeln

- **Kein Server-Schlüssel in der App.** Aktionen, die ihn brauchen
  (Abrechnungslauf, Wächter-Takt), fehlen hier wie im Web.
- **Auf Live wartet jede Änderung**, bis „LIVE“ getippt ist. Der Schutz sitzt am
  Netzwerk (`src/liveGuard.ts`), nicht an einzelnen Knöpfen.
- **Nur Admins.** Ein anderes Konto wird sofort wieder abgemeldet.
