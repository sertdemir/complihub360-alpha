import { useEffect, useState } from 'react';

// Die Build-Kennung auf Testumgebungen (Beta-QA 29.11.2026: "Die Build-Kennung
// war in den geprueften Gastseiten nicht sichtbar"). Der Deploy schreibt
// `/build-info.json` neben die Seite; Beta traegt darin `channel: "beta"`,
// Staging erkennt man am Hostnamen. Auf jeder anderen Umgebung — auch lokal und
// spaeter im Livebetrieb — rendert die Marke nichts.

type BuildInfo = { sha?: unknown; channel?: unknown };

/** Die kurze Kennung, wenn dies eine Testumgebung ist; sonst null. */
export function buildLabel(info: BuildInfo | null, hostname: string): string | null {
  if (!info || typeof info.sha !== 'string' || !/^[0-9a-f]{7,40}$/.test(info.sha)) return null;
  const test = info.channel === 'beta' || /^(beta|staging)\./.test(hostname);
  return test ? info.sha.slice(0, 8) : null;
}

let cached: Promise<BuildInfo | null> | undefined;
const load = () => (cached ??= fetch('/build-info.json', { cache: 'no-store' })
  .then((r) => (r.ok ? r.json() as Promise<BuildInfo> : null))
  .catch(() => null));

export function BuildTag() {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void load().then((info) => { if (alive) setLabel(buildLabel(info, window.location.hostname)); });
    return () => { alive = false; };
  }, []);
  if (!label) return null;
  return (
    <p
      data-testid="build-tag"
      className="pointer-events-none fixed bottom-1 left-2 z-10 select-text font-mono text-body-3xs text-fg-tertiary print:hidden"
    >
      Build {label}
    </p>
  );
}
